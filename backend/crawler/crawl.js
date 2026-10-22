import { createHash, randomUUID } from 'node:crypto';
import { CheerioCrawler, Configuration, NonRetryableError, PlaywrightCrawler, RequestQueue } from 'crawlee';
import { extractArticle, isDocumentUrl, isPdfUrl, normalizeCrawlUrl } from './content.js';
import { documentTypes } from '../config/documents.js';
import { MunicipalHttpClient } from './http-client.js';
import { failureDetails, isChallengePage } from './failures.js';
import { aiLinkScore, decoded, discoverSitemap, isBeforeSince, pdfIdentity, siteKey } from './discovery.js';
import { createPdfProcessor, summarizePdf } from './pdf.js';
import { skipUrlPatterns } from '../config/crawler.js';
import { prepareEmbeddedPage } from './embedded-content.js';
import { createRenderPolicy, isClientRenderedShell, readableText, renderLaunchContext, waitForContent, withBrowserSlot } from './rendering.js';

export async function crawlMunicipality({ municipality, options, onPage, onDocument = async () => {},
  onPdf = async () => {}, onBlockedPdf = async () => {}, onDuplicatePdf = async () => {},
  onSite = async () => {}, onError, onSkipped, delaySecs = 1 / (options.requestsPerSecond ?? 1), pdfProcessor: suppliedProcessor,
  launchContext = renderLaunchContext, previousState = null, pdfCache = null }) {
  const limit = options.maxPagesPerMunicipality ?? options.limit ?? null;
  const fallbackPageCap = options.maxPagesPerSite ?? 2000;
  const since = options.since ?? '2025-01-01';
  const maxDepth = options.maxDepth ?? 10;
  const concurrency = options.maxConcurrentSites ?? 4;
  // At most `requestsPerSecond` requests start per site (fewer under a
  // robots.txt crawl-delay), with enough in flight to keep that pace.
  const requestsAtOnce = options.requestsPerSecond ?? 1;
  const maxDocuments = options.maxDocumentsPerMunicipality ?? 1000;
  const maxPdfsOnAiPage = options.maxPdfsPerAiPage ?? 5;
  const renderEnabled = options.render !== false;
  const isDataportal = municipality.id === 'dataportal' && municipality.type === 'external';
  let renderFailure = null;
  // Sitemap URLs unchanged since a site's last complete crawl are skipped,
  // except AI-looking URLs and pages that matched before. Every earlier match
  // is fetched again, so the newest crawl holds all current AI material.
  const incremental = options.incremental !== false && previousState !== null;
  const previouslyMatched = new Set((previousState?.matchedUrls ?? [])
    .map((url) => normalizeCrawlUrl(url, url, municipality.allowedHosts)).filter(Boolean));
  const isSkippedUrl = (url) => { const { pathname, search } = new URL(url); return skipUrlPatterns.some((pattern) => pattern.test(`${pathname}${search}`)); };
  const client = new MunicipalHttpClient(municipality, { delayMs: delaySecs * 1000 });
  const processor = suppliedProcessor ?? createPdfProcessor({ ocrEnabled: options.ocr !== false });
  const sites = new Map();
  const seenPages = new Set();
  const visitedPages = new Set();
  const selectedDocuments = new Map();
  const contentHashes = new Map();
  const contentLocks = new Map();
  let pageAttempts = 0;
  let documentSlots = 0;
  let phase = 'html';
  let wakeScheduler;

  function ensureSite(url) {
    const key = siteKey(url);
    if (!sites.has(key)) sites.set(key, { key, origin: new URL(url).origin, pending: [], status: 'queued',
      attempts: 0, queuedPages: 0, pagesCrawled: 0, pagesRendered: 0, pdfsRead: 0, skippedByRule: 0, skippedUnchanged: 0, sitemapUrls: 0, largeSitemap: false, sitemapLoaded: false,
      queue: null, renderQueue: null, adds: new Set(), running: false });
    return sites.get(key);
  }
  const pageKey = (url) => `${siteKey(url)}${new URL(url).pathname}${new URL(url).search}`;
  const notify = (site) => onSite({ host: site.key, origin: site.origin, status: site.status,
    pagesAttempted: site.attempts, pagesCrawled: site.pagesCrawled, pagesRendered: site.pagesRendered, pdfsRead: site.pdfsRead,
    skippedByRule: site.skippedByRule, skippedUnchanged: site.skippedUnchanged,
    sitemapUrls: site.sitemapUrls, largeSitemap: site.largeSitemap,
    sitemapErrors: site.sitemapErrors ?? [], sitemapTruncated: site.sitemapTruncated ?? false,
    pageLimitReached: site.pageLimitReached ?? false });

  async function enqueue(site, descriptor) {
    if (site.queue && site.running) {
      const operation = site.queue.addRequest(descriptor, { forefront: descriptor.userData.priority > 0 });
      site.adds.add(operation);
      try { await operation; } finally { site.adds.delete(operation); }
    } else {
      site.pending.push(descriptor);
      if (site.status !== 'running') site.status = 'queued';
      if (!site.running) wakeScheduler?.();
    }
  }

  async function schedulePage(value, base, depth = 0, name = '', fromSitemap = false) {
    const url = normalizeCrawlUrl(value, base, municipality.allowedHosts);
    if (!url || isDocumentUrl(url)) return;
    const key = siteKey(url);
    const isNew = !sites.has(key);
    const site = ensureSite(url);
    if (isBeforeSince(url, since)) {
      if (isNew) await schedulePage(new URL('/', url).href, url, 0);
      return;
    }
    const identity = pageKey(url);
    if (seenPages.has(identity) || (key === siteKey(base) && depth > maxDepth)) return;
    const priority = previouslyMatched.has(url) || aiLinkScore(url, name, options.keywords) > 0;
    // Login, intranet and similar sections never hold public AI material.
    if (!priority && !isNew && isSkippedUrl(url)) { site.skippedByRule += 1; return; }
    if (site.largeSitemap && !fromSitemap && !isNew && !priority) return;
    if (seenPages.size >= 100_000) return;
    const queueCap = limit !== null ? Math.max(3, limit * 3) : site.largeSitemap ? site.sitemapUrls + fallbackPageCap : fallbackPageCap * 5;
    // A full queue of neutral sitemap URLs must not discard an AI link found
    // on a page. The request budget still caps actual HTML attempts.
    if (site.queuedPages >= queueCap && !priority) return;
    seenPages.add(identity);
    site.queuedPages += 1;
    await enqueue(site, { url, uniqueKey: identity, userData: { kind: 'page', depth: isNew ? 0 : depth,
      priority: priority ? 1 : 0 } });
  }

  function selectDocument(value, base, name = '', article = null, genericAllowed = false, sourceSitemapUrl = null) {
    const url = normalizeCrawlUrl(value, base, municipality.allowedHosts, true);
    if (!url || !isDocumentUrl(url) || isBeforeSince(url, since)) return false;
    const pdf = isPdfUrl(url);
    const directMatch = aiLinkScore(url, name, options.keywords) > 0;
    if (!directMatch && !(article && genericAllowed)) return false;
    const identity = pdfIdentity(url);
    const existing = selectedDocuments.get(identity);
    const descriptor = { url, uniqueKey: identity, userData: { kind: pdf ? 'pdf' : 'document', selected: true,
      name: name && !/^(pdf|download|ladda ner|öppna)$/i.test(name.trim()) ? name : decoded(new URL(url).pathname.split('/').at(-1)),
      priority: directMatch ? 2 : 1, selectionReason: directMatch ? 'ai_name_or_url' : 'ai_page',
      sourcePageUrl: sourceSitemapUrl ? null : base, sourceSitemapUrl, sourcePagePublishedAt: article?.publishedAt ?? null } };
    if (!existing || descriptor.userData.priority > existing.userData.priority) selectedDocuments.set(identity, descriptor);
    return !existing;
  }

  // An earlier matching document is fetched even if no crawled page links to it now.
  function selectPreviousDocument(value) {
    const url = normalizeCrawlUrl(value, value, municipality.allowedHosts, true);
    if (!url || !isDocumentUrl(url) || selectedDocuments.has(pdfIdentity(url))) return;
    selectedDocuments.set(pdfIdentity(url), { url, uniqueKey: pdfIdentity(url), userData: { kind: isPdfUrl(url) ? 'pdf' : 'document', selected: true,
      name: decoded(new URL(url).pathname.split('/').at(-1)), priority: 2, selectionReason: 'previous_match',
      sourcePageUrl: null, sourceSitemapUrl: null, sourcePagePublishedAt: null } });
  }

  async function flushPriorityDocuments() {
    for (const document of selectedDocuments.values()) {
      if (document.dispatched || document.userData.priority < 2 || documentSlots >= maxDocuments) continue;
      document.dispatched = true;
      documentSlots += 1;
      await enqueue(ensureSite(document.url), { url: document.url, uniqueKey: document.uniqueKey, userData: document.userData });
    }
  }

  // A PDF whose bytes were fully read before is scored from cached page text,
  // without parsing or OCR. Cache failures never fail the crawl.
  async function extractPdf(body, hash) {
    const cached = pdfCache ? await pdfCache.get(hash).catch(() => null) : null;
    if (cached) return { ...summarizePdf(cached, options.keywords), cachedExtraction: true };
    const extracted = await processor.extract(body, options.keywords);
    if (pdfCache && extracted.extractionComplete) {
      await pdfCache.put(hash, { pages: extracted.pages, pageCount: extracted.pageCount }).catch(() => {});
    }
    return extracted;
  }

  async function reportFailure(request, error) {
    if (error.code === 'page_limit') return;
    const details = failureDetails(error, request);
    if (request.userData.kind === 'pdf' && ['robots_disallowed', 'robots_unavailable', 'blocked', 'challenge', 'rate_limited'].includes(error.code)) {
      await onBlockedPdf({ ...request.userData, ...details, name: request.userData.name });
    }
    if (error.code === 'robots_disallowed') await onSkipped(request.url);
    else await onError(details);
  }

  async function handleDocument(context, site) {
    const { request, response, contentType, body } = context;
    // Never text-extract an incidental PDF returned by a page request.
    if (!request.userData.selected) return;
    const source = { ...request.userData, body, sourceUrl: request.url,
      finalUrl: request.loadedUrl || request.url, publishedAt: null, contentType: contentType.type };
    if (request.userData.kind !== 'pdf') {
      if (documentTypes[contentType.type] && !contentType.type.includes('html')) await onDocument(source);
      else await onError({ url: request.url, code: 'unsupported_document', message: 'Selected document returned an unsupported content type.' });
      return;
    }
    if (!Buffer.from(body).subarray(0, 1024).includes(Buffer.from('%PDF-'))) {
      const error = new NonRetryableError('Selected PDF returned HTML or invalid PDF bytes.');
      error.code = contentType.type.includes('html') ? 'challenge' : 'invalid_pdf';
      await reportFailure(request, error);
      return;
    }
    source.contentType = 'application/pdf';
    const hash = createHash('sha256').update(body).digest('hex');
    // Reserve the hash before asynchronous extraction to deduplicate across sites.
    if (contentLocks.has(hash)) await contentLocks.get(hash);
    if (contentHashes.has(hash)) {
      await onDuplicatePdf({ url: request.url, name: source.name, duplicateOf: contentHashes.get(hash), sha256: hash });
      return;
    }
    let unlock;
    contentLocks.set(hash, new Promise((resolve) => { unlock = resolve; }));
    try {
      let extracted;
      try { extracted = await extractPdf(body, hash); }
      catch (error) {
        await onDocument({ ...source, extractionStatus: 'failed' });
        contentHashes.set(hash, source.finalUrl);
        await onError({ url: request.url, code: 'pdf_extraction_failed', message: error.message });
        return;
      }
      const documentId = await onDocument({ ...source, extractionStatus: extracted.extractionComplete ? 'complete' : 'partial' });
      await onPdf({ ...extracted, url: source.finalUrl, sourceUrl: request.url, name: source.name,
        title: source.name, documentId, sourcePageUrl: source.sourcePageUrl,
        sourceSitemapUrl: source.sourceSitemapUrl,
        sourcePagePublishedAt: source.sourcePagePublishedAt, publishedAt: null, crawledAt: new Date().toISOString(),
        sha256: hash, selectionReason: source.selectionReason });
      contentHashes.set(hash, source.finalUrl);
      site.pdfsRead += 1;
    } finally { contentLocks.delete(hash); unlock(); }
  }

  // Shared by server HTML (Cheerio) and browser-rendered pages (Playwright).
  async function processPage(site, { $, request, url, body, contentType, statusCode, extraction }) {
    const article = extractArticle($, options.keywords);
    site.pagesCrawled += 1;
    await onPage(article ? { ...article, ...extraction, type: 'html', url, crawledAt: new Date().toISOString() } : null,
      article ? { body, contentType, sourceUrl: request.url, finalUrl: url, title: article.title, publishedAt: article.publishedAt } : null,
      { url, ...extraction, title: $('title').text().trim(), statusCode, crawledAt: new Date().toISOString(), contentType, sizeBytes: Buffer.byteLength(body) });
    const links = $('a[href]').toArray().map((element) => {
      const link = $(element);
      return { url: link.attr('href'), name: link.attr('download') || link.attr('aria-label') || link.attr('title') || link.text().trim() };
    });
    let genericPdfs = 0;
    const pagePdfIdentities = new Set();
    for (const link of links) {
      const next = normalizeCrawlUrl(link.url, url, municipality.allowedHosts, true);
      if (!next) continue;
      if (isDocumentUrl(next)) {
        // A neutral PDF isn't selected for reading, but its subdomain
        // still gets discovered and can expose relevant pages elsewhere.
        if (!sites.has(siteKey(next))) await schedulePage(new URL('/', next).href, url, 0);
        const direct = aiLinkScore(next, link.name, options.keywords) > 0;
        const pdfKey = pdfIdentity(next);
        if (!direct && isPdfUrl(next) && !pagePdfIdentities.has(pdfKey)) {
          pagePdfIdentities.add(pdfKey);
          genericPdfs += 1;
        }
        selectDocument(next, url, link.name, article, !isPdfUrl(next) || genericPdfs <= maxPdfsOnAiPage);
      } else {
        await schedulePage(next, url, siteKey(next) === siteKey(url) ? request.userData.depth + 1 : 0, link.name);
      }
    }
    await flushPriorityDocuments();
    await notify(site);
  }

  // A fresh crawler per render pass: each run() tears down its browser pool.
  function createRenderer(site, config) {
    const policy = createRenderPolicy(client);
    return new PlaywrightCrawler({
      requestQueue: site.renderQueue, maxConcurrency: 1, maxRequestRetries: 2,
      useSessionPool: false, navigationTimeoutSecs: 60, requestHandlerTimeoutSecs: 120,
      respectRobotsTxtFile: false, launchContext,
      browserPoolOptions: { useFingerprints: false },
      preNavigationHooks: [async ({ page }) => {
        await page.setExtraHTTPHeaders({ 'accept-language': 'sv-SE,sv;q=0.9,en;q=0.7' });
        await page.route('**/*', (route) => policy.route(route));
      }],
      async requestHandler({ page, request, response, parseWithCheerio }) {
        // Wait for client-side data requests; a page that keeps polling still renders.
        await waitForContent(page);
        const url = normalizeCrawlUrl(page.url(), request.url, municipality.allowedHosts) ?? request.url;
        const $ = await parseWithCheerio();
        if (isChallengePage($)) {
          const error = new NonRetryableError('Bot challenge detected; no bypass attempted.');
          error.code = 'challenge';
          await reportFailure(request, error);
          return;
        }
        if (!readableText($)) {
          await onError({ url, code: 'empty_source_content', message: 'Page had no readable content after browser rendering.',
            blockedRequests: policy.blockedRequests });
        }
        site.pagesRendered += 1;
        await processPage(site, { $, request, url, body: await page.content(), contentType: 'text/html',
          statusCode: response?.status() ?? null, extraction: { extractionMethod: 'browser_rendered' } });
      },
      failedRequestHandler: async ({ request }, error) => reportFailure(request, error),
    }, config);
  }

  async function runSite(site) {
    site.running = true;
    site.status = 'running';
    await notify(site);
    const config = new Configuration({ persistStorage: false, defaultRequestQueueId: randomUUID(), defaultKeyValueStoreId: randomUUID() });
    try {
      if (phase === 'html' && !site.sitemapLoaded && site.pending.some(({ userData }) => userData.kind === 'page')) {
        site.sitemapLoaded = true;
        try {
          const sitemap = await discoverSitemap({ origin: site.origin, client, allowedHosts: municipality.allowedHosts });
          site.sitemapUrls = sitemap.entries.length;
          site.largeSitemap = sitemap.entries.length >= 100;
          site.sitemapErrors = sitemap.errors;
          site.sitemapTruncated = sitemap.truncated;
          const entries = sitemap.entries.map((entry) => ({ ...entry, priority: aiLinkScore(entry.url, '', options.keywords) }))
            .sort((a, b) => b.priority - a.priority);
          // Only large sitemaps drive discovery on their own, so skipping a page
          // there cannot hide links to pages found nowhere else.
          const crawledAt = incremental && site.largeSitemap ? Date.parse(previousState.sites?.[site.key]?.completeCrawlAt) : NaN;
          for (const entry of entries) {
            if (isDocumentUrl(entry.url)) selectDocument(entry.url, site.origin, '', null, false, entry.sitemapUrl);
            else if (Date.parse(entry.lastmod) < crawledAt && !entry.priority && !previouslyMatched.has(entry.url)) site.skippedUnchanged += 1;
            else await schedulePage(entry.url, site.origin, 0, '', true);
          }
          await flushPriorityDocuments();
        } catch (error) { site.sitemapErrors = [{ url: site.origin, code: error.code, message: error.message }]; }
      }
      site.queue = await RequestQueue.open(randomUUID(), { config });
      site.renderQueue = await RequestQueue.open(randomUUID(), { config });
      const initial = site.pending.splice(0).sort((a, b) => b.userData.priority - a.userData.priority);
      await site.queue.addRequests(initial);
      const crawler = new CheerioCrawler({
        requestQueue: site.queue, httpClient: client, maxConcurrency: requestsAtOnce, maxRequestRetries: 2,
        useSessionPool: false, navigationTimeoutSecs: 60, requestHandlerTimeoutSecs: 600,
        respectRobotsTxtFile: false,
        additionalMimeTypes: [...Object.keys(documentTypes), 'application/octet-stream'],
        preNavigationHooks: [({ request }) => {
          if (request.userData.kind !== 'page' || request.userData.reserved) return;
          const siteCap = site.largeSitemap ? Math.max(fallbackPageCap, site.sitemapUrls + 1) : fallbackPageCap;
          if ((limit !== null && pageAttempts >= limit) || site.attempts >= siteCap) {
            site.pageLimitReached = true;
            const error = new NonRetryableError('HTML page budget reached.');
            error.code = 'page_limit';
            throw error;
          }
          request.userData.reserved = true;
          pageAttempts += 1;
          site.attempts += 1;
        }],
        async requestHandler(context) {
          const { $, request, contentType, body, response } = context;
          if (request.userData.kind !== 'page') { await handleDocument(context, site); await notify(site); return; }
          if (!$ || !['text/html', 'application/xhtml+xml'].includes(contentType.type)) return;
          const url = request.loadedUrl || request.url;
          if (isChallengePage($)) {
            const error = new NonRetryableError('Bot challenge detected; no bypass attempted.');
            error.code = 'challenge';
            await reportFailure(request, error);
            return;
          }
          const identity = pageKey(url);
          if (visitedPages.has(identity)) return;
          visitedPages.add(identity);
          const embedded = prepareEmbeddedPage($, municipality);
          if (!embedded && isClientRenderedShell($)) {
            if (renderEnabled && !renderFailure) {
              // Render client-side apps in a browser; the HTML attempt is already counted.
              await site.renderQueue.addRequest({ url, uniqueKey: `render:${identity}`,
                userData: { ...request.userData, kind: 'render', reserved: true } });
              return;
            }
            await onError(renderFailure ? { url, code: 'render_failed', message: renderFailure }
              : { url, code: 'client_rendered_page', message: 'Page content requires JavaScript and rendering is disabled.' });
          } else if (isDataportal && !readableText($)) {
            await onError({ url, code: 'empty_source_content', message: 'Dataportal returned no readable HTML or embedded page content.' });
          }
          await processPage(site, { $, request, url, body, contentType: contentType.type, statusCode: response.statusCode,
            extraction: embedded ? { extractionMethod: 'embedded_json' } : {} });
        },
        failedRequestHandler: async ({ request }, error) => reportFailure(request, error),
      }, config);
      do {
        await crawler.run();
        await Promise.all([...site.adds]);
        if (!await site.renderQueue.isFinished()) {
          try { await withBrowserSlot(() => createRenderer(site, config).run()); }
          catch (error) {
            // A browser that cannot start must not fail the site's HTML crawl.
            // Stop rendering for this source and report every page left unrendered.
            renderFailure = `Browser rendering failed: ${[error.message, error.cause?.message].filter(Boolean).join(' ').slice(0, 2000)}`;
            for (let pending; (pending = await site.renderQueue.fetchNextRequest());) {
              await onError({ url: pending.url, code: 'render_failed', message: renderFailure });
              await site.renderQueue.markRequestHandled(pending);
            }
          }
          await Promise.all([...site.adds]);
        }
      } while (!await site.queue.isFinished() || !await site.renderQueue.isFinished());
      site.status = site.pending.length ? 'queued' : site.pageLimitReached ? 'limited' : 'completed';
    } catch (error) {
      site.status = 'failed';
      await onError({ url: site.origin, code: 'site_failed', message: error.message,
        ...(error.cause ? { cause: String(error.cause.message ?? error.cause).slice(0, 2000) } : {}) });
    } finally {
      site.running = false;
      site.queue = null;
      site.renderQueue = null;
      await config.getEventManager().close();
      await notify(site);
    }
  }

  async function drainSites() {
    const active = new Map();
    while (true) {
      for (const site of sites.values()) {
        if (active.size >= concurrency) break;
        if (!site.running && site.pending.length && !active.has(site.key)) {
          const operation = runSite(site).finally(() => active.delete(site.key));
          active.set(site.key, operation);
        }
      }
      if (!active.size) break;
      // Wake as soon as a page discovers another site. Waiting only for an
      // existing crawler to finish would serialize subdomains behind the main.
      const discovered = new Promise((resolve) => { wakeScheduler = resolve; });
      await Promise.race([...active.values(), discovered]);
      wakeScheduler = undefined;
    }
  }

  try {
    for (const seed of municipality.startUrls) await schedulePage(seed, seed);
    if (incremental) {
      for (const url of previousState.matchedUrls ?? []) {
        if (isDocumentUrl(url)) selectPreviousDocument(url); else await schedulePage(url, url);
      }
      await flushPriorityDocuments();
    }
    await drainSites();
    phase = 'documents';
    // AI-named PDFs were dispatched ahead of HTML as discovered. Defer neutral
    // attachments until discovery ends so they cannot consume that budget first.
    const documents = [...selectedDocuments.values()].filter(({ dispatched }) => !dispatched)
      .sort((a, b) => b.userData.priority - a.userData.priority).slice(0, Math.max(0, maxDocuments - documentSlots));
    for (const document of documents) {
      document.dispatched = true;
      await enqueue(ensureSite(document.url), { url: document.url, uniqueKey: document.uniqueKey, userData: document.userData });
    }
    await drainSites();
  } finally { if (!suppliedProcessor) await processor.close(); }
}

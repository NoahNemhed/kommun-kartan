import { randomUUID } from 'node:crypto';
import { CheerioCrawler, Configuration, HttpCrawler } from 'crawlee';
import { extractArticle, isDocumentUrl, keywordMatches, normalizeCrawlUrl } from './content.js';
import { documentTypes, maxDocumentBytes } from './documents.js';
import { MunicipalHttpClient } from './http-client.js';
import { failureDetails, isChallengePage } from './failures.js';

export async function crawlMunicipality({ municipality, options, onPage, onDocument = async () => {}, onError, onSkipped, delaySecs = 2 }) {
  const documentRequests = new Map();
  const httpClient = new MunicipalHttpClient(municipality, { delayMs: delaySecs * 1000 });
  const reportFailure = async (request, error) => {
    if (error.code === 'robots_disallowed') await onSkipped(request.url);
    else await onError(failureDetails(error, request));
  };
  const queuedUrls = new Set();
  const visitedUrls = new Set();
  const queueLimit = options.maxPagesPerMunicipality * 5;
  const config = new Configuration({
    persistStorage: false,
    // Each municipality/job gets a fresh queue, even on repeated runs.
    defaultRequestQueueId: randomUUID(),
    defaultKeyValueStoreId: randomUUID(),
  });
  const startUrls = municipality.startUrls.map((url) => (
    normalizeCrawlUrl(url, url, municipality.allowedHosts)
  )).filter(Boolean);
  startUrls.forEach((url) => queuedUrls.add(url));

  const crawler = new CheerioCrawler({
    maxRequestsPerCrawl: options.maxPagesPerMunicipality,
    maxCrawlDepth: options.maxDepth,
    maxConcurrency: 1,
    maxRequestsPerMinute: delaySecs ? 30 : 10_000,
    httpClient,
    maxRequestRetries: 2,
    useSessionPool: false,
    navigationTimeoutSecs: 30,
    requestHandlerTimeoutSecs: 60,
    respectRobotsTxtFile: false, // Enforced by the shared fail-closed HTTP client.
    preNavigationHooks: [(_context, requestOptions) => {
      requestOptions.headers = {
        ...requestOptions.headers,
        'user-agent': 'KommunKartanBot/1.0',
        'accept-language': 'sv-SE,sv;q=0.9,en;q=0.7',
      };
    }],
    async requestHandler({ $, body, request, response, contentType, enqueueLinks }) {
      const url = normalizeCrawlUrl(request.loadedUrl || request.url, request.url, municipality.allowedHosts);
      if (!url) {
        await onError({ url: request.url, message: 'Redirected outside the configured municipal hosts.' });
        return;
      }
      if (response.statusCode >= 400) {
        await onError({ url, message: `HTTP ${response.statusCode}` });
        return;
      }
      if (!$ || !['text/html', 'application/xhtml+xml'].includes(contentType.type) || visitedUrls.has(url)) return;
      if (isChallengePage($)) {
        await onError({ url, code: 'challenge', statusCode: response.statusCode, attempts: request.retryCount + 1,
          message: 'Bot challenge page detected; no bypass attempted.', recordedAt: new Date().toISOString() });
        return;
      }
      visitedUrls.add(url);

      const article = extractArticle($, options.keywords);
      await onPage(article ? { ...article, url, crawledAt: new Date().toISOString() } : null, article ? {
        body, contentType: contentType.type, sourceUrl: request.url, finalUrl: url,
        publishedAt: article.publishedAt, title: article.title,
      } : null, { url, title: $('title').text().trim(), statusCode: response.statusCode,
        crawledAt: new Date().toISOString(), contentType: contentType.type, sizeBytes: Buffer.byteLength(body) });

      // Discover links on ALL pages, including pages that don't mention AI.
      // Rank AI links first; don't remove generic navigation before discovery.
      const candidates = [];
      $('a[href]').each((_index, element) => {
        const link = $(element);
        const documentUrl = normalizeCrawlUrl(link.attr('href'), url, municipality.allowedHosts, true);
        if (documentUrl && isDocumentUrl(documentUrl)) {
          if (documentRequests.size < options.maxDocumentsPerMunicipality
            && (article || keywordMatches(`${documentUrl} ${link.text()}`, options.keywords).length)) {
            documentRequests.set(documentUrl, { url: documentUrl, userData: {
              sourcePageUrl: url, title: link.text().trim(), publishedAt: null,
              sourcePagePublishedAt: article?.publishedAt ?? null,
            } });
          }
          return;
        }
        const nextUrl = normalizeCrawlUrl(link.attr('href'), url, municipality.allowedHosts);
        if (!nextUrl || queuedUrls.has(nextUrl)) return;
        let decodedUrl = nextUrl;
        try { decodedUrl = decodeURI(nextUrl); } catch { /* Keep malformed escapes literal. */ }
        const score = keywordMatches(`${decodedUrl} ${link.text()}`, options.keywords).length;
        candidates.push({ url: nextUrl, score });
      });
      candidates.sort((a, b) => b.score - a.score);
      const priorityUrls = [];
      const urls = [];
      for (const candidate of candidates) {
        if (queuedUrls.size >= queueLimit) break;
        if (queuedUrls.has(candidate.url)) continue;
        queuedUrls.add(candidate.url);
        (candidate.score ? priorityUrls : urls).push(candidate.url);
      }
      await enqueueLinks({ urls: priorityUrls, strategy: 'all', forefront: true });
      await enqueueLinks({ urls, strategy: 'all' });
    },
    async failedRequestHandler({ request }, error) {
      await reportFailure(request, error);
    },
    async onSkippedRequest({ url, reason }) {
      if (reason === 'robotsTxt') await onSkipped(url);
    },
  }, config);

  try {
    await crawler.run(startUrls);
  } finally {
    // Release per-run event listeners and in-memory queues.
    await config.getEventManager().close();
  }

  if (documentRequests.size) {
    const documentConfig = new Configuration({ persistStorage: false, defaultRequestQueueId: randomUUID(), defaultKeyValueStoreId: randomUUID() });
    const downloader = new HttpCrawler({
      maxConcurrency: 1,
      maxRequestsPerCrawl: options.maxDocumentsPerMunicipality,
      httpClient,
      maxRequestsPerMinute: delaySecs ? 30 : 10_000,
      maxRequestRetries: 2,
      useSessionPool: false,
      navigationTimeoutSecs: 30,
      respectRobotsTxtFile: false,
      additionalMimeTypes: Object.keys(documentTypes),
      preNavigationHooks: [(_context, requestOptions) => {
        requestOptions.headers = { ...requestOptions.headers, 'user-agent': 'KommunKartanBot/1.0' };
      }],
      async requestHandler({ request, response, body, contentType }) {
        const finalUrl = normalizeCrawlUrl(request.loadedUrl || request.url, request.url, municipality.allowedHosts, true);
        if (!finalUrl || response.statusCode >= 400) {
          await onError({ url: request.url, message: !finalUrl ? 'Document redirected outside municipal hosts.' : `HTTP ${response.statusCode}` });
          return;
        }
        if (!documentTypes[contentType.type] || ['text/html', 'application/xhtml+xml'].includes(contentType.type)) {
          await onError({ url: request.url, message: 'Document returned an unsupported type or an HTML error/login page.' });
          return;
        }
        if (body.length > maxDocumentBytes) {
          await onError({ url: request.url, message: 'Document exceeds 20 MiB.' });
          return;
        }
        await onDocument({ ...request.userData, body, contentType: contentType.type, sourceUrl: request.url, finalUrl });
      },
      async failedRequestHandler({ request }, error) { await reportFailure(request, error); },
      async onSkippedRequest({ url, reason }) { if (reason === 'robotsTxt') await onSkipped(url); },
    }, documentConfig);
    try { await downloader.run([...documentRequests.values()]); }
    finally { await documentConfig.getEventManager().close(); }
  }
}

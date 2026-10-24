import { Readable } from 'node:stream';
import { setTimeout as sleep } from 'node:timers/promises';
import { NonRetryableError } from 'crawlee';
import robotsParser from 'robots-parser';
import { maxDocumentBytes } from '../config/documents.js';
import { httpFailure, retryAfterMillis } from './failures.js';
import { isMunicipalHost } from './scope.js';
// www and its bare hostname share a pacing budget.
const hostKey = (value) => new URL(value).host.replace(/^www\./, '');

export const botName = 'KommunKartanBot';

// Use this instead of AbortSignal.timeout. Its timer captures the async
// context it was created in (on Node 24, a crawler request with its parsed
// page) and is held until the signal is collected, but that context also
// references the signal, so neither is ever freed and every page leaks.
// This timer is released when it fires or is cleared.
export function timeoutSignal(ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('The operation timed out.', 'TimeoutError')), ms);
  timer.unref?.();
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}
export class CrawlPolicyError extends NonRetryableError {
  constructor(code, message, details = {}) { super(message); this.code = code; Object.assign(this, details); }
}

// One policy instance is shared by HTML, documents, redirects and retries.
// Native fetch uses manual redirects so each destination is checked BEFORE access.
export class MunicipalHttpClient {
  constructor(municipality, { delayMs = 1000 } = {}) {
    this.hosts = municipality.allowedHosts;
    this.ports = new Set(municipality.startUrls.map((url) => new URL(url).port));
    this.delayMs = delayMs;
    this.robots = new Map();
    this.rates = new Map();
  }

  checkScope(value) {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password
      || !isMunicipalHost(url.hostname, this.hosts) || !this.ports.has(url.port)) {
      throw new CrawlPolicyError('out_of_scope', `URL outside municipal hosts: ${url.href}`);
    }
    return url;
  }

  rate(value) {
    const key = hostKey(value);
    if (!this.rates.has(key)) this.rates.set(key, { delayMs: this.delayMs, nextRequestAt: 0, lastRequestAt: 0, failures: 0, tail: Promise.resolve() });
    return this.rates.get(key);
  }

  async throttle(signal, url) {
    const rate = this.rate(url);
    const previous = rate.tail;
    let release;
    rate.tail = new Promise((resolve) => { release = resolve; });
    await previous;
    try {
      const wait = rate.nextRequestAt - Date.now();
      if (wait > 0) await sleep(wait, undefined, { signal });
      rate.lastRequestAt = Date.now();
      rate.nextRequestAt = rate.lastRequestAt + rate.delayMs;
    } finally { release(); }
  }

  async readBody(response, limit) {
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body ?? []) {
      size += chunk.length;
      if (size > limit) throw new CrawlPolicyError('too_large', `Response exceeds ${limit} bytes.`);
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async loadRobots(origin, signal) {
    let url = new URL('/robots.txt', origin);
    for (let redirects = 0; redirects <= 5; redirects += 1) {
      this.checkScope(url);
      await this.throttle(signal, url);
      const response = await fetch(url, { redirect: 'manual', signal, headers: { 'user-agent': `${botName}/1.0` } });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        await response.body?.cancel();
        const location = response.headers.get('location');
        if (!location) break;
        url = new URL(location, url);
        continue;
      }
      if ([404, 410].includes(response.status)) {
        await response.body?.cancel();
        return robotsParser(`${origin}/robots.txt`, '');
      }
      if (response.status !== 200 || /text\/html/i.test(response.headers.get('content-type') || '')) {
        await response.body?.cancel();
        throw new CrawlPolicyError('robots_unavailable', `Cannot verify robots.txt (${response.status}) at ${origin}.`, {
          statusCode: response.status, retryAfter: response.headers.get('retry-after'),
        });
      }
      const body = await this.readBody(response, 512 * 1024);
      const rules = robotsParser(`${origin}/robots.txt`, body.toString('utf8'));
      const crawlDelay = rules.getCrawlDelay(botName);
      if (Number.isFinite(crawlDelay) && crawlDelay > 0) {
        const rate = this.rate(origin);
        rate.delayMs = Math.max(rate.delayMs, crawlDelay * 1000);
        rate.nextRequestAt = Math.max(rate.nextRequestAt, rate.lastRequestAt + rate.delayMs);
      }
      return rules;
    }
    throw new CrawlPolicyError('robots_unavailable', `Too many robots.txt redirects at ${origin}.`);
  }

  async getRobots(value, signal) {
    const url = this.checkScope(value);
    const timeout = signal ? null : timeoutSignal(30_000);
    if (!this.robots.has(url.origin)) this.robots.set(url.origin, this.loadRobots(url.origin, signal ?? timeout.signal));
    let rules;
    try { rules = await this.robots.get(url.origin); }
    catch (error) {
      throw new CrawlPolicyError('robots_unavailable', `Cannot verify robots.txt: ${error.message}`, {
        statusCode: error.statusCode, retryAfter: error.retryAfter,
      });
    } finally { timeout?.clear(); }
    return rules;
  }

  async allowed(value, signal) {
    const url = this.checkScope(value);
    const rules = await this.getRobots(url, signal);
    if (rules.isAllowed(url.href, botName) === false) throw new CrawlPolicyError('robots_disallowed', `robots.txt disallows ${url.href}`);
    return url;
  }

  // The timeout also covers reading the body; it is cleared once the body has
  // been read or the request fails.
  async stream(request, onRedirect) {
    const timeout = timeoutSignal(30_000);
    try { return await this.fetchResponse(request, onRedirect, timeout); }
    catch (error) { timeout.clear(); throw error; }
  }

  async fetchResponse(request, onRedirect, timeout) {
    const signal = AbortSignal.any([timeout.signal, ...(request.signal ? [request.signal] : [])]);
    let url = await this.allowed(request.url, signal);
    const redirectUrls = [];
    for (let redirects = 0; redirects <= 5; redirects += 1) {
      await this.throttle(signal, url);
      const rate = this.rate(url);
      let response;
      try {
        response = await fetch(url, {
          redirect: 'manual', signal,
          headers: { 'user-agent': `${botName}/1.0`, 'accept-language': 'sv-SE,sv;q=0.9,en;q=0.7' },
        });
      } catch (error) {
        rate.failures += 1;
        rate.nextRequestAt = Math.max(rate.nextRequestAt, Date.now() + 1000 * 2 ** Math.min(rate.failures, 6));
        const failure = new Error(error.message, { cause: error });
        failure.code = error.name?.includes('Timeout') ? 'timeout' : 'network_error';
        throw failure;
      }
      const headers = Object.fromEntries(response.headers);
      if (response.status >= 400) {
        await response.body?.cancel();
        const retryAfter = response.headers.get('retry-after');
        const failure = httpFailure(response.status, url.href, retryAfter);
        if (failure.retryable) {
          rate.failures += 1;
          rate.nextRequestAt = Math.max(rate.nextRequestAt, Date.now() + Math.max(
            retryAfterMillis(retryAfter), 1000 * 2 ** Math.min(rate.failures, 6),
          ));
        }
        throw failure;
      }
      rate.failures = 0;
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        await response.body?.cancel();
        const location = response.headers.get('location');
        if (!location) throw new CrawlPolicyError('invalid_redirect', 'Redirect is missing a Location header.');
        const next = await this.allowed(new URL(location, url), signal);
        onRedirect?.({ url: url.href, headers, statusCode: response.status }, { url: next.href, headers: {} });
        redirectUrls.push(url);
        url = next;
        continue;
      }
      const stream = Readable.from((async function* () {
        let size = 0;
        try {
          for await (const chunk of response.body ?? []) {
            size += chunk.length;
            if (size > maxDocumentBytes) throw new CrawlPolicyError('too_large', 'Response exceeds 20 MiB.');
            yield Buffer.from(chunk);
          }
        } finally { timeout.clear(); }
      })());
      return { stream, request, redirectUrls, url: url.href, headers, statusCode: response.status,
        statusMessage: response.statusText, trailers: {}, complete: true };
    }
    throw new CrawlPolicyError('invalid_redirect', 'Too many redirects.');
  }

  async sendRequest(request) {
    const response = await this.stream(request);
    const chunks = [];
    for await (const chunk of response.stream) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    return { ...response, body: request.responseType === 'buffer' ? bytes
      : request.responseType === 'json' ? JSON.parse(bytes.toString()) : bytes.toString() };
  }
}

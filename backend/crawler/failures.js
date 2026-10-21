import { NonRetryableError } from 'crawlee';

export function retryAfterMillis(value, now = Date.now()) {
  if (!value) return 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - now) : 0;
}

export function httpFailure(statusCode, url, retryAfter = null) {
  const retryable = statusCode === 408 || statusCode === 429 || statusCode >= 500;
  const error = retryable ? new Error(`HTTP ${statusCode} at ${url}`) : new NonRetryableError(`HTTP ${statusCode} at ${url}`);
  Object.assign(error, {
    code: statusCode === 429 ? 'rate_limited' : [401, 403, 407, 451].includes(statusCode) ? 'blocked'
      : statusCode === 404 || statusCode === 410 ? 'not_found' : statusCode >= 500 ? 'server_error' : 'http_error',
    statusCode, retryable, retryAfter,
  });
  return error;
}

export function failureDetails(error, request) {
  return {
    url: request.url,
    code: error.code || (error.name?.includes('Timeout') || /timed?\s*out/i.test(error.message) ? 'timeout' : 'network_error'),
    message: error.message,
    statusCode: error.statusCode ?? null,
    retryAfter: error.retryAfter ?? null,
    attempts: request.retryCount + 1,
    recordedAt: new Date().toISOString(),
  };
}

export function isChallengePage($) {
  const title = $('title').text().trim();
  return /^(?:just a moment|access denied|attention required|verify you are human|åtkomst nekad|robotkontroll)[.!…\s]*$/i.test(title)
    || !!$('#challenge-running, #cf-challenge-running, form#challenge-form, [data-captcha-challenge]').length;
}

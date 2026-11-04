// Fixed-window rate limit per client IP, kept in memory. The API runs as a
// single process, so no shared store is needed. Over the limit, requests get
// 429 with Retry-After; every response carries RateLimit-* headers.
export function rateLimit({ windowMs = 60_000, max = 60, now = Date.now } = {}) {
  const clients = new Map();

  // Drop finished windows now and then so the map cannot grow without bound.
  const sweep = setInterval(() => {
    const time = now();
    for (const [key, entry] of clients) if (entry.resetAt <= time) clients.delete(key);
  }, windowMs);
  sweep.unref();

  return function rateLimitMiddleware(req, res, next) {
    const time = now();
    const key = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    let entry = clients.get(key);
    if (!entry || entry.resetAt <= time) {
      entry = { count: 0, resetAt: time + windowMs };
      clients.set(key, entry);
    }
    entry.count += 1;

    const resetSeconds = Math.max(0, Math.ceil((entry.resetAt - time) / 1000));
    res.set('RateLimit-Limit', String(max));
    res.set('RateLimit-Remaining', String(Math.max(0, max - entry.count)));
    res.set('RateLimit-Reset', String(resetSeconds));

    if (entry.count > max) {
      res.set('Retry-After', String(resetSeconds));
      return res.status(429).json({ error: 'Too many requests. Try again later.' });
    }
    next();
  };
}

// Reads RATE_LIMIT_MAX and RATE_LIMIT_WINDOW_MS, ignoring invalid values.
export function rateLimitOptionsFromEnv(env = process.env) {
  const positive = (value) => {
    const number = Number(value);
    return Number.isInteger(number) && number > 0 ? number : undefined;
  };
  const options = {};
  const max = positive(env.RATE_LIMIT_MAX);
  const windowMs = positive(env.RATE_LIMIT_WINDOW_MS);
  if (max) options.max = max;
  if (windowMs) options.windowMs = windowMs;
  return options;
}

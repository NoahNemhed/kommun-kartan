import { GoogleGenAI } from '@google/genai';

export const defaultModel = 'gemini-3.8-flash';
// The response carries the model that produced it, which may be a fallback.
export const modelKey = Symbol('model');

export class QuotaExhaustedError extends Error {
  constructor(message, retryAfterSeconds) {
    super(message);
    this.code = 'quota_exhausted';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

// Gemini puts quota details in the error message as JSON: RetryInfo says when to
// retry, QuotaFailure which limit was hit (per minute or per day).
export function quotaDetails(error) {
  let details = [];
  try { details = JSON.parse(error.message).error?.details ?? []; } catch { /* Not a JSON error. */ }
  const retryDelay = details.find((entry) => entry['@type']?.endsWith('RetryInfo'))?.retryDelay;
  const quotaIds = details.filter((entry) => entry['@type']?.endsWith('QuotaFailure'))
    .flatMap(({ violations = [] }) => violations.map(({ quotaId }) => quotaId ?? ''));
  const retryAfterSeconds = retryDelay ? Number.parseFloat(retryDelay) : null;
  return { retryAfterSeconds, daily: quotaIds.some((id) => /PerDay/i.test(id)) || retryAfterSeconds > 300 };
}

// Gemini client returning parsed JSON that follows `schema`. GEMINI_MODEL may
// list several models, comma-separated: each has its own free-tier quota, so
// when one is used up for the day (or stays overloaded) the next is used.
// Short rate limits and temporary server errors are retried.
export function createGeminiClient({ apiKey = process.env.GEMINI_API_KEY, models = (process.env.GEMINI_MODEL || defaultModel).split(','),
  attempts = 4, retryDelayMs = 10_000, overloadCooldownMs = 15 * 60_000, ai = new GoogleGenAI({ apiKey }) } = {}) {
  if (!apiKey) throw new Error('Missing GEMINI_API_KEY. Add GEMINI_API_KEY=... to backend/.env.');
  const available = models.map((name) => name.trim()).filter(Boolean);
  const exhausted = new Map();
  // A model still overloaded after its retries is tried last for a while, so
  // each municipality does not wait for it again.
  const overloadedUntil = new Map();
  const candidates = () => {
    const usable = available.filter((name) => !exhausted.has(name));
    const cooling = (name) => (overloadedUntil.get(name) ?? 0) > Date.now();
    return [...usable.filter((name) => !cooling(name)), ...usable.filter(cooling)];
  };

  async function generate(model, prompt, schema) {
    for (let attempt = 1; ; attempt += 1) {
      try {
        const response = await ai.models.generateContent({ model, contents: prompt,
          config: { responseMimeType: 'application/json', responseJsonSchema: schema, temperature: 0 } });
        return JSON.parse(response.text);
      } catch (error) {
        const { retryAfterSeconds, daily } = error.status === 429 ? quotaDetails(error) : {};
        if (daily) throw new QuotaExhaustedError(`Daily Gemini quota used up for ${model}.`, retryAfterSeconds);
        if (attempt >= attempts || ![429, 500, 503].includes(error.status)) throw error;
        const delay = retryAfterSeconds ? Math.ceil(retryAfterSeconds) * 1000 : retryDelayMs * attempt;
        console.error(`Gemini ${model} returned ${error.status}, retrying in ${delay / 1000}s...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  return {
    get model() { return candidates()[0] ?? available.at(-1); },
    async generateJson(prompt, schema) {
      let lastError;
      for (const model of candidates()) {
        try {
          return { ...await generate(model, prompt, schema), [modelKey]: model };
        } catch (error) {
          if (error instanceof QuotaExhaustedError) exhausted.set(model, error);
          else if (error.status === 503) overloadedUntil.set(model, Date.now() + overloadCooldownMs);
          else throw error;
          lastError = error;
          console.error(`${error.message.slice(0, 120)} Trying the next model.`);
        }
      }
      if (available.every((name) => exhausted.has(name))) {
        const wait = Math.min(...[...exhausted.values()].map(({ retryAfterSeconds }) => retryAfterSeconds ?? Infinity));
        throw new QuotaExhaustedError(`Daily Gemini quota used up for ${available.join(', ')}.${Number.isFinite(wait) ? ` Retry in ${Math.ceil(wait / 3600)} h.` : ''}`, wait);
      }
      throw lastError;
    },
  };
}

import { classificationLimits, criteria, maturityLevel } from '../config/criteria.js';
import { namePlaceholder, redactPersonalData } from './privacy.js';

const comparable = (value) => value.normalize('NFC').toLowerCase()
  .replace(/[“”„"«»]/g, '"').replace(/[‘’‚']/g, "'").replace(/[‐‑‒–—−]/g, '-')
  .replace(/\s+/g, ' ').trim();
const wildcard = new RegExp(`${namePlaceholder.replace(/[[\]]/g, '\\$&')}|…|\\.\\.\\.`, 'g');
const minimumQuoteCharacters = 15;

// A quote counts only if it appears in the source text. [namn] and an
// ellipsis may stand for omitted text; the remaining parts must appear in order.
export function quoteInSource(quote, text) {
  const parts = comparable(quote).replace(/^["']+|["']+$/g, '').split(wildcard).map((part) => part.trim()).filter(Boolean);
  if (parts.join('').length < minimumQuoteCharacters) return false;
  const haystack = comparable(text);
  let from = 0;
  for (const part of parts) {
    const index = haystack.indexOf(part, from);
    if (index < 0) return false;
    from = index + part.length;
  }
  return true;
}

// Turns the model's answer into a score that never exists without a source:
// unknown sources and quotes not found in the source are dropped, and a
// criterion left without evidence gets 0 points. Points are capped per criterion.
export function validateClassification(response, sources, limits = classificationLimits) {
  const byRef = new Map(sources.map((source) => [source.ref, source]));
  const answers = new Map((Array.isArray(response?.criteria) ? response.criteria : []).map((entry) => [String(entry?.id), entry]));
  let rejectedEvidence = 0;
  const results = criteria.map(({ id, title, maximumPoints }) => {
    const answer = answers.get(id) ?? {};
    const evidence = [];
    for (const item of Array.isArray(answer.evidence) ? answer.evidence : []) {
      if (evidence.length >= limits.maxQuotesPerCriterion) break;
      const source = byRef.get(String(item?.source ?? '').trim().replace(/^\[|\]$/g, ''));
      const quote = redactPersonalData(String(item?.quote ?? '').trim()).slice(0, limits.maxQuoteCharacters);
      if (!source || !quoteInSource(quote, source.text) || evidence.some((entry) => entry.sourceId === source.id && entry.quote === quote)) {
        rejectedEvidence += 1;
        continue;
      }
      evidence.push({ sourceId: source.id, quote });
    }
    const claimed = Number.isFinite(answer.points) ? Math.round(answer.points) : 0;
    const points = evidence.length ? Math.min(Math.max(claimed, 0), maximumPoints) : 0;
    return { id, title, points, maximumPoints, rationale: redactPersonalData(String(answer.rationale ?? '').trim()), evidence };
  });
  const totalScore = results.reduce((sum, { points }) => sum + points, 0);
  return {
    criteria: results,
    totalScore,
    maturityLevel: maturityLevel(totalScore),
    summary: redactPersonalData(String(response?.summary ?? '').trim()),
    rejectedEvidence,
  };
}

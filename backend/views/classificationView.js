import { criteria } from '../config/criteria.js';

const isoDate = (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null);

// The Android app's bundled asset schemas (version 1): municipality_scores.json,
// municipality_criteria.json and municipality_sources.json. Only classified
// municipalities are included; every exported point is backed by a source.
export function appExport(records) {
  const classified = records.filter(({ status }) => status === 'classified' || status === 'no_sources')
    .sort((a, b) => a.municipalityName.localeCompare(b.municipalityName, 'sv'));
  return {
    scores: { version: 1, scores: classified.map(({ municipalityCode, municipalityName, totalScore }) => ({ municipalityCode, municipalityName, totalScore })) },
    criteria: {
      version: 1,
      records: classified.map(({ municipalityCode, criteria: results }) => ({
        municipalityCode,
        points: Object.fromEntries(criteria.map(({ id }) => [id, results.find((entry) => entry.id === id)?.points ?? 0])),
      })),
    },
    sources: {
      version: 1,
      sources: classified.flatMap(({ municipalityCode, criteria: results, sources }) => sources.map((source) => {
        const citing = results.filter(({ evidence }) => evidence.some(({ sourceId }) => sourceId === source.id));
        return {
          id: source.id,
          municipalityCode,
          title: source.title,
          type: source.type === 'pdf' ? 'PDF-dokument' : 'Webbsida',
          publicationDate: isoDate(source.publishedAt),
          url: source.url,
          criterionIds: citing.map(({ id }) => id),
          evidence: citing.map(({ title, rationale }) => `${title}: ${rationale}`).join('\n') || null,
          snippet: citing.flatMap(({ evidence }) => evidence).find(({ sourceId }) => sourceId === source.id)?.quote ?? null,
        };
      })),
    },
  };
}

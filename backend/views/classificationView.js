import { criteria } from '../config/criteria.js';

const isoDate = (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null);

// The Android app's format (GET /api/app/municipalities): one entry per
// classified municipality with its total, its points per criterion, each
// criterion's rationale and verified quotes, and the sources cited for them.
// Every point is backed by a cited source.
export function appMunicipalities(records) {
  const classified = records.filter(({ status }) => status === 'classified' || status === 'no_sources')
    .sort((a, b) => a.municipalityName.localeCompare(b.municipalityName, 'sv'));
  return {
    version: 1,
    municipalities: classified.map(({ municipalityCode, municipalityName, totalScore, classifiedAt, criteria: results, sources }) => ({
      municipalityCode,
      municipalityName,
      totalScore,
      classifiedAt,
      points: Object.fromEntries(criteria.map(({ id }) => [id, results.find((entry) => entry.id === id)?.points ?? 0])),
      criteria: Object.fromEntries(criteria.map(({ id }) => {
        const result = results.find((entry) => entry.id === id);
        return [id, {
          rationale: result?.rationale || null,
          quotes: (result?.evidence ?? []).map(({ sourceId, quote }) => ({ sourceId: `${municipalityCode}-${sourceId}`, quote })),
        }];
      })),
      sources: sources.map((source) => {
        const citing = results.filter(({ evidence }) => evidence.some(({ sourceId }) => sourceId === source.id));
        return {
          // Source IDs are unique per municipality; the app needs them unique overall.
          id: `${municipalityCode}-${source.id}`,
          title: source.title,
          type: source.type === 'pdf' ? 'PDF-dokument' : 'Webbsida',
          publicationDate: isoDate(source.publishedAt),
          url: source.url,
          criterionIds: citing.map(({ id }) => id),
          evidence: citing.map(({ title, rationale }) => `${title}: ${rationale}`).join('\n') || null,
          snippet: citing.flatMap(({ evidence }) => evidence).find(({ sourceId }) => sourceId === source.id)?.quote ?? null,
        };
      }),
    })),
  };
}

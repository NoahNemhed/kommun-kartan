import { criteria, maximumScore } from '../config/criteria.js';
import { namePlaceholder } from './privacy.js';

// Bump when the prompt or rubric changes, so stored scores show which version made them.
export const promptVersion = '3';

export const responseSchema = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'Två till fyra meningar om kommunens AI-arbete, på svenska.' },
    criteria: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', enum: criteria.map(({ id }) => id) },
          points: { type: 'integer', minimum: 0 },
          rationale: { type: 'string', description: 'Motivering på svenska, en till tre meningar.' },
          evidence: {
            type: 'array',
            description: 'Upp till tre citat, helst från olika källor.',
            items: {
              type: 'object',
              properties: {
                source: { type: 'string', description: 'Källans nummer, till exempel S3.' },
                quote: { type: 'string', description: 'Ordagrant citat ur källan, högst 300 tecken.' },
              },
              required: ['source', 'quote'],
            },
          },
        },
        required: ['id', 'points', 'rationale', 'evidence'],
      },
    },
  },
  required: ['summary', 'criteria'],
};

const criteriaText = criteria.map(({ id, title, description, maximumPoints, rubric }) => [
  `${id}. ${title} (0–${maximumPoints} poäng): ${description}`,
  ...rubric.map(([points, text]) => `   - ${points} p: ${text}`),
].join('\n')).join('\n\n');

export function buildPrompt({ municipality, sources }) {
  const sourceText = sources.map(({ ref, type, title, url, publishedAt, excerpt }) => [
    `[${ref}] ${type === 'pdf' ? 'PDF' : 'Webbsida'}: ${title ?? 'utan titel'}`,
    `URL: ${url}`,
    ...(publishedAt ? [`Publicerad: ${publishedAt}`] : []),
    excerpt,
  ].join('\n')).join('\n\n---\n\n');

  return `Du bedömer hur ${municipality.name} kommun (kommunkod ${municipality.municipalityCode}) arbetar med artificiell intelligens (AI).
Underlaget nedan är webbsidor och dokument som har samlats in från kommunens egna webbplatser. Bedöm kommunen enligt fem kriterier som tillsammans ger högst ${maximumScore} poäng.

KRITERIER OCH POÄNGSKALA
${criteriaText}

REGLER
1. Använd bara de numrerade källorna nedan. Gissa inte och använd inte egen kunskap om kommunen.
2. Varje poäng måste styrkas med ordagranna citat ur källorna. Ge upp till tre citat per kriterium, helst från olika källor, så att hela underlaget syns. Utan citat blir poängen 0.
3. Citat ska kopieras exakt ur källtexten, högst 300 tecken. Hitta inte på, sammanfatta eller översätt citat.
4. Välj poäng enligt skalan. Mellanliggande poäng är tillåtna när underlaget ligger mellan två nivåer.
5. Bedöm kommunen som organisation. Namnge, citera eller bedöm aldrig enskilda personer. Om ett citat innehåller ett personnamn, ersätt namnet med ${namePlaceholder}.
6. Räkna bara AI som kommunen själv använder, beslutar om eller erbjuder. Allmänna nyheter, evenemang om AI, kurser för invånare eller andra organisationers projekt ger högst den lägsta nivån.
7. Jobbannonser visar en planerad roll, inte att arbetet redan pågår.
8. AI-genererade bilder eller texter i kommunikation och annonser, kurser, föreläsningar och program om AI (även för företag eller ledare i kommunen) är inte piloter, AI-lösningar eller strategi.
9. Ge full poäng bara när underlaget tydligt uppfyller hela den högsta nivån. Är du osäker, välj den lägre nivån.
10. Svara med alla fem kriterier, även de som får 0 poäng (då med en tom evidenslista och en kort motivering).
11. Skriv motiveringar och sammanfattning på svenska.

KÄLLOR
${sourceText}`;
}

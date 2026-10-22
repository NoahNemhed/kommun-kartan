import { criteria, evidenceAudiences, evidenceScopes, evidenceStatuses, maximumScore } from '../config/criteria.js';
import { namePlaceholder } from './privacy.js';

// Bump when the prompt or rubric changes, so stored scores show which version made them.
export const promptVersion = '4';

// Evidence comes before points, so the model collects and classifies its
// quotes before it chooses a level.
export const responseSchema = {
  type: 'object',
  properties: {
    criteria: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', enum: criteria.map(({ id }) => id) },
          evidence: {
            type: 'array',
            description: 'Upp till tre citat, helst från olika källor.',
            items: {
              type: 'object',
              properties: {
                source: { type: 'string', description: 'Källans nummer, till exempel S3.' },
                quote: { type: 'string', description: 'Ordagrant citat ur källan, högst 300 tecken.' },
                solution: { type: 'string', description: 'Kort namn på det citatet gäller, till exempel "Riktlinjer för generativ AI i skolan" eller "AI-chatt på webbplatsen".' },
                status: { type: 'string', enum: evidenceStatuses },
                audience: { type: 'string', enum: evidenceAudiences },
                scope: { type: 'string', enum: evidenceScopes },
              },
              required: ['source', 'quote', 'solution', 'status', 'audience', 'scope'],
            },
          },
          rationale: { type: 'string', description: 'Motivering på svenska, en till tre meningar, som anger vilken nivå i skalan som är uppfylld.' },
          points: { type: 'integer', minimum: 0 },
        },
        required: ['id', 'evidence', 'rationale', 'points'],
      },
    },
    summary: { type: 'string', description: 'Två till fyra meningar om kommunens AI-arbete, på svenska.' },
  },
  required: ['criteria', 'summary'],
};

const criteriaText = criteria.map(({ id, title, description, maximumPoints, rubric, notCounted }) => [
  `${id}. ${title} (0–${maximumPoints} poäng): ${description}`,
  `   Nivåer: ${rubric.map(({ points }) => points).join(', ')} poäng.`,
  ...rubric.map(({ points, text }) => `   - ${points} p: ${text}`),
  `   Räknas inte: ${notCounted}`,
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

ARBETSGÅNG FÖR VARJE KRITERIUM
1. Leta upp de citat som visar vad kommunen själv har gjort, beslutat eller erbjuder inom kriteriet.
2. Klassa varje citat:
   - solution: kort namn på policyn, projektet, tjänsten eller datamängden. Samma sak i flera källor ska ha samma namn.
   - status: "infört" = antaget, i drift eller publicerat; "pilot" = testas eller pågår i begränsad skala; "planerat" = ska tas fram, planeras eller ska ske "på sikt"; "omnämnt" = bara nämnt, till exempel i en nyhet, kurs, inbjudan eller bildtext.
   - audience: vem som använder det. "invånare" = allmänheten använder tjänsten direkt; "elever" = elever i skolan; "personal" = kommunens anställda, till exempel lärare; "företag" = näringslivet; "okänd" om det inte framgår.
   - scope: "hela kommunen" bara om det gäller alla förvaltningar eller är beslutat av fullmäktige, kommunstyrelse eller kommunledning; annars "en verksamhet".
3. Välj den högsta nivån i skalan som citaten tydligt uppfyller, och ange exakt det poängtalet. Andra poängtal är inte tillåtna.
Poängen kontrolleras mot din klassning och sänks om citaten inte räcker: till exempel kräver 04 citat där audience är "invånare", högsta nivån i 03 kräver två olika solution med status "infört" eller "pilot", och en solution som du citerar under 03 räknas inte under 02.

REGLER
1. Använd bara de numrerade källorna nedan. Gissa inte och använd inte egen kunskap om kommunen.
2. Varje poäng måste styrkas med ordagranna citat ur källorna. Ge upp till tre citat per kriterium, helst från olika källor. Utan citat blir poängen 0.
3. Citat ska kopieras exakt ur källtexten, högst 300 tecken. Hitta inte på, sammanfatta eller översätt citat. Ett citat ska beskriva själva saken, inte bara vara en länktext eller rubrik.
4. Samma citat får användas för flera kriterier bara om det verkligen uppfyller vart och ett av dem. Ett verktyg för lärare är till exempel en pilot i verksamheten (03), inte en tjänst för invånare (04).
5. Bedöm kommunen som organisation. Namnge, citera eller bedöm aldrig enskilda personer. Om ett citat innehåller ett personnamn, ersätt namnet med ${namePlaceholder}.
6. Räkna bara AI som kommunen själv använder, beslutar om eller erbjuder. Allmänna nyheter, evenemang om AI, kurser för invånare, företag eller ledare, AI-genererade bilder och andra organisationers projekt får status "omnämnt" och ger högst den lägsta nivån.
7. Jobbannonser visar en planerad roll, inte att arbetet redan pågår.
8. Är du osäker mellan två nivåer, välj den lägre.
9. Svara med alla fem kriterier, även de som får 0 poäng (då med en tom evidenslista och en kort motivering).
10. Skriv motiveringar och sammanfattning på svenska. Sammanfattningen ska stämma med poängen.

KÄLLOR
${sourceText}`;
}

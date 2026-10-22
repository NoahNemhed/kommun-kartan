// The five criteria of the AI readiness index. IDs, titles, descriptions and
// maximum points match the Android app (domain/model/AiCriterion.kt); the
// maximum points add up to 100.
//
// `keywords` are synonyms used to rank which crawled sources are sent to the
// model for each criterion. `rubric` is the scoring guide in the prompt: each
// level's `requires` is checked against the verified quotes, so the model
// cannot give a level its own classification of the quotes does not support.
// `notCounted` lists what the prompt says does not count for the criterion.
// `excludesSolutionsOf` drops quotes about a solution already cited for that
// other criterion, so one project is not scored as both a pilot and a strategy.

// What the model says about each quote (see the prompt for the definitions).
export const evidenceStatuses = ['infört', 'pilot', 'planerat', 'omnämnt'];
export const evidenceAudiences = ['invånare', 'elever', 'personal', 'företag', 'okänd'];
export const evidenceScopes = ['hela kommunen', 'en verksamhet'];

const active = ({ status }) => status === 'infört' || status === 'pilot';
const any = () => true;
const some = (test) => (evidence) => evidence.some(test);
// Distinct named solutions (pilots, services, datasets) among the quotes that pass the test.
const distinct = (count, test) => (evidence) => new Set(evidence.filter(test).map(({ solution }) => solution.toLowerCase())).size >= count;
const level = (points, text, requires) => ({ points, text, requires });

export const criteria = [
  {
    id: '01',
    title: 'Kommunal AI-policy',
    description: 'Antagen policy eller riktlinje för hur AI får användas i verksamheten.',
    maximumPoints: 15,
    keywords: ['AI-policy', 'policy för AI', 'riktlinjer för AI', 'AI-riktlinjer', 'riktlinje för AI', 'riktlinjer för generativ AI',
      'användning av AI', 'användning av generativ AI', 'artificiell intelligens', 'ChatGPT', 'Copilot', 'AI-verktyg'],
    rubric: [
      level(15, 'En AI-policy eller riktlinje som gäller hela kommunens verksamhet är antagen eller fastställd av fullmäktige, kommunstyrelse eller kommunledning.',
        some(({ status, scope }) => status === 'infört' && scope === 'hela kommunen')),
      level(8, 'Riktlinjer som bara gäller en förvaltning eller verksamhet (till exempel skolan), eller kommunövergripande riktlinjer som är förslag eller saknar tydligt beslut.',
        some(active)),
      level(3, 'Kommunen anger att en policy eller riktlinje ska tas fram.', any),
      level(0, 'Inget underlag.', any),
    ],
    notCounted: 'Skolverkets, andra myndigheters eller leverantörers riktlinjer; allmänna råd om AI till invånare; länkar till en riktlinje utan dess innehåll.',
  },
  {
    id: '02',
    title: 'Formell AI-styrning & strategi',
    description: 'Utsedd ansvarig, styrgrupp eller strategi med mål och uppföljning.',
    maximumPoints: 20,
    keywords: ['AI-strategi', 'strategi för AI', 'handlingsplan för AI', 'digitaliseringsstrategi', 'AI-samordnare', 'AI-ansvarig',
      'AI-råd', 'styrgrupp', 'AI-förordningen', 'AI-utveckling', 'uppföljning', 'mål för AI'],
    rubric: [
      level(20, 'En AI-strategi eller handlingsplan med mål och uppföljning finns och ansvar är utpekat (roll, styrgrupp eller råd).',
        some(({ status, scope }) => status === 'infört' && scope === 'hela kommunen')),
      level(12, 'Antingen utpekat ansvar för AI eller en strategi/handlingsplan, men inte båda, eller utan mål och uppföljning.', some(active)),
      level(5, 'AI nämns i en bredare digitaliseringsstrategi eller budget utan egna mål eller ansvar.', any),
      level(0, 'Inget underlag.', any),
    ],
    notCounted: 'Enskilda AI-projekt eller dataprojekt (de hör till 03); kurser eller utbildningar om AI-strategi; AI-förordningen som allmän information.',
    excludesSolutionsOf: '03',
  },
  {
    id: '03',
    title: 'Konkreta verksamhetsnära piloter',
    description: 'Pågående eller genomförda piloter där AI används i kommunens egen verksamhet.',
    maximumPoints: 25,
    keywords: ['pilot', 'pilotprojekt', 'AI-projekt', 'testar AI', 'införande', 'Copilot', 'automatisering', 'maskininlärning',
      'språkmodell', 'AI-verktyg', 'AI-lösning', 'AI-sensor', 'AI-stöd'],
    rubric: [
      level(25, 'Minst två skilda piloter eller införda AI-lösningar i kommunens kärnverksamhet (till exempel skola, omsorg, handläggning eller administration), med beskrivet syfte eller resultat.',
        distinct(2, active)),
      level(15, 'En konkret pilot eller införd AI-lösning i kommunens egen verksamhet.', distinct(1, active)),
      level(6, 'Planerade piloter, förstudier eller deltagande i andras projekt.', any),
      level(0, 'Inget underlag.', any),
    ],
    notCounted: 'Det som ska ske "på sikt" eller planeras (högst 6 p); AI-genererade bilder och texter i kommunikation; kurser och föreläsningar om AI; samma lösning beskriven i flera källor räknas som en.',
  },
  {
    id: '04',
    title: 'Medborgarnära tjänster',
    description: 'AI-stöd i tjänster som invånare använder direkt, till exempel chatt eller e-tjänster.',
    maximumPoints: 20,
    keywords: ['chattbot', 'chatbot', 'chattbottar', 'AI-assistent', 'digital assistent', 'vägledningsassistent', 'e-tjänst',
      'invånartjänst', 'kontaktcenter', 'översättning', 'tillgänglighet'],
    rubric: [
      level(20, 'AI-stöd i drift i tjänster som invånare använder direkt, till exempel chatt, e-tjänst eller vägledning.',
        some(({ status, audience }) => status === 'infört' && audience === 'invånare')),
      level(10, 'En invånarnära AI-tjänst testas eller lanseras i begränsad skala.', some((item) => active(item) && item.audience === 'invånare')),
      level(4, 'Planer på invånarnära AI-tjänster.', some(({ audience }) => audience === 'invånare')),
      level(0, 'Inget underlag.', any),
    ],
    notCounted: 'Verktyg för personal eller lärare, AI i undervisningen och elevers egna AI-verktyg (de hör till 03); e-tjänster utan AI; råd till invånare om att använda AI.',
  },
  {
    id: '05',
    title: 'Öppna data & API:er',
    description: 'Publicerade datamängder och API:er enligt öppna standarder.',
    maximumPoints: 20,
    keywords: ['öppna data', 'öppen data', 'öppna datamängder', 'dataportal', 'open data', 'API', 'datamängd', 'datakatalog',
      'DCAT', 'vidareutnyttjande', 'PSI'],
    rubric: [
      level(20, 'Kommunen publicerar flera datamängder eller API:er i öppna format, till exempel på dataportal.se eller en egen portal.',
        distinct(2, ({ status }) => status === 'infört')),
      level(10, 'Enstaka publicerade datamängder eller ett beslut om att publicera öppna data.', some(active)),
      level(4, 'Öppna data nämns som ambition utan publicerade datamängder.', any),
      level(0, 'Inget underlag.', any),
    ],
    notCounted: 'Interna datamiljöer och dataplattformar som inte är öppna för allmänheten; API-adresser i länkar; leverantörers API:er.',
  },
];

export const maximumScore = criteria.reduce((sum, { maximumPoints }) => sum + maximumPoints, 0);

// Maturity bands, as in the app (domain/model/AiReadinessIndex.kt).
export const maturityLevels = [
  { id: 'LOW', label: 'Låg', minimumScore: 0, maximumScore: 24 },
  { id: 'INITIAL', label: 'Initial', minimumScore: 25, maximumScore: 49 },
  { id: 'PILOT', label: 'Pilot', minimumScore: 50, maximumScore: 74 },
  { id: 'ESTABLISHED', label: 'Etablerad', minimumScore: 75, maximumScore: 100 },
];

export const maturityLevel = (score) => maturityLevels.find(({ minimumScore, maximumScore: max }) => score >= minimumScore && score <= max);

// Limits on what one classification request sends to the model.
export const classificationLimits = {
  maxSources: 40,
  maxCharactersPerPage: 4_000,
  maxCharactersPerPdf: 15_000,
  maxTotalCharacters: 200_000,
  maxQuoteCharacters: 300,
  maxQuotesPerCriterion: 3,
};

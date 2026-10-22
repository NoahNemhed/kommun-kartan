// The five criteria of the AI readiness index. IDs, titles, descriptions and
// maximum points match the Android app (domain/model/AiCriterion.kt); the
// maximum points add up to 100.
//
// `keywords` are synonyms used to rank which crawled sources are sent to the
// model for each criterion. `rubric` is the scoring guide in the prompt.
export const criteria = [
  {
    id: '01',
    title: 'Kommunal AI-policy',
    description: 'Antagen policy eller riktlinje för hur AI får användas i verksamheten.',
    maximumPoints: 15,
    keywords: ['AI-policy', 'policy för AI', 'riktlinjer för AI', 'AI-riktlinjer', 'riktlinje för AI', 'riktlinjer för generativ AI',
      'användning av AI', 'användning av generativ AI', 'artificiell intelligens', 'ChatGPT', 'Copilot', 'AI-verktyg'],
    rubric: [
      [15, 'En AI-policy eller riktlinje som gäller hela kommunens verksamhet är antagen eller fastställd av fullmäktige, kommunstyrelse eller kommunledning.'],
      [8, 'Riktlinjer som bara gäller en förvaltning eller verksamhet (till exempel skolan), eller kommunövergripande riktlinjer som är förslag eller saknar tydligt beslut.'],
      [3, 'Kommunen anger att en policy eller riktlinje ska tas fram.'],
      [0, 'Inget underlag.'],
    ],
  },
  {
    id: '02',
    title: 'Formell AI-styrning & strategi',
    description: 'Utsedd ansvarig, styrgrupp eller strategi med mål och uppföljning.',
    maximumPoints: 20,
    keywords: ['AI-strategi', 'strategi för AI', 'handlingsplan för AI', 'digitaliseringsstrategi', 'AI-samordnare', 'AI-ansvarig',
      'AI-råd', 'styrgrupp', 'AI-förordningen', 'AI-utveckling', 'uppföljning', 'mål för AI'],
    rubric: [
      [20, 'En AI-strategi eller handlingsplan med mål och uppföljning finns och ansvar är utpekat (roll, styrgrupp eller råd).'],
      [12, 'Antingen utpekat ansvar för AI eller en strategi/handlingsplan, men inte båda, eller utan mål och uppföljning.'],
      [5, 'AI nämns i en bredare digitaliseringsstrategi eller budget utan egna mål eller ansvar.'],
      [0, 'Inget underlag.'],
    ],
  },
  {
    id: '03',
    title: 'Konkreta verksamhetsnära piloter',
    description: 'Pågående eller genomförda piloter där AI används i kommunens egen verksamhet.',
    maximumPoints: 25,
    keywords: ['pilot', 'pilotprojekt', 'AI-projekt', 'testar AI', 'införande', 'Copilot', 'automatisering', 'maskininlärning',
      'språkmodell', 'AI-verktyg', 'AI-lösning', 'AI-sensor', 'AI-stöd'],
    rubric: [
      [25, 'Minst två skilda piloter eller införda AI-lösningar i kommunens kärnverksamhet (till exempel skola, omsorg, handläggning eller administration), med beskrivet syfte eller resultat.'],
      [15, 'En konkret pilot eller införd AI-lösning i kommunens egen verksamhet.'],
      [6, 'Planerade piloter, förstudier eller deltagande i andras projekt.'],
      [0, 'Inget underlag.'],
    ],
  },
  {
    id: '04',
    title: 'Medborgarnära tjänster',
    description: 'AI-stöd i tjänster som invånare använder direkt, till exempel chatt eller e-tjänster.',
    maximumPoints: 20,
    keywords: ['chattbot', 'chatbot', 'chattbottar', 'AI-assistent', 'digital assistent', 'vägledningsassistent', 'e-tjänst',
      'invånartjänst', 'kontaktcenter', 'översättning', 'tillgänglighet'],
    rubric: [
      [20, 'AI-stöd i drift i tjänster som invånare använder direkt, till exempel chatt, e-tjänst eller vägledning.'],
      [10, 'En invånarnära AI-tjänst testas eller lanseras i begränsad skala.'],
      [4, 'Planer på invånarnära AI-tjänster.'],
      [0, 'Inget underlag.'],
    ],
  },
  {
    id: '05',
    title: 'Öppna data & API:er',
    description: 'Publicerade datamängder och API:er enligt öppna standarder.',
    maximumPoints: 20,
    keywords: ['öppna data', 'öppen data', 'öppna datamängder', 'dataportal', 'open data', 'API', 'datamängd', 'datakatalog',
      'DCAT', 'vidareutnyttjande', 'PSI'],
    rubric: [
      [20, 'Kommunen publicerar flera datamängder eller API:er i öppna format, till exempel på dataportal.se eller en egen portal.'],
      [10, 'Enstaka publicerade datamängder eller ett beslut om att publicera öppna data.'],
      [4, 'Öppna data nämns som ambition utan publicerade datamängder.'],
      [0, 'Inget underlag.'],
    ],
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

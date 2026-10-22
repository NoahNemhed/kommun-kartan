export const defaults = { maxPagesPerMunicipality: null, maxPagesPerSite: 2000, maxDepth: 10,
  maxDocumentsPerMunicipality: 1000, maxConcurrentSites: 4, maxConcurrentSources: 2, requestsPerSecond: 2, maxPdfsPerAiPage: 5, since: '2025-01-01', ocr: true, render: true, incremental: true };

// Incremental crawls ignore sitemap dates once this many days have passed.
export const fullCrawlIntervalDays = 30;

// Sections that never hold public AI material: sign-in, intranet, personal
// pages, menus, searches and print views. AI-looking URLs are never skipped.
export const skipUrlPatterns = [
  /\/(?:loggain|logga-in|login|signin|sign-in|logout|loggaut)(?:[/?.]|$)/i,
  /redirectauth|\/saml\/|\/oauth2?\//i,
  /\/intranat(?:[/.]|$)/i,
  /\/minasidor(?:[/?.]|$)/i,
  /\/matsed(?:el|lar)(?:[/?.]|$)/i,
  /[?&](?:q|query|search|sok|searchquery)=/i,
  /[?&]print=/i,
  // Library catalogues (Axiell Arena on Liferay): endless record, search and
  // language links, and Liferay portal actions.
  /arenaportlet|wicket|\/c\/portal\/|[?&]p_p_id=/i,
];

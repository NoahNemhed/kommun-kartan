// Only configured municipal hosts are crawled. Add more municipalities here.
// AI landing pages run before homepages so small crawl budgets are useful.
export const municipalities = [
  {
    id: 'stockholm',
    municipalityCode: '0180',
    name: 'Stockholm',
    allowedHosts: ['start.stockholm'],
    startUrls: [
      'https://start.stockholm/om-stockholms-stad/stockholmarnas-fokus/innovation-och-utveckling/initiativ-och-satsningar/',
      'https://start.stockholm/',
    ],
  },
  {
    id: 'goteborg',
    municipalityCode: '1480',
    name: 'Göteborg',
    allowedHosts: ['goteborg.se', 'www.goteborg.se'],
    startUrls: [
      'https://goteborg.se/wps/portal?uri=gbglnk%3A2025109112138477',
      'https://goteborg.se/',
    ],
  },
  {
    id: 'malmo',
    municipalityCode: '1280',
    name: 'Malmö',
    allowedHosts: ['malmo.se', 'www.malmo.se'],
    startUrls: [
      'https://malmo.se/Sa-arbetar-vi-med.../IT-och-digitalisering/AI---artificiell-intelligens.html',
      'https://malmo.se/',
    ],
  },
];

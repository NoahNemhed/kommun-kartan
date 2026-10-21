// URLs reviewed against Skånes Kommuner's official membership directory.
export const registrySource = {
  url: 'https://skaneskommuner.se/skanes-kommuner/vara-medlemmar/',
  reviewedAt: '2026-10-21',
};

const registry = [
  ['1260', 'Bjuv', 'bjuv.se'],
  ['1272', 'Bromölla', 'bromolla.se'],
  ['1231', 'Burlöv', 'burlov.se'],
  ['1278', 'Båstad', 'bastad.se'],
  ['1285', 'Eslöv', 'eslov.se'],
  ['1283', 'Helsingborg', 'helsingborg.se'],
  ['1293', 'Hässleholm', 'hassleholm.se'],
  ['1284', 'Höganäs', 'hoganas.se'],
  ['1266', 'Hörby', 'horby.se'],
  ['1267', 'Höör', 'hoor.se'],
  ['1276', 'Klippan', 'klippan.se'],
  ['1290', 'Kristianstad', 'kristianstad.se'],
  ['1261', 'Kävlinge', 'kavlinge.se'],
  ['1282', 'Landskrona', 'landskrona.se'],
  ['1262', 'Lomma', 'lomma.se'],
  ['1281', 'Lund', 'lund.se'],
  ['1280', 'Malmö', 'malmo.se'],
  ['1273', 'Osby', 'osby.se'],
  ['1275', 'Perstorp', 'perstorp.se'],
  ['1291', 'Simrishamn', 'simrishamn.se'],
  ['1265', 'Sjöbo', 'sjobo.se'],
  ['1264', 'Skurup', 'skurup.se'],
  ['1230', 'Staffanstorp', 'staffanstorp.se'],
  ['1214', 'Svalöv', 'svalov.se'],
  ['1263', 'Svedala', 'svedala.se'],
  ['1270', 'Tomelilla', 'tomelilla.se'],
  ['1287', 'Trelleborg', 'trelleborg.se'],
  ['1233', 'Vellinge', 'vellinge.se'],
  ['1286', 'Ystad', 'ystad.se'],
  ['1277', 'Åstorp', 'astorp.se'],
  ['1292', 'Ängelholm', 'engelholm.se'],
  ['1257', 'Örkelljunga', 'orkelljunga.se'],
  ['1256', 'Östra Göinge', 'ostragoinge.se'],
];

export const municipalities = registry.map(([municipalityCode, name, domain]) => ({
  id: name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, '-'),
  municipalityCode,
  name,
  websiteUrl: `https://www.${domain}/`,
  allowedHosts: [domain, `www.${domain}`],
  startUrls: name === 'Malmö' ? [
    'https://malmo.se/Sa-arbetar-vi-med.../IT-och-digitalisering/AI---artificiell-intelligens.html',
    `https://www.${domain}/`,
  ] : [`https://www.${domain}/`],
}));

// Municipality crawl entrypoints configured for this project.
import { isMunicipalHost } from './scope.js';

export const registrySource = {
  url: 'https://skaneskommuner.se/skanes-kommuner/vara-medlemmar/',
  reviewedAt: '2026-10-21',
};

const registry = [
  ['1260', 'Bjuv', 'https://www.bjuv.se/'],
  ['1272', 'Bromölla', 'https://www.bromolla.se/'],
  ['1231', 'Burlöv', 'https://burlov.se/'],
  ['1278', 'Båstad', 'https://www.bastad.se/'],
  ['1285', 'Eslöv', 'https://www.eslov.se/'],
  ['1283', 'Helsingborg', 'https://helsingborg.se/'],
  ['1293', 'Hässleholm', 'https://www.hassleholm.se/'],
  ['1284', 'Höganäs', 'https://www.hoganas.se/'],
  ['1266', 'Hörby', 'https://www.horby.se/'],
  ['1267', 'Höör', 'https://www.hoor.se/'],
  ['1276', 'Klippan', 'https://www.klippan.se/'],
  ['1290', 'Kristianstad', 'https://www.kristianstad.se/'],
  ['1261', 'Kävlinge', 'https://www.kavlinge.se/'],
  ['1282', 'Landskrona', 'https://www.landskrona.se/'],
  ['1262', 'Lomma', 'https://lomma.se/'],
  ['1281', 'Lund', 'https://lund.se/'],
  ['1280', 'Malmö', 'https://malmo.se/'],
  ['1273', 'Osby', 'https://www.osby.se/'],
  ['1275', 'Perstorp', 'https://www.perstorp.se/'],
  ['1291', 'Simrishamn', 'https://www.simrishamn.se/'],
  ['1265', 'Sjöbo', 'https://www.sjobo.se/'],
  ['1264', 'Skurup', 'https://www.skurup.se/'],
  ['1230', 'Staffanstorp', 'https://www.staffanstorp.se/'],
  ['1214', 'Svalöv', 'https://www.svalov.se/'],
  ['1263', 'Svedala', 'https://www.svedala.se/'],
  ['1270', 'Tomelilla', 'https://tomelilla.se/'],
  ['1287', 'Trelleborg', 'https://www.trelleborg.se/'],
  ['1233', 'Vellinge', 'https://vellinge.se/'],
  ['1286', 'Ystad', 'https://ystad.se/'],
  ['1277', 'Åstorp', 'https://astorp.se/'],
  ['1292', 'Ängelholm', 'https://www.engelholm.se/'],
  ['1257', 'Örkelljunga', 'https://www.orkelljunga.se/'],
  ['1256', 'Östra Göinge', 'https://www.ostragoinge.se/'],
];

export const municipalities = registry.map(([municipalityCode, name, websiteUrl]) => {
  const domain = new URL(websiteUrl).hostname.replace(/^www\./, '');
  return {
    id: name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, '-'),
    municipalityCode,
    name,
    websiteUrl,
    allowedHosts: [domain, `www.${domain}`],
    startUrls: name === 'Malmö' ? [
      'https://malmo.se/Sa-arbetar-vi-med.../IT-och-digitalisering/AI---artificiell-intelligens.html',
      websiteUrl,
    ] : [websiteUrl],
  };
});

// Independent expected set: a missing/duplicate registry row must fail startup,
// rather than quietly reducing the denominator in an all-Skåne coverage report.
export const skaneMunicipalityCodes = [
  '1214', '1230', '1231', '1233', '1256', '1257', '1260', '1261', '1262', '1263', '1264',
  '1265', '1266', '1267', '1270', '1272', '1273', '1275', '1276', '1277', '1278', '1280',
  '1281', '1282', '1283', '1284', '1285', '1286', '1287', '1290', '1291', '1292', '1293',
];

export function validateSkaneRegistry(entries = municipalities) {
  const codes = entries.map(({ municipalityCode }) => municipalityCode).sort();
  if (JSON.stringify(codes) !== JSON.stringify(skaneMunicipalityCodes)
    || new Set(entries.map(({ id }) => id)).size !== 33) {
    throw new Error('Municipality registry must contain all 33 unique Skåne municipality codes and IDs.');
  }
  for (const entry of entries) {
    if (!entry.startUrls.length || entry.startUrls.some((url) => !isMunicipalHost(new URL(url).hostname, entry.allowedHosts))) {
      throw new Error(`Invalid municipal seed scope: ${entry.id}`);
    }
  }
}

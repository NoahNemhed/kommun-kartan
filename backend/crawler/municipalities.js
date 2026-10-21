// URLs reviewed against Skånes Kommuner's official membership directory.
import { isMunicipalHost } from './scope.js';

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

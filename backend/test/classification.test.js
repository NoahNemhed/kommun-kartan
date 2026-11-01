import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createApp } from '../app.js';
import { buildPrompt, responseSchema } from '../classifier/prompt.js';
import { redactPersonalData } from '../classifier/privacy.js';
import { collectRecords, excerpt, removeBoilerplate, selectSources } from '../classifier/sources.js';
import { allowedPoints, quoteInSource, validateClassification } from '../classifier/validate.js';
import { classificationLimits, criteria, maximumScore } from '../config/criteria.js';
import { summarizePdf } from '../crawler/pdf.js';
import { cleanText } from '../crawler/text.js';
import { createClassificationService } from '../services/classificationService.js';

const municipalities = [
  { id: 'malmo', municipalityCode: '1280', name: 'Malmö' },
  { id: 'lund', municipalityCode: '1281', name: 'Lund' },
];
const policyText = 'Kommunstyrelsen antog den 12 mars 2025 riktlinjer för användning av generativ AI i kommunens verksamheter. Kontakt: anna.svensson@malmo.se, 040-34 10 00.';
const pilotText = 'Socialförvaltningen har genomfört ett pilotprojekt där AI-stöd används för att sammanfatta ärenden. Piloten utvärderades under hösten.';
const adopted = { solution: 'Riktlinjer för generativ AI', status: 'infört', audience: 'personal', scope: 'hela kommunen' };
const pilot = { solution: 'AI-stöd för ärendesammanfattning', status: 'pilot', audience: 'personal', scope: 'en verksamhet' };
const record = (id, url, text, extra = {}) => ({ id, url, text, title: id, type: 'html', municipalityId: 'malmo', municipalityCode: '1280',
  matchedKeywords: ['AI'], score: 1, crawledAt: '2026-10-21T12:00:00Z', ...extra });

test('extracted text is cleaned and normalized, including PDF page text', () => {
  assert.equal(cleanText('Kommu-\nnen  använder­ AI-\nstöd.\r\n\n\n\nNästa\tstycke '), 'Kommunen använder AI-\nstöd.\n\nNästa stycke');
  const pdf = summarizePdf({ pages: [{ pageNumber: 1, text: 'Riktlinjer för gene-\nrativ   AI', method: 'text' }], pageCount: 1 }, ['generativ AI']);
  assert.equal(pdf.pages[0].text, 'Riktlinjer för generativ AI');
  assert.deepEqual(pdf.matchedKeywords, ['generativ AI'], 'words split across PDF lines match after cleaning');
});

test('contact details and identity numbers are removed before classification', () => {
  const text = redactPersonalData('Mejla anna.svensson@malmo.se eller ring 040-34 10 00 / +46 40 341000. Personnummer 19850101-1234. År 2025-03-12.');
  assert.equal(text, 'Mejla [e-post] eller ring [telefon] / [telefon]. Personnummer [personnummer]. År 2025-03-12.');
});

test('records are combined across crawls with the newest copy first and duplicates removed', () => {
  const crawls = [
    { id: 'new', results: [record('a', 'https://malmo.se/ai', `${policyText} Uppdaterad.`)] },
    { id: 'old', results: [record('a', 'https://malmo.se/ai', policyText), record('b', 'https://malmo.se/ai?open=true', pilotText),
      record('c', 'https://malmo.se/pilot', pilotText), record('d', 'https://lund.se/x', pilotText, { municipalityId: 'lund' }),
      record('e', 'https://malmo.se/kort', 'AI')] },
  ];
  const byMunicipality = collectRecords(crawls);
  const malmo = byMunicipality.get('malmo');
  assert.deepEqual(malmo.map(({ id, crawlId }) => [id, crawlId]), [['a', 'new'], ['b', 'old']], 'same text under another URL and too short texts are dropped');
  assert.equal(byMunicipality.get('lund').length, 1);
});

test('sources are numbered, ranked per criterion and cut to passages within the budget', () => {
  const filler = 'Information om parkering och avfall. '.repeat(400);
  const long = `${filler}Kommunen publicerar öppna data på dataportal.se. ${filler}`;
  assert.ok(excerpt(long, 3000).includes('öppna data på dataportal.se'));
  assert.ok(excerpt(long, 3000).length <= 3000);
  const sources = selectSources([record('x', 'https://malmo.se/x', filler), record('a', 'https://malmo.se/a', policyText), record('p', 'https://malmo.se/p', long, { type: 'pdf' })],
    { maxSources: 2, maxCharactersPerPage: 4000, maxCharactersPerPdf: 3000, maxTotalCharacters: 100_000, maxQuoteCharacters: 300 });
  assert.deepEqual(sources.map(({ ref, id }) => [ref, id]), [['S1', 'a'], ['S2', 'p']]);
  assert.ok(!sources[0].text.includes('anna.svensson'), 'personal data is redacted before sending');
  const prompt = buildPrompt({ municipality: municipalities[0], sources });
  for (const { title, maximumPoints } of criteria) assert.ok(prompt.includes(title) && prompt.includes(`0–${maximumPoints} poäng`));
  assert.ok(prompt.includes('[S1] Webbsida: a') && prompt.includes('[S2] PDF: p'));
  assert.ok(prompt.includes('enskilda personer'));
  assert.deepEqual(responseSchema.properties.criteria.items.properties.id.enum, ['01', '02', '03', '04', '05']);
  assert.equal(maximumScore, 100);
});

test('only pages that mention AI outside links, image notes and catalogues are sent', () => {
  const filler = 'Information om parkering och avfall. '.repeat(10);
  const sources = selectSources([record('a', 'https://malmo.se/a', policyText), record('f', 'https://malmo.se/f', filler),
    record('link', 'https://malmo.se/l', `${filler} Omslag: https://api.axiell.com/assets/ai-bok`),
    record('img', 'https://malmo.se/img', `${filler} Bilden är skapad med hjälp av AI.`),
    record('sq', 'https://malmo.se/sq', `${filler} Ne gjuhën shqipe ai ka shkruar.`),
    record('lib', 'https://bibliotek.malmo.se/results?q=ai', `Kommunen använder AI. ${filler}`),
    record('arena', 'https://bibliotek.malmo.se/startsida?_listResult_WAR_arenaportlet=x', `Kommunen använder AI. ${filler}`)]);
  assert.deepEqual(sources.map(({ id }) => id), ['a']);
  assert.ok(excerpt(`${'x '.repeat(3000)}https://api.example.se/öppna-data ${'y '.repeat(3000)}`, 100).startsWith('x x'), 'no excerpt window opens at a link');
});

test('menus and other text repeated across pages are removed before ranking', () => {
  const menu = 'Förskola Grundskola Kvalitet och utveckling AI i undervisningen Digital undervisning Kulturskolan';
  const topics = ['skolskjuts till Oxie', 'läsårstider och lov', 'fritidshem på eftermiddagen', 'modersmål och studiehandledning', 'skolval inför hösten', 'elevhälsa och kurator'];
  const pages = topics.map((topic, i) => record(`p${i}`, `https://malmo.se/skola/${i}`, `${menu} Här finns information om ${topic}.`));
  const aiPage = record('ai', 'https://malmo.se/skola/ai', `${menu} Lärarna testar ett AI-verktyg för planering av lektioner.`);
  const [cleaned] = removeBoilerplate(pages.map(({ text }) => text));
  assert.ok(!cleaned.includes('AI i undervisningen') && cleaned.includes('skolskjuts till Oxie'));
  assert.equal(cleaned.length, pages[0].text.length, 'positions are kept');
  const sources = selectSources([...pages, aiPage]);
  assert.deepEqual(sources.map(({ id }) => id), ['ai'], 'a menu item alone does not make a page an AI source');
  assert.ok(!sources[0].excerpt.includes('Kulturskolan') && sources[0].excerpt.includes('AI-verktyg'), 'the menu is not sent either');
  assert.deepEqual(removeBoilerplate([menu, menu, menu, menu]), [menu, menu, menu, menu], 'fewer than five pages are never treated as repeated');
});

test('points drop to the rubric level that the classified quotes support', () => {
  const [policy, , pilots, services, data] = criteria.map(({ rubric }) => rubric);
  const school = { solution: 'Riktlinjer för AI i skolan', status: 'infört', audience: 'personal', scope: 'en verksamhet' };
  assert.equal(allowedPoints(policy, 15, [school]), 8, 'guidelines for one administration are not a municipal policy');
  assert.equal(allowedPoints(policy, 15, [adopted]), 15);
  assert.equal(allowedPoints(policy, 10, [adopted]), 8, 'points between levels go down to the level below');
  assert.equal(allowedPoints(policy, 15, []), 0);
  const chat = { solution: 'GDPR-säkrad chatt för lärare', status: 'infört', audience: 'personal', scope: 'en verksamhet' };
  const hub = { solution: 'EduDataHub', status: 'planerat', audience: 'personal', scope: 'en verksamhet' };
  assert.equal(allowedPoints(pilots, 25, [chat, hub]), 15, 'a planned project is not a second pilot');
  assert.equal(allowedPoints(pilots, 25, [chat, { ...chat, solution: 'gdpr-säkrad chatt för lärare' }]), 15, 'the same solution twice is one');
  assert.equal(allowedPoints(pilots, 25, [chat, pilot]), 25);
  assert.equal(allowedPoints(pilots, 25, [hub]), 6);
  assert.equal(allowedPoints(services, 10, [chat]), 0, 'a tool for teachers is not a service for residents');
  assert.equal(allowedPoints(services, 20, [{ ...chat, audience: 'invånare', status: 'pilot' }]), 10);
  assert.equal(allowedPoints(data, 20, [{ solution: 'Intern dataplattform', status: 'planerat', audience: 'personal', scope: 'en verksamhet' }]), 4);
});

test('a solution cited as a pilot does not also count as strategy', () => {
  const sources = selectSources([record('c', 'https://malmo.se/c', pilotText)]);
  const quote = 'genomfört ett pilotprojekt där AI-stöd används';
  const answer = (strategy) => ({ summary: '', criteria: [
    { id: '02', points: 5, rationale: 'Del av strategiskt arbete.', evidence: [{ source: 'S1', quote, ...pilot, solution: strategy }] },
    { id: '03', points: 15, rationale: 'En pilot.', evidence: [{ source: 'S1', quote, ...pilot }] }] });
  const same = validateClassification(answer('ai-stöd för ärendesammanfattning'), sources);
  assert.deepEqual(same.criteria.slice(1, 3).map(({ points, evidence }) => [points, evidence.length]), [[0, 0], [15, 1]]);
  assert.equal(same.criteria[1].claimedPoints, 5);
  assert.equal(validateClassification(answer('Digitaliseringsplan'), sources).criteria[1].points, 5, 'another solution still counts');
});

test('at most three verified quotes are kept per criterion', () => {
  const sources = selectSources([record('a', 'https://malmo.se/a', policyText)]);
  const quotes = ['Kommunstyrelsen antog', 'den 12 mars 2025', 'riktlinjer för användning', 'av generativ AI'];
  const result = validateClassification({ summary: '', criteria: [{ id: '01', points: 15, rationale: 'Antagna.', evidence: quotes.map((quote) => ({ source: 'S1', quote, ...adopted })) }] },
    sources, classificationLimits);
  assert.deepEqual(result.criteria[0].evidence.map(({ quote }) => quote), quotes.slice(0, 3));
  assert.equal(result.criteria[0].points, 15);
});

test('no score exists without a verified source quote', () => {
  const sources = selectSources([record('a', 'https://malmo.se/a', policyText), record('c', 'https://malmo.se/c', pilotText)]);
  assert.ok(quoteInSource('Kommunstyrelsen antog den 12 mars 2025 riktlinjer', sources[0].text));
  assert.ok(quoteInSource('"Socialförvaltningen har genomfört ett pilotprojekt … sammanfatta ärenden."', sources[1].text));
  assert.ok(!quoteInSource('Kommunen har en AI-strategi', sources[0].text));
  const result = validateClassification({
    summary: 'Malmö har riktlinjer. Kontakta anna@malmo.se.',
    criteria: [
      { id: '01', points: 99, rationale: 'Antagna riktlinjer.', evidence: [{ source: 'S1', quote: 'antog den 12 mars 2025 riktlinjer för användning av generativ AI', ...adopted }] },
      { id: '02', points: 12, rationale: 'Påstådd strategi.', evidence: [{ source: 'S1', quote: 'Kommunen har en AI-strategi med mål' }] },
      { id: '03', points: 15, rationale: 'Pilot.', evidence: [{ source: 'S9', quote: pilotText.slice(0, 60), ...pilot }, { source: 'S2', quote: pilotText.slice(0, 60), ...pilot }] },
      { id: '04', points: 5, rationale: 'Ingen källa.', evidence: [] },
      { id: '99', points: 50, rationale: 'Okänt kriterium.', evidence: [{ source: 'S1', quote: policyText.slice(0, 40), ...adopted }] },
      { id: '05', points: 20, rationale: 'Oklassat.', evidence: [{ source: 'S1', quote: policyText.slice(0, 40), status: 'publicerat' }] },
    ],
  }, sources);
  assert.deepEqual(result.criteria.map(({ id, points }) => [id, points]), [['01', 15], ['02', 0], ['03', 15], ['04', 0], ['05', 4]]);
  assert.equal(result.totalScore, 34);
  assert.equal(result.criteria[4].evidence[0].status, 'omnämnt', 'an unknown status falls back to the weakest');
  assert.equal(result.criteria[0].claimedPoints, 15);
  assert.equal(result.maturityLevel.label, 'Initial');
  assert.equal(result.rejectedEvidence, 2, 'a made-up quote and an unknown source are rejected');
  assert.deepEqual(result.criteria[2].evidence, [{ sourceId: 'c', quote: pilotText.slice(0, 60), ...pilot }]);
  assert.equal(result.summary, 'Malmö har riktlinjer. Kontakta [e-post].');
});

test('the service classifies each municipality, links its sources, saves it and serves it in the app format', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'kommun-classification-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const finished = (status) => [{ id: 'malmo', status }, { id: 'lund', status: 'completed' }];
  const crawls = {
    running: [],
    'crawl-3': [],
    'crawl-2': [record('a', 'https://malmo.se/ai', policyText, { publishedAt: '2025-03-12T08:00:00Z' }),
      record('c', 'https://malmo.se/pilot.pdf', pilotText, { type: 'pdf', title: 'Pilotrapport' })],
    'crawl-1': [record('z', 'https://malmo.se/borttagen', `${pilotText} Gammal sida som inte finns kvar.`)],
  };
  const crawlService = {
    async list() { return [{ id: 'running', status: 'running', municipalities: finished('running') },
      { id: 'crawl-3', status: 'completed_with_errors', municipalities: finished('blocked') },
      { id: 'crawl-2', status: 'completed', municipalities: finished('completed') },
      { id: 'crawl-1', status: 'completed', municipalities: finished('completed') }]; },
    async results(id, { municipalityIds } = {}) { requested.push([id, municipalityIds]); return { results: crawls[id] }; },
  };
  const requested = [];
  const prompts = [];
  const gemini = { model: 'fake-gemini', async generateJson(prompt) {
    prompts.push(prompt);
    return { summary: 'Malmö har antagna riktlinjer och en pilot.', criteria: [
      { id: '01', points: 15, rationale: 'Riktlinjer antagna av kommunstyrelsen.', evidence: [{ source: 'S1', quote: 'Kommunstyrelsen antog den 12 mars 2025 riktlinjer', ...adopted }] },
      { id: '03', points: 15, rationale: 'En genomförd pilot.', evidence: [{ source: 'S2', quote: 'genomfört ett pilotprojekt där AI-stöd används', ...pilot }] },
    ] };
  } };
  const service = createClassificationService({ crawlService, directory, municipalities, gemini });
  const job = await service.classify({});
  assert.equal(job.status, 'completed');
  assert.deepEqual(job.municipalities.map(({ id, status }) => [id, status]), [['malmo', 'classified'], ['lund', 'no_sources']]);
  assert.deepEqual(job.models, ['fake-gemini'], 'only models that answered are listed');
  assert.deepEqual(requested.map(([id]) => id), [...new Set(requested.map(([id]) => id))], 'each crawl is read once');
  assert.ok(requested.every(([, ids]) => ids.length && ids.every((id) => ['malmo', 'lund'].includes(id))), 'only the classified municipalities are asked for');
  assert.deepEqual([job.municipalities[0].sourcesReviewed, job.municipalities[0].sourcesCited], [2, 2]);
  assert.equal(prompts.length, 1, 'a municipality without sources is not sent to Gemini');
  assert.ok(prompts[0].includes('Malmö kommun (kommunkod 1280)'));

  const malmo = await service.get('malmo');
  assert.equal(malmo.totalScore, 30);
  assert.equal(malmo.crawlId, 'crawl-2', 'the newest crawl where Malmö finished; it is still running in one and was blocked in crawl-3');
  assert.deepEqual(malmo.sources.map(({ id, crawlId, criterionIds }) => [id, crawlId, criterionIds]), [['a', 'crawl-2', ['01']], ['c', 'crawl-2', ['03']]]);
  assert.ok(!prompts[0].includes('borttagen'), 'older crawls are not used');
  assert.equal(malmo.model, 'fake-gemini');
  assert.equal((await service.get('lund')).totalScore, 0);
  assert.equal((await service.get('lund')).crawlId, 'running', 'a running crawl counts for municipalities it has finished');
  await assert.rejects(service.classify({ municipalityIds: ['stockholm'] }), { status: 400 });

  const { version, municipalities: forApp } = await service.forApp();
  assert.equal(version, 1);
  assert.deepEqual(forApp.map(({ municipalityCode, municipalityName, totalScore }) => [municipalityCode, municipalityName, totalScore]), [['1281', 'Lund', 0], ['1280', 'Malmö', 30]]);
  const malmoForApp = forApp[1];
  assert.deepEqual(malmoForApp.points, { '01': 15, '02': 0, '03': 15, '04': 0, '05': 0 });
  assert.deepEqual(malmoForApp.criteria['01'], { rationale: 'Riktlinjer antagna av kommunstyrelsen.',
    quotes: [{ sourceId: '1280-a', quote: 'Kommunstyrelsen antog den 12 mars 2025 riktlinjer' }] });
  assert.deepEqual(Object.keys(malmoForApp.criteria), ['01', '02', '03', '04', '05'], 'every criterion is listed');
  assert.deepEqual(malmoForApp.criteria['02'].quotes, [], 'a criterion without evidence has no quotes');
  assert.ok(malmoForApp.criteria['03'].quotes.every(({ sourceId }) => malmoForApp.sources.some(({ id }) => id === sourceId)),
    'quotes point at the cited sources by their app IDs');
  assert.deepEqual(malmoForApp.sources[0], { id: '1280-a', title: 'a', type: 'Webbsida', publicationDate: '2025-03-12',
    url: 'https://malmo.se/ai', criterionIds: ['01'], evidence: 'Kommunal AI-policy: Riktlinjer antagna av kommunstyrelsen.',
    snippet: 'Kommunstyrelsen antog den 12 mars 2025 riktlinjer' });
  assert.equal(malmoForApp.sources[1].type, 'PDF-dokument');
});

test('the API only serves the classifications in the app format', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'kommun-classification-api-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const crawlService = { async list() { return []; }, async results() { return { results: [] }; } };
  const service = createClassificationService({ crawlService, directory, municipalities, gemini: { model: 'fake', async generateJson() { throw new Error('not called'); } } });
  assert.equal((await service.classify({ municipalityIds: ['lund'] })).status, 'completed');
  const server = createApp(service, { logRequests: false }).listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(`${base}/health`)).status, 200);
  assert.equal((await (await fetch(`${base}/api/app/municipalities`)).json()).municipalities[0].municipalityCode, '1281');
  for (const [method, url] of [['POST', '/api/crawls'], ['GET', '/api/crawls'], ['GET', '/api/crawler/config'], ['POST', '/api/classifications'],
    ['GET', '/api/classifications'], ['GET', '/api/classifications/lund']]) {
    assert.equal((await fetch(`${base}${url}`, { method })).status, 404, `${method} ${url} is not exposed`);
  }
});

const quotaError = (retryDelay, quotaId) => Object.assign(new Error(JSON.stringify({ error: { code: 429, details: [
  { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId }] },
  { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay } ] } })), { status: 429 });

test('a used-up daily quota is not retried; the next model in GEMINI_MODEL takes over', async () => {
  const { createGeminiClient, modelKey, QuotaExhaustedError, quotaDetails } = await import('../classifier/gemini.js');
  assert.deepEqual(quotaDetails(quotaError('51348s', 'GenerateRequestsPerDayPerProjectPerModel-FreeTier')), { retryAfterSeconds: 51348, daily: true });
  assert.deepEqual(quotaDetails(quotaError('20s', 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier')), { retryAfterSeconds: 20, daily: false });
  const calls = [];
  const answers = { a: [quotaError('51348s', 'GenerateRequestsPerDayPerProjectPerModel-FreeTier')],
    b: [Object.assign(new Error('overloaded'), { status: 503 }), { text: '{"ok":true}' }] };
  const ai = { models: { async generateContent({ model }) {
    calls.push(model);
    const next = answers[model].shift() ?? answers[model].at(-1) ?? quotaError('40000s', 'PerDay');
    if (next instanceof Error) throw next;
    return next;
  } } };
  const client = createGeminiClient({ apiKey: 'test', models: ['a', 'b'], retryDelayMs: 1, ai });
  const response = await client.generateJson('prompt', {});
  assert.deepEqual(calls, ['a', 'b', 'b'], 'the daily quota error is not retried; a 503 is');
  assert.equal(response.ok, true);
  assert.equal(response[modelKey], 'b');
  assert.equal(client.model, 'b');

  answers.b = [quotaError('30000s', 'GenerateRequestsPerDayPerProjectPerModel-FreeTier')];
  await assert.rejects(client.generateJson('prompt', {}), (error) => error instanceof QuotaExhaustedError && /Retry in 9 h/.test(error.message));
  assert.deepEqual(calls.slice(3), ['b'], 'an exhausted model is not called again');
});

test('a run stops when the quota is used up and continues later with missingOnly', async (t) => {
  const { QuotaExhaustedError } = await import('../classifier/gemini.js');
  const directory = await mkdtemp(path.join(os.tmpdir(), 'kommun-classification-quota-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const three = [...municipalities, { id: 'ystad', municipalityCode: '1286', name: 'Ystad' }];
  const results = three.map(({ id, municipalityCode }) => record(`${id}-ai`, `https://${id}.se/ai`, `${policyText} ${id}`, { municipalityId: id, municipalityCode }));
  const crawlService = { async list() { return [{ id: 'c', status: 'completed', municipalities: three.map(({ id }) => ({ id, status: 'completed' })) }]; },
    async results() { return { results }; } };
  let quotaLeft = 1;
  const gemini = { model: 'fake', async generateJson() {
    if (quotaLeft-- <= 0) throw new QuotaExhaustedError('Daily Gemini quota used up for fake.', 3600);
    return { summary: '', criteria: [{ id: '01', points: 15, rationale: 'Riktlinjer.', evidence: [{ source: 'S1', quote: 'Kommunstyrelsen antog den 12 mars 2025 riktlinjer', ...adopted }] }] };
  } };
  const service = createClassificationService({ crawlService, directory, municipalities: three, gemini });
  const first = await service.classify({});
  assert.equal(first.status, 'quota_exhausted');
  assert.deepEqual(first.municipalities.map(({ id, status }) => [id, status]), [['malmo', 'classified'], ['lund', 'skipped'], ['ystad', 'skipped']]);
  assert.match(first.error, /quota used up/);

  quotaLeft = 5;
  const second = await service.classify({ missingOnly: true });
  assert.equal(second.status, 'completed');
  assert.deepEqual(second.municipalities.map(({ id, status }) => [id, status]), [['malmo', 'already_classified'], ['lund', 'classified'], ['ystad', 'classified']]);
  await assert.rejects(service.classify({ missingOnly: 'yes' }), { status: 400 });
});

test('a model still overloaded after its retries is tried last on the next requests', async () => {
  const { createGeminiClient } = await import('../classifier/gemini.js');
  const calls = [];
  const ai = { models: { async generateContent({ model }) {
    calls.push(model);
    if (model === 'busy') throw Object.assign(new Error('high demand'), { status: 503 });
    return { text: '{"ok":true}' };
  } } };
  const client = createGeminiClient({ apiKey: 'test', models: ['busy', 'spare'], attempts: 2, retryDelayMs: 1, ai });
  await client.generateJson('first', {});
  await client.generateJson('second', {});
  assert.deepEqual(calls, ['busy', 'busy', 'spare', 'spare'], 'the second request skips the overloaded model');
  assert.equal(client.model, 'spare');
});

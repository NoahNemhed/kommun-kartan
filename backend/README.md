# Kommun-kartan crawler backend

Express + Crawlee in JavaScript. Requires Node.js **22.3 or newer**.

```sh
cd backend
npm install
npm start
```

`npm install` also downloads Chromium's headless shell into `backend/.playwright/`
(Git-ignored). It is used only to render client-side JavaScript pages (see below).
Set `PLAYWRIGHT_BROWSERS_PATH` to use another browser directory.

## Deploy on Render

Use a **Node** web service (no Docker needed):

| Setting | Value |
| --- | --- |
| Root Directory | `backend` |
| Build Command | `npm install` |
| Start Command | `npm start` |
| Health Check Path | `/health` |

The build installs Chromium inside the project directory, which Render keeps
for runtime. Render sets `PORT`. Render's filesystem is lost on every deploy or
restart, so store crawl data in Firestore (see [Firestore storage](#firestore-storage)):

| Environment variable | Value |
| --- | --- |
| `CRAWL_STORAGE` | `firestore` |
| `FIREBASE_SERVICE_ACCOUNT` | The service account key JSON, pasted as one value |
| `FIREBASE_PROJECT_ID` | Optional; defaults to `kommunkartan-5d42b` |

- Free instances sleep when idle and stop a running crawl; use a paid instance
  for crawls. Only one browser runs at a time per process to bound memory;
  a 512 MB instance is tight with OCR and rendering, so prefer 1 GB or more.
- Render's Node environment cannot install OS packages. If Chromium cannot start
  there, crawls continue and affected pages are listed as `render_failed` with
  the launch error. Start with `render: false` to skip rendering entirely.

`/api` routes are rate limited per client IP: 60 requests per minute by
default (`RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS`). Over the limit the API
answers `429` with `Retry-After`. `/` and `/health` are not limited. The client
IP is read from `X-Forwarded-For` behind one proxy hop when
`NODE_ENV=production`; set `TRUST_PROXY` to change that.

The API listens on `PORT` (default `3000`). Use `npm run dev` for automatic
restarts. The backend stores JSON and archived originals locally, or in
Firestore with `CRAWL_STORAGE=firestore`. AI-model integrations are separate
from this collection pipeline.

## Backend structure (MVC)

```text
backend/
  server.js       # Create the crawl and classification services and start listening
  app.js          # Compose Express middleware and routes
  routes/         # Map URLs and HTTP methods to controllers
  controllers/    # Handle requests, response codes and downloads
  models/         # Persist crawl manifests and archived documents
  views/          # JSON summaries and start-response links
  services/       # Coordinate jobs, progress and restart recovery
  validators/     # Validate crawl options for both HTTP and CLI calls
  config/         # Crawl defaults, document types and size limits
  middleware/     # Shared HTTP error handling
  errors/         # Application error types
  crawler/        # Crawlee engine, discovery, extraction, robots and OCR
  classifier/     # Gemini prompt, source selection, redaction and evidence checks
  scripts/        # CLI commands using the same service as the API
  test/           # Automated tests
```

Requests flow through **routes → controllers → services → models**. This API's
views are JSON serializers, shared with CLI consumers; it does not render HTML
templates. Controllers own HTTP concerns, and models own filesystem access.
The crawler engine remains independent of Express.

`createApp(classificationService)` accepts a service instance, and `createCrawlService`
accepts a data directory, municipality registry and crawl function for testing.
The storage models combine municipality and external-source files when returning
a batch job.

## Run a crawl

Every crawl uses all **33 Skåne municipalities plus Dataportal**. These 34 sources
are required for both the HTTP API and CLI; source selection cannot reduce the
set. The configured municipality seeds use the supplied official URLs, including
the specified bare or `www.` hostname. Dataportal starts at
<https://www.dataportal.se/> once per job as a separate external source.

Start with a bounded run across all 34 sources:

```sh
npm run crawl -- --since=2025 --limit=200 --concurrency=4
```

For a full discovery run, omit `--limit`:

```sh
npm run crawl -- --since=2023
```

`--municipality` selection is rejected. The API rejects a partial
`municipalityIds` list with HTTP `400`; omit the field to use the required set.
Sources run sequentially; each source's discovered sites run in parallel.
`www.` and the bare host count as one site. Run one backend/CLI process against
the same data directory. The CLI prints the current source, active sites,
page/PDF counts and blocked PDF counts. `--limit` applies independently to each
municipality and to Dataportal, so `--limit=200` allows up to 6,800 HTML attempts
across a job, in addition to robots, sitemap and selected document requests.

Other CLI options:

- `--max-site-pages=2000`: link-following cap per site without a large sitemap.
- `--max-documents=1000`: maximum selected binary downloads per source.
- `--max-depth=10`: maximum link depth within a site; sitemap URLs start at depth 0.
- `--no-ocr`: disable OCR, with affected PDF pages marked `ocr_disabled`.
- `--no-render`: disable browser rendering; client-rendered pages are reported as `client_rendered_page`.
- `--full`: ignore sitemap dates and crawl every page (see [Skipping unchanged pages](#skipping-unchanged-and-irrelevant-pages)).
- `--max-pages`: legacy alias for the HTML `--limit` budget.

## How collection works

Each required source uses the same keyword, PDF-selection, robots and rate-limit
workflow. Dataportal is crawled independently; its domain is not added to each
municipality's scope. Registering the source does not guarantee that it exposes
accessible matching pages or datasets: collection still depends on its robots
rules, static HTML, links and sitemaps.

When Dataportal returns an empty HTML shell, its CMS text and links are read from
the page's embedded Next.js JSON without executing scripts. These records have
`extractionMethod: "embedded_json"`; the archived original remains the fetched
HTML. Translation dictionaries and navigation data are excluded. Pages without
readable HTML or supported embedded content are reported as
`empty_source_content`, rather than treated as evidence of no AI material.
This does not fetch underlying datasets or run Dataportal's catalog APIs.

1. Fetch each site's robots.txt. Read its advertised sitemap(s), or try
   `/sitemap.xml` if none are advertised. Sitemap indexes and gzip files are
   supported. AI-looking URLs go first, including Swedish ASCII slugs such as
   `maskininlarning` and `artificiell-intelligens`.
2. Discover municipal subdomains from page links and sitemap URLs. Each site
   gets its own Crawlee crawler, with up to four active sites by default.
   A newly discovered site starts while existing crawlers are still running.
3. Use sitemap URLs for sites with at least 100 sitemap entries. Smaller sites
   also follow links, up to 2,000 HTML attempts per site by default. Large sites
   have a budget based on their sitemap size. Sitemap discovery is bounded to
   20 files, three index levels and 50,000 URLs per site; truncation is reported.
4. Skip URLs with an explicit path date before `--since` (default 2025-01-01).
   Undated URLs remain eligible. A year-only path is not assigned an invented
   month/day. Sitemap modification dates are not treated as publication dates.
5. Save matching HTML as cleaned JSON plus an original HTML snapshot. Keywords
   include AI, artificiell intelligens, maskininlärning, språkmodell, ChatGPT,
   Copilot and chattbot. The full configurable list is returned by the config
   endpoint. Matching uses Unicode word boundaries, so `mail` does not match AI.
6. Deliberately select PDFs when the URL or name mentions an AI keyword, or when
   the PDF is among at most five neutral PDF attachments on an AI-matching page.
   A neutral PDF on an unrelated page is not selected. Names use `name`, not
   Crawlee's reserved `label`. Meeting portal forms such as `...pdf?downloadMode=open`
   and `...pdf-50392` are recognized.
7. Queue AI-named PDFs ahead of HTML as soon as they are discovered, in parallel
   per site. Defer neutral attachments until HTML discovery finishes, reserving
   the document budget for AI-named PDFs first. The HTML `--limit` never consumes
   the document budget. Open/download URL variants are
   deduplicated, and identical PDF bytes are not parsed or OCR'd twice.
8. Extract PDF text page by page. Pages with fewer than 30 non-whitespace text
   characters are rendered and OCR'd with Swedish + English Tesseract. The
   original OCR text is retained, including possible recognition mistakes.
   Only one OCR worker runs at a time to bound memory use.

## Skipping unchanged and irrelevant pages

Crawls remember what they saw (`data/crawls/.state/` locally, or Firestore) and
skip work that cannot produce new AI material:

- **Unchanged pages.** On sites with a large sitemap (100+ URLs), a page whose
  sitemap `lastmod` is older than the site's last *complete* crawl is skipped.
  A site cut off by a page limit is not marked complete. AI-looking URLs are
  always fetched. Small sites are always crawled in full, since their pages are
  found by following links.
- **Earlier matches.** Every page and document that matched before is queued
  first and fetched again, even when no crawled page links to it any more. So
  the newest crawl holds all current AI material, and removed pages drop out.
- **PDFs already read.** Extracted text is cached by content SHA-256. A PDF with
  the same bytes is scored from the cache with the current keywords, without
  parsing or OCR. Incomplete extractions (failed or disabled OCR) are not cached.
- **Irrelevant sections.** Sign-in and auth pages, intranet, "Mina sidor", meal
  menus, search results and print views (`skipUrlPatterns` in
  `config/crawler.js`) are not crawled unless the URL looks AI-related.

Unchanged-page skipping is turned off when the keywords change, at least every
30 days (`fullCrawlIntervalDays`), and with `--full` or `incremental: false`.
Source progress shows `incremental`; site progress shows `skippedUnchanged` and
`skippedByRule`. Skipped pages are unchanged pages that did not match, so the
newest crawl is complete for AI material on its own.

## Firestore storage

With `CRAWL_STORAGE=firestore` the backend writes to Firestore instead of
`data/`, for hosts without a persistent disk such as Render. It fits the free
Spark plan; no Cloud Storage is needed.

```text
crawls/{jobId}                    status, options, progress, counts
  sources/{sourceId}              progress, sites, errors (last 500), blocked PDFs,
                                  page count and a sample of 200 crawled URLs
  results/{id}                    AI matches with cleaned text, keywords, snippets
  pdfs/{id}                       extracted PDFs (text capped to fit a document)
crawlState/{sourceId}             incremental state for the next crawl
pdfCache/{sha256}                 extracted PDF page text
```

- A source's records are written once, when that source finishes; job progress
  at most every 10 seconds. A crash loses only the unfinished source.
- Classification queries only the results of the municipalities it classifies,
  not the whole crawl: each document read counts toward the daily read quota.
- Original HTML/PDF files are not archived: records keep the URL and SHA-256, and
  the download endpoint returns 404. Full per-page lists are not stored.
- Text is capped to fit Firestore's 1 MiB document limit and flagged
  `textTruncated`. Results keep `reviewStatus` for later processing steps.

The `(default)` database exists in project `kommunkartan-5d42b` (location
`eur3`, free tier), and `firestore.rules` is deployed: it denies all client
access, and the backend's Admin SDK bypasses it.

Local setup: create a service account key under *Project settings → Service
accounts → Generate new private key*, copy `.env.example` to `.env` and paste
the key JSON into `FIREBASE_SERVICE_ACCOUNT` inside single quotes (several lines
are fine; double quotes break the key). Alternatively save the key as
`backend/firebase-service-account.json` (ignored by Git) and set
`FIREBASE_SERVICE_ACCOUNT_FILE`. `npm start`, `npm run crawl` and the verify/audit
scripts load `backend/.env`; variables already set in the environment win, and
`npm test` ignores it. On Render, set `FIREBASE_SERVICE_ACCOUNT` to the key JSON.

## AI classification (Gemini)

Each municipality is scored on the app's five criteria (`config/criteria.js`,
the same IDs, titles and maximum points as `AiCriterion.kt`; 100 points in
total) by Gemini, from the AI matches the crawler stored.

```bash
npm run classify                                  # all 33 municipalities
npm run classify -- --municipality malmo --municipality lund
npm run classify -- --missing                     # only municipalities not yet classified
```

1. **Sources.** Each municipality uses its newest crawl in which it finished
   (`completed` or `completed_with_errors`); a crawl where it failed or was
   blocked is passed over. A crawl still running counts for the municipalities
   it has already finished, so they can be classified before the whole crawl
   is done. Incremental crawls fetch every earlier match again,
   so that one crawl holds all current material, and pages that are gone drop
   out. The same text under several URLs is kept once. Text is cleaned, contact
   details and personal identity numbers are redacted, and long texts are cut
   to the passages around AI and criterion terms. Library catalogues and search
   result pages are left out. Text repeated on many of the municipality's pages
   (six-word runs on at least 3 % of them, and at least 5: menus, footers,
   teaser lists) is removed, so a menu item such as "AI i undervisningen" does
   not turn a whole site section into AI sources. A page is sent only if it
   still mentions AI or open data outside links and notes such as "Bilden är
   skapad med hjälp av AI" ("AI" and "LLM" in capitals). The best sources per
   criterion (by the keyword lists in `config/criteria.js`) are sent first: at
   most 40 sources and 200,000 characters, numbered `S1`, `S2`, ….
2. **Prompt.** A fixed Swedish prompt (`classifier/prompt.js`, `promptVersion`)
   gives the rubric levels per criterion and what does not count, and asks for
   up to three verbatim quotes per criterion, each classified by solution,
   status (`infört`, `pilot`, `planerat`, `omnämnt`), audience (`invånare`,
   `elever`, `personal`, `företag`, `okänd`) and scope (`hela kommunen`, `en
   verksamhet`), then a rationale and one of the rubric's point levels, as JSON
   (structured output, temperature 0). People are never named or assessed;
   names in quotes become `[namn]`.
3. **Validation.** No score exists without a source: a quote counts only if it
   appears in the cited source's text (`[namn]` and `…` may stand for omitted
   text). Unknown sources and unverifiable quotes are dropped, and a criterion
   left without evidence gets 0. Each rubric level in `config/criteria.js` has
   a `requires` check on the classified quotes, and the points drop to the
   highest level at or below the claimed points that the quotes meet: 15 for
   01 needs an adopted policy for the whole municipality, 25 for 03 two
   different solutions in use or in pilot, 04 quotes about services residents
   use. A solution cited under 03 does not count under 02, so one project is
   not scored as both a pilot and a strategy. The model's own points are kept
   as `claimedPoints`. `npm run classify` prints the sources reviewed and cited
   and the model that answered for each municipality.
4. **Index.** The total (0–100) and maturity level (Låg, Initial, Pilot,
   Etablerad) match `AiReadinessIndex.kt`.
5. **Storage.** The latest result per municipality is saved in
   `classifications/{municipalityId}` (Firestore) or
   `data/classifications/{municipalityId}.json` (local), with the model, prompt
   version, crawl ID, per-criterion points, rationale and classified evidence quotes, and
   the cited sources (result ID, URL, title, type, dates, SHA-256 and which
   criteria they support). A municipality without sources gets `no_sources` and
   0 points without a Gemini call. A failed call keeps the previous result.

The Android app reads the results from `GET /api/app/municipalities` (the only
endpoint besides the health check), which
reformats the stored classifications into the app's format: one entry per
municipality with its total, points per criterion (`"01"`–`"05"`), each
criterion's rationale and verified quotes (`criteria`, every quote with the app
ID of its source) and the cited sources (title, type, date, URL, the criteria
they support, the rationale and a quote).

Set `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`, default
`gemini-3.8-flash`) in `backend/.env` or on Render.

**Quota.** The free tier allows about 20 requests per day per model, fewer than
the 33 municipalities. `GEMINI_MODEL` can list several models, comma-separated
(for example `gemini-3.8-flash,gemini-3.7-flash,gemini-3.5-flash`); each has its
own quota, and the next is used when one is used up for the day or stays
overloaded. Each result records the model that made it. A daily quota error is
not retried. When every listed model is used up, the run stops with status
`quota_exhausted` and the remaining municipalities are `skipped`; continue the
next day with `npm run classify -- --missing` (or `{ "missingOnly": true }`),
which skips municipalities that already have a classification. Per-minute
limits and temporary errors (429/500/503) are retried three times, waiting as
long as Gemini asks or 10, 20 and 30 seconds.

Crawl keywords include open-data terms (`öppna data`, `dataportal`, …) so
criterion 05 has pages to cite. Changing the keywords makes the next crawl a
full one.

## Client-rendered pages (Playwright)

Pages are fetched as static HTML with Crawlee's `CheerioCrawler` first. When a
page is a client-rendered shell (a script-driven app such as React without
server rendering: scripts present and fewer than 50 readable characters), the
URL is rendered once in headless Chromium with Crawlee's `PlaywrightCrawler`.
Text and links are then read from the rendered DOM, and the record gets
`extractionMethod: "browser_rendered"`. Links found there are crawled normally.
Server-rendered pages, including server-rendered React/Next.js, never start a
browser. Dataportal's embedded Next.js JSON is still read first.

Every browser request goes through the same policy as other requests: municipal
scope and robots rules. Like an ordinary browser, only the page itself waits for
the site pacing; its scripts and data requests load straight after it, and
same-site scripts are cached between renders. A render waits for the network to
go quiet, or, on a page that keeps polling, until text appears plus two seconds
(at most 15 seconds). Requests are fetched without following redirects, and each
redirect target is checked before the browser follows it. Images, media, fonts and stylesheets are skipped.
Scripts on other domains (for example a CDN) are blocked, so an app that depends
on them may still render empty; it is then reported as `empty_source_content`.
A render does not consume another HTML attempt from `--limit`. The archived
original of a rendered page is the rendered HTML, since the fetched shell has no
content. Site progress includes `pagesRendered`. A browser starts only when a
client-rendered page is found, and only one runs at a time per process. If it
cannot start, the HTML crawl continues: remaining pages for that source are
listed as `render_failed` with the launch error, and rendering is skipped for
the rest of that source.

Word, Excel, PowerPoint, OpenDocument and RTF attachments can still be archived
when explicitly selected from relevant pages. Only PDFs receive text extraction.

## Rate limits, scope and blocked files

Requests start at most `requestsPerSecond` (default 2) times per second **per
site**, with that many in flight. Two municipalities crawl at the same time
(`maxConcurrentSources`). Bare/`www` aliases share a
pacing budget; other subdomains have independent budgets. Longer robots.txt
`Crawl-delay` and HTTP `Retry-After` values take precedence. There is no extra
Crawlee delay or requests-per-minute setting that can stall the queue.

Robots rules are checked separately per origin for HTML, sitemaps, documents and
redirects. Unverifiable robots.txt stops access; a 404/410 means no rules were
published. Transient requests get at most two retries with exponential backoff.
Permanent failures and bot challenges are recorded without attempts to bypass them.

Selected PDFs that cannot be accessed due to robots, authorization, challenges
or rate limiting are listed under `blockedPdfs` with their URL, `name`, reason
and available HTTP metadata. They are not text-extracted. Use that list for
manual follow-up; a blocked document is not evidence of no AI activity.

Each configured municipal domain includes its subdomains, including nested
subdomains. Separate domains belonging to municipal companies or vendors are
not automatically included. Redirects to unrelated hosts are rejected before
access. IP addresses and custom ports remain restricted to the configured scope.

## Express API

The Express API has one job: serving the stored classifications to the Android
app. Crawls and Gemini classification are never exposed over HTTP; they run as
functions, started from the command line (`npm run crawl`, `npm run classify`)
and later on a timer. Read crawl data in Firestore (or `data/`) or with the
scripts.

| Method | Path | Response |
| --- | --- | --- |
| GET | `/`, `/health` | Welcome / health check |
| GET | `/api/app/municipalities` | The classifications in the app's format (`version`, `municipalities[]` with scores, points and sources) |

Requests are logged with [morgan](https://github.com/expressjs/morgan): short
`dev` lines locally, Apache `combined` lines when `NODE_ENV=production`.

## Crawl options

One crawl runs at a time per process. The crawl service (`crawlService.start`,
used by `scripts/crawl.js`) accepts these options, all optional:

| Field | Default | Values |
| --- | --- | --- |
| `municipalityIds` | All 33 required IDs | Omit, or provide all 33; subsets return `400` |
| `since` | `2025-01-01` | Year or valid `YYYY-MM-DD` |
| `limit` / `maxPagesPerMunicipality` | `null` | HTML attempts only; `1`–`100000`, or no global cap |
| `maxPagesPerSite` | `2000` | Small-site link-following cap, `1`–`2000` |
| `maxConcurrentSites` | `4` | Parallel site crawlers, `1`–`16` |
| `maxConcurrentSources` | `2` | Municipalities crawled at the same time, `1`–`4` |
| `requestsPerSecond` | `2` | Request starts per site per second, `1`–`4` |
| `maxDepth` | `10` | `0`–`10` |
| `maxDocumentsPerMunicipality` | `1000` | Selected binary downloads, `0`–`10000` |
| `maxPdfsPerAiPage` | `5` | Neutral PDFs per matching page, `0`–`5` |
| `keywords` | Built-in Swedish/English AI terms | `1`–`50` strings, max 80 characters each |
| `ocr` | `true` | Enable OCR for sparse-text PDF pages |
| `render` | `true` | Render client-side JavaScript pages in headless Chromium |

Custom keywords replace the defaults. If both global limit aliases are supplied,
their values must agree. Failed HTML attempts and retries share the same page
reservation; sitemap/robots requests and PDFs are excluded from the HTML budget.
The legacy `maxPagesPerMunicipality` and `maxDocumentsPerMunicipality` option
names also control the separate Dataportal run. Dataportal is always scheduled;
it cannot be disabled through options.

The crawl config (`crawlService.getConfig()`) lists Dataportal in `externalSources` and
`sourcePolicy.requireAllMunicipalities: true`. Job summaries include
`externalSources` progress with status and counts. `currentSource` identifies the
active municipality or Dataportal; `currentMunicipality` is null during the
Dataportal run. Municipal coverage has an expected count of **33**. Dataportal
has no municipality code and its pages and AI matches do not count as municipal
coverage or evidence for a particular municipality.


## JSON, originals and OCR

Collected data is separated by municipality or external-source ID and crawl run:

```text
data/crawls/
  <job-id>.json                 # Batch status, options and progress
  malmo/
    <job-id>/
      crawl.json                # Malmö records only
      documents/                # Malmö HTML, PDFs and other originals
  lund/
    <job-id>/
      crawl.json                # Lund records only
      documents/
  dataportal/
    <job-id>/
      crawl.json                # Dataportal records only
      documents/                # Dataportal originals
```

Each municipality's `crawl.json` includes its `results`, `documents`, `pdfs`,
`blockedPdfs`, `duplicatePdfs`, `sites`, successful page observations and errors.
Separate run directories preserve earlier crawls. The root manifest holds batch
metadata and any legacy records without a municipality; extracted municipal
content is stored in the municipality folders. Dataportal's records and originals
are kept in its own `dataportal` folder. The API combines records across all
required sources, and download URLs remain the same.

Startup and migration create folders for all **33 Skåne municipalities**, using
the configured registry IDs (for example `bjuv`, `bromolla`, `malmo` and
`ostra-goinge`). A folder stays empty until that municipality has a crawl run;
creating folders does not count as collected data. Omit `--municipality` to crawl
all 33 plus Dataportal. API requests should omit `municipalityIds` to use this
same required set.

To reorganize files collected with the old layout, wait for crawls to finish and
run `npm run migrate:crawls`. Migration splits combined JSON, copies each original
into its municipality folder, checks that its bytes match, then removes the old
copy. Conflicting files stop migration without overwriting either copy. The
command can be run again safely. Legacy manifests and original download paths
remain readable before migration.

Each extracted PDF includes `name`, source URL, referring page, SHA-256, text,
per-page text and extraction method, OCR page count, keyword score and snippets.
The `score` counts matching keyword occurrences; it is not an importance or
confidence score. Results remain `reviewStatus: "unreviewed"` and do not change
Android evidence or index scores automatically.

Missing publication dates stay null. A referring page's date is stored separately
as `sourcePagePublishedAt`. HTML text is capped at 50,000 characters; combined
PDF text at 1,000,000 characters. PDF parsing covers at most 500 pages. Truncation
and OCR failures are flagged, and sparse pages with disabled/failed OCR make
`extractionComplete` false. Responses above 20 MiB are stopped while streaming.

OCR language data is downloaded on first use and cached in `data/ocr/`.
`OCR_LANG_PATH` can point to a pre-provisioned language-data directory or URL.
No external OCR service receives document images. Files and JSON can contain
names and other personal data; choose retention and access rules for your deployment.
The code does not automatically redact people from source material.

Data is Git-ignored and survives local server restarts. A crawl whose process
stopped keeps its partial results and is marked interrupted when the next crawl
starts; it must be started again. Until then it stays `running`; classification
uses only the municipalities it finished. `npm run classify` and the API only read crawls, so
they never touch a crawl running in another process. On Render, use
[Firestore storage](#firestore-storage).

## Validation and known gaps

```sh
npm test
npm run test:firestore
npm run verify:ocr
npm run audit:collection
npm run verify:coverage -- <job-id>
```

`npm test` is offline and uses synthetic websites/documents. `test:firestore`
runs the Firestore tests against the local emulator (needs Java; downloads the
emulator on first use). On Windows the emulator's Java process can outlive the
run; if a later run reports the port as taken, stop that process. `verify:ocr` creates
synthetic text/scanned PDFs, renders PNGs under `data/verification/`, and runs the
real OCR engine; first use needs access to language-data downloads. Development
dependencies are required for this diagnostic command.

`audit:collection` is a small LIVE run across all 33 municipalities and Dataportal,
with three HTML attempts and two selected document downloads per source. It writes
`reports/latest-coverage.json`, including separate external-source progress.
The coverage checker exits `1` if any municipality has no recorded successful
HTML page; Dataportal does not change the 33-municipality denominator. Coverage
is independent of AI matches: zero matches do not establish that a municipality
has no AI projects.

The required municipality URLs are configured in `crawler/municipalities.js`
from the supplied list and checked against the app's 33 municipality codes.
The [official municipality directory](https://skaneskommuner.se/skanes-kommuner/vara-medlemmar/)
is retained as registry provenance. `crawlService.getConfig()` returns the current
URLs for all required municipal and external sources.

The crawler executes page JavaScript only for detected client-rendered shells,
and blocks their requests to other domains. It does not enter login areas, discover
unlinked subdomain names or follow municipal companies on separate domains.
Neutral meeting documents outside the five-attachment selection may contain AI
material and still be missed. Use `--since=2023` to include older archive URLs.

Malmö's public education site points its city-wide AI guidance to **Komin**, the
municipal intranet. Finding that reference does not mean protected guidance
content was collected. See the [official article and its guidance links](https://pedagog.malmo.se/bloggposter/ai-i-klassrummet-det-sager-forskningen/).

Runtime depends on discovered sites, sitemap size, rate limits and OCR. The
software does not assume that a full Malmö crawl is running or promise a fixed
three-hour completion time. Use the job status/site progress to inspect an actual run.

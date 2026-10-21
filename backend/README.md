# Kommun-kartan backend

Express + Crawlee in JavaScript. Requires Node.js 22 or newer.

```sh
cd backend
npm install
npm start
```

The server listens on port `3000`. Set `PORT` to override it. Use `npm run dev`
for automatic restarts and `npm test` for the offline integration tests.

## Start a crawl

Use the Express API below, or run the same pipeline directly from `backend`:

```sh
npm run crawl -- --municipality malmo,lund --max-pages 20 --max-depth 3
```

Omit `--municipality` to crawl all 33 configured municipalities. Each saved job
includes per-municipality progress, page counts, matches and errors. Run one
backend/CLI process at a time against the same data directory.

Run these commands in a second PowerShell terminal while the server is running:

```powershell
$body = @{
  municipalityIds = @('malmo')
  maxPagesPerMunicipality = 20
  maxDepth = 3
} | ConvertTo-Json

$job = Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/crawls `
  -ContentType 'application/json' -Body $body

# Repeat to check progress until status changes from 'running'.
Invoke-RestMethod "http://localhost:3000/api/crawls/$($job.id)"

# Matching pages are available while the crawl runs and after it finishes.
$results = Invoke-RestMethod "http://localhost:3000/api/crawls/$($job.id)/results"
$results.results | Select-Object municipalityName, title, url, matchedKeywords
```

`POST /api/crawls` returns HTTP `202` immediately with the job ID, status URL,
and results URL. Only one crawl runs at a time; a second start returns `409`.
Crawls run inside the backend process; no Apify account or external worker is required.

All request fields are optional:

| Field | Default | Allowed values |
| --- | --- | --- |
| `municipalityIds` | All configured municipalities | Non-empty list of configured IDs |
| `maxPagesPerMunicipality` | `100` | Integer, `1`–`1000` |
| `maxDepth` | `4` | Integer, `0`–`10`; seed pages have depth `0` |
| `maxDocumentsPerMunicipality` | `20` | Integer, `0`–`100`; linked binary documents, in addition to HTML snapshots |
| `keywords` | Swedish/English AI keyword list | `1`–`50` strings, at most `80` characters each |

Custom `keywords` replace the defaults. The defaults include AI, artificiell
intelligens, generativ AI, maskininlärning, språkmodeller, ChatGPT, Copilot, and
AI policy/strategy/project terms. Generic AI matches also capture discussions
about AI usage, future plans, governance, education, and other AI topics.
Matching is case-insensitive and uses Unicode word boundaries so `AI` does not
match inside `mail` or `Thailand`.

## Endpoints

| Method | Path | Response |
| --- | --- | --- |
| GET | `/` | API welcome message |
| GET | `/health` | `{ "status": "ok" }` |
| GET | `/api/crawler/config` | Municipalities, seed URLs, default keywords and limits |
| POST | `/api/crawls` | Start a background crawl |
| GET | `/api/crawls` | Saved crawl summaries, newest first |
| GET | `/api/crawls/:id` | Status, options, page/match counts and errors |
| GET | `/api/crawls/:id/results` | `{ id, status, results: [...] }` |
| GET | `/api/crawls/:id/documents` | Archived document metadata |
| GET | `/api/crawls/:id/documents/:documentId/download` | Download an archived original |
| GET | `/api/crawls/:id/coverage` | All-33 coverage, collected source pages and missing/blocked municipalities |

Statuses are `running`, `completed`, `completed_with_errors`, `failed`, and
`interrupted`. `completed` means the configured queue, depth, or page budget
finished; it does not mean the whole municipality website was searched.
Robots exclusions are counted separately. Failed pages include their URL and
error message, and remaining municipalities continue after a site fails.

## Results and storage

Each matching page includes a stable source `id`, municipality ID/code/name,
URL, title, `publishedAt` when exposed in page metadata or a `time` element,
`crawledAt`, `matchedKeywords`, excerpts in `snippets`, and cleaned page `text`.
Text is capped at 50,000 characters, with `textTruncated` indicating truncation.
Publication dates are raw source values and may need review; crawl time is
recorded separately. Navigation, scripts and other common boilerplate are removed.

Results have `reviewStatus: "unreviewed"`: keyword hits are candidate sources,
not verified evidence of municipal AI adoption. They are not automatically
added to the Android app's assets, criteria, or index scores.

Jobs and partial results are saved after each page under `backend/data/crawls/`,
which Git ignores. They survive server restarts. A job running when the backend
stops becomes `interrupted` on startup; start a new job to crawl again. Request
queues are isolated per municipality/run, so repeat crawls fetch pages again.
The service is designed for one backend process with local disk storage.

Matching HTML pages are archived, along with linked PDF, Word, Excel,
PowerPoint, OpenDocument and RTF files. A document link qualifies when its URL
or label matches an AI keyword, or it appears on a matching page. Downloads
use a separate bounded queue after each site's HTML crawl. Originals live in
`data/crawls/<job-id>/documents/`; the JSON manifest records source/final URLs,
referring page, raw publication date when available, collection timestamp,
MIME type, byte count and SHA-256. Stored files are limited to 20 MiB each.
HTML snapshots count separately from `maxDocumentsPerMunicipality`.
Missing publication dates remain null. A referring page's date is stored as
`sourcePagePublishedAt`, separately from the document's own `publishedAt`.
Binary document contents are not yet
text-extracted; their AI relevance is inferred from the linking page or label.

## Municipalities and crawl scope

The configuration includes **all 33 Skåne municipalities**, with the same
four-digit codes used by the Android app. Official websites come from
[Skånes Kommuner's membership directory](https://skaneskommuner.se/skanes-kommuner/vara-medlemmar/)
(reviewed 2026-10-21). Edit
[`crawler/municipalities.js`](crawler/municipalities.js) to update website URLs,
allowed hosts or AI landing pages. Startup validates the registry against an
independent list of all 33 Skåne codes, preventing silent omissions/duplicates.

Use real municipal websites and AI/digitalisation landing pages where available.
Restart the server after changing the configuration. Malmö also starts at its
[official AI landing page](https://malmo.se/Sa-arbetar-vi-med.../IT-och-digitalisering/AI---artificiell-intelligens.html).

Starting with the configured seed pages, the crawler automatically follows links
to each municipal domain and its subdomains, including nested subdomains. For
example, `malmo.se` includes `pedagog.malmo.se` and `malmodelar.malmo.se`; no
individual subdomain entries are needed in `allowedHosts`. A configured `www`
host is treated as an alias of its bare domain. Subdomains are discovered from
page links and redirects; their names are not guessed. Unrelated domains such
as `notmalmo.se` or `malmo.se.example.org` are excluded. IP addresses remain
exact matches and custom ports remain restricted to the configured seed ports.
This scope applies to HTML, document downloads and redirects. Arbitrary URLs
cannot be submitted through the API.
AI-related links discovered on a page are queued first; links from pages without
AI keywords are also followed. Tracking parameters/fragments are removed and
duplicate URLs are skipped.

It uses [Crawlee's CheerioCrawler](https://crawlee.dev/js/api/cheerio-crawler/class/CheerioCrawler)
with a shared HTTP policy for `KommunKartanBot`, one request at a time, at least
two seconds between requests, a 30-request/minute crawler limit, two retries, and
a bounded queue. The shared policy covers HTML, robots.txt, binary downloads,
retries, and redirects, including across bare/`www` host aliases. It honors a
longer robots.txt `Crawl-delay`. Robots rules are cached separately per origin for
the run, so each discovered subdomain gets its own robots.txt check. Request
pacing is shared across the municipality's domain and subdomains.
If robots.txt cannot be verified, page access stops for that origin; a 404/410
robots response is treated as no rules. Disallowed URLs are counted separately.
Redirect destinations are checked against scope and robots before they are fetched.
Streamed responses are aborted above 20 MiB, including decompressed data.

## Failed and blocked pages

Transient network failures, HTTP 408/429 and 5xx responses get at most two
retries, with exponential backoff and `Retry-After` honored (seconds or HTTP
date). A long cooldown prevents early access even if the attempt times out.
Permanent HTTP failures such as 403/404 are not retried. Bot challenge pages
are recorded without treating them as collected content or attempting a bypass.
Errors include a category, URL, timestamp, HTTP status when available and attempt
count. Other municipalities continue when one site fails. Per-municipality
status distinguishes `blocked`, `failed`, `empty`, `completed`, and
`completed_with_errors`; a robots exclusion never counts as a collected page.

## Verify coverage of all 33 municipalities

```sh
# Small LIVE crawl: up to 3 HTML pages and 2 linked documents per municipality.
# Writes reports/latest-coverage.json and saves originals under data/crawls/.
npm run audit:collection

# Recheck a saved run without accessing municipality websites.
npm run verify:coverage -- <job-id>
```

`verify:coverage` uses the latest saved job when no ID is supplied. It exits `1`
unless every configured municipality has at least one recorded successful HTML
page. A run limited to a subset therefore cannot claim all-33 coverage.
Coverage includes source URLs and crawl timestamps; AI matches and archived
documents are separate counts. Zero matches do not prove a municipality has no
AI projects. Blocked, failed, interrupted, and unrequested sites remain visible.
Older jobs without per-page observations are reported as unverified.

The seven ticket branches are stacked in order AP-70 through AP-76. Each adds
its own ticket's changes on top of the preceding feature branch; review and
merge in that order. No main-branch push or pull is part of this workflow.

This version extracts **server-rendered HTML** and downloads linked documents.
It does not execute page JavaScript, text-extract PDF/Office documents, crawl login areas, discover unlinked
pages, or guarantee exhaustive coverage. Municipal policy documents often use
PDFs; those require a separate document extraction step. A low page budget can
miss relevant pages even when they exist.

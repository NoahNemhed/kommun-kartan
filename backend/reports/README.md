# Collection verification

`latest-coverage.json` records the live audit on **2026-10-21**, using the official
33-municipality registry. The run collected **83 HTML pages from 31 municipalities**,
found AI keyword matches in **3 municipalities**, and archived **5 files**
(HTML snapshots and linked documents).

**All-33 collection is not yet verified.** Höör and Staffanstorp returned HTTP
503 for `robots.txt`, so their pages were not accessed. Höör also returned
`Retry-After: 3600` during a later robots-only check. Re-run after those sites
allow verification; do not treat these failures as evidence of no AI activity.

This was a small audit with at most 3 HTML requests, depth 1 and 2 binary
documents per municipality. It verifies working collection and access, not
exhaustive AI-source discovery. The JSON contains the actual successful source
URLs, timestamps, per-municipality counts and failures. No synthetic test
observations are included.

Originals and job manifests are retained locally under the Git-ignored
`backend/data/crawls/9d1612e0-a468-4149-9100-9db4a92df0a1/` directory and the
adjacent `.json` manifest. They are not bundled with this report.

Run `npm run audit:collection` from `backend` to repeat the live audit and replace
the JSON report. Run `npm run verify:coverage -- <job-id>` to verify local saved
results without network access. Incomplete coverage deliberately exits `1`.

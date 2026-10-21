# Collection verification

Coverage reports are generated locally and are not checked into Git.

Run `npm run audit:collection` from `backend` to create a new live audit and
write `latest-coverage.json`. Originals and job manifests are saved locally
under the Git-ignored `backend/data/crawls/` directory.

Run `npm run verify:coverage -- <job-id>` to verify local saved results without
network access. Incomplete coverage deliberately exits `1`.

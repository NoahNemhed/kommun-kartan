// JSON views are shared by the HTTP API and command-line service consumers.
export function crawlSummary(job) {
  const { results, documents, pages, pdfs, ...rest } = job;
  return { ...rest, resultCount: results.length, documentCount: documents?.length ?? 0, pdfCount: pdfs?.length ?? 0 };
}

export function startedCrawlView(job) {
  const statusUrl = `/api/crawls/${job.id}`;
  return { ...job, statusUrl, resultsUrl: `${statusUrl}/results` };
}

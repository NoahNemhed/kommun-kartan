// JSON views are shared by the HTTP API and command-line service consumers.
export function crawlSummary(job) {
  const { results, documents, pages, pdfs, ...rest } = job;
  // Summaries read without records (Firestore) carry stored counts instead.
  return { ...rest, resultCount: results?.length ?? rest.resultCount ?? 0,
    documentCount: documents?.length ?? rest.documentCount ?? 0, pdfCount: pdfs?.length ?? rest.pdfCount ?? 0 };
}

export function startedCrawlView(job) {
  const statusUrl = `/api/crawls/${job.id}`;
  return { ...job, statusUrl, resultsUrl: `${statusUrl}/results` };
}

// JSON views used by the services and command-line scripts.
export function crawlSummary(job) {
  const { results, documents, pages, pdfs, ...rest } = job;
  // Summaries read without records (Firestore) carry stored counts instead.
  return { ...rest, resultCount: results?.length ?? rest.resultCount ?? 0,
    documentCount: documents?.length ?? rest.documentCount ?? 0, pdfCount: pdfs?.length ?? rest.pdfCount ?? 0 };
}

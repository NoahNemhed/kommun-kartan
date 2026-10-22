// JSON views used by the services and command-line scripts.
// `released` counts the records a running job has saved and dropped from memory.
export function crawlSummary(job, released = { results: 0, pdfs: 0 }) {
  const { results, documents, pages, pdfs, ...rest } = job;
  // Summaries read without records (Firestore) carry stored counts instead.
  return { ...rest, resultCount: results ? results.length + released.results : rest.resultCount ?? 0,
    documentCount: documents?.length ?? rest.documentCount ?? 0, pdfCount: pdfs ? pdfs.length + released.pdfs : rest.pdfCount ?? 0 };
}

export function buildCoverageReport(job, municipalities) {
  const rows = municipalities.map((municipality) => {
    const progress = job.municipalities?.find(({ municipalityCode }) => municipalityCode === municipality.municipalityCode);
    const pages = (job.pages ?? []).filter(({ municipalityCode }) => municipalityCode === municipality.municipalityCode);
    const matches = job.results.filter(({ municipalityCode }) => municipalityCode === municipality.municipalityCode);
    const documents = (job.documents ?? []).filter(({ municipalityCode }) => municipalityCode === municipality.municipalityCode);
    const collected = pages.length > 0;
    return {
      id: municipality.id,
      municipalityCode: municipality.municipalityCode,
      name: municipality.name,
      websiteUrl: municipality.websiteUrl,
      requested: job.options.municipalityIds.includes(municipality.id),
      collected,
      status: collected ? (matches.length ? 'collected' : 'collected_no_ai_matches')
        : progress?.status === 'completed' || progress?.status === 'completed_with_errors' ? 'unverified'
          : progress?.status ?? 'not_requested',
      // Firestore keeps a sample of page URLs; progress has the full count.
      pagesCollected: Math.max(pages.length, progress?.pagesCrawled ?? 0),
      aiMatches: matches.length,
      archivedDocuments: documents.length,
      errors: job.errors.filter(({ municipalityId }) => municipalityId === municipality.id),
      sourcePages: pages.map(({ url, crawledAt }) => ({ url, crawledAt })),
    };
  });
  const missing = rows.filter(({ collected }) => !collected).map(({ id, name, status }) => ({ id, name, status }));
  return {
    jobId: job.id,
    jobStatus: job.status,
    generatedAt: new Date().toISOString(),
    expectedCount: municipalities.length,
    requestedCount: rows.filter(({ requested }) => requested).length,
    collectedCount: rows.filter(({ collected }) => collected).length,
    municipalitiesWithAiMatches: rows.filter(({ aiMatches }) => aiMatches > 0).length,
    municipalitiesWithArchivedDocuments: rows.filter(({ archivedDocuments }) => archivedDocuments > 0).length,
    allMunicipalitiesCollected: missing.length === 0,
    missingMunicipalities: missing,
    municipalities: rows,
  };
}

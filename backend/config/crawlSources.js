// Non-municipal sources crawled alongside the municipalities. None are crawled
// at the moment (Sveriges dataportal was removed); support stays so records
// from earlier crawls remain readable.
export const externalSources = [];

export function sourceMetadata(source) {
  return source.type === 'external' ? {
    sourceId: source.id, sourceName: source.name, sourceType: 'external',
  } : {
    municipalityId: source.id, municipalityCode: source.municipalityCode, municipalityName: source.name,
  };
}

// Preserve existing municipal IDs while keeping external sources in their own namespace.
export const sourceKey = (source) => source.type === 'external' ? `external:${source.id}` : source.municipalityCode;
export const recordSourceId = (record) => record.municipalityId ?? record.sourceId;

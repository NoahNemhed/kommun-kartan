export const externalSources = [{
  id: 'dataportal',
  type: 'external',
  name: 'Sveriges dataportal',
  websiteUrl: 'https://www.dataportal.se/',
  allowedHosts: ['dataportal.se', 'www.dataportal.se'],
  startUrls: ['https://www.dataportal.se/'],
}];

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

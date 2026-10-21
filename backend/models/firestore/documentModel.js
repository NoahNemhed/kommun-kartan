import { ApiError } from '../../errors/ApiError.js';
import { documentMetadata } from '../documentModel.js';

// Firestore mode keeps no original files: records keep the source URL and
// SHA-256, so an original can be fetched again and verified.
export function createMetadataDocumentModel() {
  return {
    async store(_jobId, municipality, source) {
      const { metadata: { filename, ...metadata } } = documentMetadata(municipality, source);
      return { ...metadata, archived: false };
    },
    async findFile() {
      throw new ApiError(404, 'Original files are not archived when crawl data is stored in Firestore.');
    },
  };
}

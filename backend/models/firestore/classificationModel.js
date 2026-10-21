import { ApiError } from '../../errors/ApiError.js';

const municipalityIdPattern = /^[a-z0-9-]+$/;

// classifications/{municipalityId}: the latest classification per municipality.
export function createFirestoreClassificationModel({ db }) {
  const classifications = db.collection('classifications');
  return {
    async save(record) {
      if (!municipalityIdPattern.test(record.municipalityId)) throw new Error(`Invalid municipality ID: ${record.municipalityId}`);
      await classifications.doc(record.municipalityId).set(JSON.parse(JSON.stringify(record)));
    },
    async findById(id) {
      if (!municipalityIdPattern.test(id)) throw new ApiError(404, 'Classification not found.');
      const snapshot = await classifications.doc(id).get();
      if (!snapshot.exists) throw new ApiError(404, 'Classification not found.');
      return snapshot.data();
    },
    async list() {
      return (await classifications.get()).docs.map((entry) => entry.data());
    },
  };
}

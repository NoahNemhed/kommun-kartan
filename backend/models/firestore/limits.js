// Firestore documents are limited to 1 MiB. Serialized JSON is larger than
// Firestore's own size count, so measuring it leaves a margin.
export const byteSize = (value) => Buffer.byteLength(JSON.stringify(value) ?? '');

// The leading entries of `list` that fit in `maxBytes`.
export function fitList(list = [], maxBytes) {
  const kept = [];
  let bytes = 0;
  for (const entry of list) {
    bytes += byteSize(entry) + 1;
    if (bytes > maxBytes) break;
    kept.push(entry);
  }
  return kept;
}

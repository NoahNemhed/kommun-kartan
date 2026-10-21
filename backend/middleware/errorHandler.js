import { ApiError } from '../errors/ApiError.js';

export function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof ApiError) return res.status(error.status).json({ error: error.message });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON request body.' });
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request body exceeds 32 KB.' });
  console.error(error);
  res.status(500).json({ error: 'An internal server error occurred.' });
}

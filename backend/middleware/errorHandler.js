import { ApiError } from '../errors/ApiError.js';

export function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof ApiError) return res.status(error.status).json({ error: error.message });
  console.error(error);
  res.status(500).json({ error: 'An internal server error occurred.' });
}

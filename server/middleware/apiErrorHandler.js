const exposedClientStatuses = new Set([400, 401, 403, 404, 409, 413]);

export function apiErrorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  console.error('Unhandled API error:', error);
  const status = error.type === 'entity.parse.failed'
    ? 400
    : exposedClientStatuses.has(error.status) ? error.status : 500;
  const message = status === 400
    ? 'Invalid JSON request body.'
    : status === 413
      ? 'Request body is too large.'
      : 'Unexpected server error. Please try again.';

  res.status(status).json({ error: message });
}

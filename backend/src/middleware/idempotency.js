/**
 * Idempotency middleware
 *
 * Clients pass an "Idempotency-Key" header on mutating requests.
 * The key is stored with the request's result so that a retry
 * with the same key returns the cached response instead of
 * re-executing the operation.
 *
 * For simplicity this implementation uses an in-process Map with a
 * 24-hour TTL. In production this should be backed by Redis.
 */

const cache = new Map(); // key -> { statusCode, body, expiresAt }
const TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

// Periodically clean expired entries to prevent memory leak
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of cache.entries()) {
    if (value.expiresAt < now) cache.delete(key);
  }
}, 60 * 60 * 1000); // every hour

const idempotency = (req, res, next) => {
  const idempotencyKey = req.headers['idempotency-key'];

  if (!idempotencyKey) return next();

  // Attach key to request for downstream use (e.g. saving in Transaction/Booking)
  req.idempotencyKey = idempotencyKey;

  const cached = cache.get(idempotencyKey);
  if (cached && cached.expiresAt > Date.now()) {
    // Return the previously stored response
    return res.status(cached.statusCode).json(cached.body);
  }

  // Intercept res.json to cache the response
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode < 500) {
      cache.set(idempotencyKey, {
        statusCode: res.statusCode,
        body,
        expiresAt: Date.now() + TTL_MS,
      });
    }
    return originalJson(body);
  };

  next();
};

module.exports = { idempotency };

const crypto = require('crypto');

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function cronAuthMiddleware(req, res, next) {
  const expectedSecret = process.env.CRON_SECRET;
  if (!expectedSecret) {
    return res.status(500).json({ error: 'CRON_SECRET is not configured in .env' });
  }

  const providedSecret = req.headers['x-cron-secret'];
  if (!providedSecret || typeof providedSecret !== 'string') {
    return res.status(401).json({ error: 'Missing x-cron-secret header' });
  }

  if (!safeEqual(providedSecret, expectedSecret)) {
    return res.status(403).json({ error: 'Invalid x-cron-secret header' });
  }

  return next();
}

module.exports = cronAuthMiddleware;

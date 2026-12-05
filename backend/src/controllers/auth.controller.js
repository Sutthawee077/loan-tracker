const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const lineService = require('../services/line.service');

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function getConfig(req, res) {
  return res.json({
    demoMode: db.isDemoMode(),
    lineConfigured: lineService.isLineConfigured(),
    timezone: 'Asia/Bangkok',
  });
}

const MAX_FAILED_ATTEMPTS = 8;
const WINDOW_MS = 15 * 60 * 1000;
const LOCKOUT_MS = 15 * 60 * 1000;
const pinAttemptsByIp = new Map();

function getClientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function resetPinRateLimit() {
  pinAttemptsByIp.clear();
}

function checkRateLimit(ip, now = Date.now()) {
  const entry = pinAttemptsByIp.get(ip);
  if (!entry) return { locked: false };
  if (entry.lockedUntil && entry.lockedUntil > now) {
    const minutesLeft = Math.max(1, Math.ceil((entry.lockedUntil - now) / 60000));
    return { locked: true, minutesLeft };
  }
  if (now - entry.windowStart > WINDOW_MS) {
    pinAttemptsByIp.delete(ip);
  }
  return { locked: false };
}

function recordFailedAttempt(ip, now = Date.now()) {
  const current = pinAttemptsByIp.get(ip);
  if (!current || now - current.windowStart > WINDOW_MS || (current.lockedUntil && current.lockedUntil <= now)) {
    pinAttemptsByIp.set(ip, { count: 1, windowStart: now, lockedUntil: 0 });
    return;
  }
  const nextCount = current.count + 1;
  current.count = nextCount;
  if (nextCount >= MAX_FAILED_ATTEMPTS) {
    current.lockedUntil = now + LOCKOUT_MS;
  }
}

function verifyPin(req, res) {
  const expectedPin = process.env.APP_PIN;
  const jwtSecret = process.env.JWT_SECRET;

  if (!expectedPin || !jwtSecret) {
    return res.status(500).json({
      error: 'ระบบยังไม่ได้ตั้งค่า APP_PIN หรือ JWT_SECRET ในไฟล์ .env',
    });
  }

  const clientIp = getClientIp(req);
  const limitStatus = checkRateLimit(clientIp);
  if (limitStatus.locked) {
    return res.status(429).json({
      error: `กรอกรหัส PIN ผิดเกินกำหนด กรุณารอ ${limitStatus.minutesLeft} นาทีแล้วลองใหม่อีกครั้ง`,
    });
  }

  const pin = req.body && req.body.pin !== undefined ? String(req.body.pin).trim() : '';
  if (!pin) {
    return res.status(400).json({ error: 'กรุณากรอกรหัส PIN' });
  }

  if (!safeEqual(pin, expectedPin)) {
    recordFailedAttempt(clientIp);
    const afterStatus = checkRateLimit(clientIp);
    if (afterStatus.locked) {
      return res.status(429).json({
        error: `กรอกรหัส PIN ผิดเกินกำหนด กรุณารอ ${afterStatus.minutesLeft} นาทีแล้วลองใหม่อีกครั้ง`,
      });
    }
    return res.status(401).json({ error: 'รหัส PIN ไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง' });
  }

  pinAttemptsByIp.delete(clientIp);

  const expiresIn = process.env.JWT_EXPIRES_IN || '12h';
  const token = jwt.sign({ role: 'lender', scope: 'loan-tracker' }, jwtSecret, {
    expiresIn,
  });

  return res.json({
    token,
    expiresIn,
    demoMode: db.isDemoMode(),
    lineConfigured: lineService.isLineConfigured(),
  });
}

function getSession(req, res) {
  return res.json({
    authenticated: true,
    demoMode: db.isDemoMode(),
    lineConfigured: lineService.isLineConfigured(),
    timezone: 'Asia/Bangkok',
  });
}

module.exports = {
  getConfig,
  verifyPin,
  getSession,
  resetPinRateLimit,
};

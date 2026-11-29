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

function verifyPin(req, res) {
  const expectedPin = process.env.APP_PIN;
  const jwtSecret = process.env.JWT_SECRET;

  if (!expectedPin || !jwtSecret) {
    return res.status(500).json({
      error: 'ระบบยังไม่ได้ตั้งค่า APP_PIN หรือ JWT_SECRET ในไฟล์ .env',
    });
  }

  const pin = req.body && req.body.pin !== undefined ? String(req.body.pin).trim() : '';
  if (!pin) {
    return res.status(400).json({ error: 'กรุณากรอกรหัส PIN' });
  }

  if (!safeEqual(pin, expectedPin)) {
    return res.status(401).json({ error: 'รหัส PIN ไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง' });
  }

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
};

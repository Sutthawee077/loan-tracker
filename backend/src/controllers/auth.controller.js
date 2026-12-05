const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} = require('@simplewebauthn/server');
const db = require('../config/db');
const lineService = require('../services/line.service');

function resolveRpConfig(req) {
  const envOrigin = (process.env.WEBAUTHN_ORIGIN || '').trim();
  const headerOrigin =
    typeof req.headers?.origin === 'string' ? req.headers.origin.trim() : '';
  const protoHeader = req.headers?.['x-forwarded-proto'];
  const proto =
    typeof protoHeader === 'string' && protoHeader.trim()
      ? protoHeader.split(',')[0].trim()
      : req.protocol || 'http';
  const hostHeader = req.headers?.['x-forwarded-host'] || req.headers?.host || 'localhost';
  const host = String(hostHeader).split(',')[0].trim();

  const expectedOrigin = envOrigin
    ? envOrigin.split(',').map((s) => s.trim()).filter(Boolean)
    : headerOrigin || `${proto}://${host}`;
  const primaryOrigin = Array.isArray(expectedOrigin) ? expectedOrigin[0] : expectedOrigin;

  let derivedRpId = 'localhost';
  try {
    derivedRpId = new URL(primaryOrigin).hostname;
  } catch {
    derivedRpId = host.split(':')[0] || 'localhost';
  }
  const rpID = (process.env.WEBAUTHN_RP_ID || '').trim() || derivedRpId;

  return {
    rpName: 'สมุดคุมเงินกู้',
    rpID,
    expectedOrigin,
  };
}

function toPublicPasskey(row) {
  return {
    credential_id: row.credential_id,
    device_name: row.device_name,
    created_at: row.created_at,
    last_used_at: row.last_used_at,
  };
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

async function getConfig(req, res, next) {
  try {
    const passkeys = await db.listPasskeys();
    return res.json({
      demoMode: db.isDemoMode(),
      lineConfigured: lineService.isLineConfigured(),
      timezone: 'Asia/Bangkok',
      passkeyCount: passkeys.length,
      hasPasskey: passkeys.length > 0,
    });
  } catch (err) {
    return next(err);
  }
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

async function listPasskeys(req, res, next) {
  try {
    const list = await db.listPasskeys();
    return res.json({ passkeys: list.map(toPublicPasskey) });
  } catch (err) {
    return next(err);
  }
}

async function getPasskeyRegisterOptions(req, res, next) {
  try {
    const { rpName, rpID } = resolveRpConfig(req);
    const existing = await db.listPasskeys();

    const options = await generateRegistrationOptions({
      rpName,
      rpID,
      userID: new TextEncoder().encode('lender-owner'),
      userName: 'เจ้าของสมุดคุมเงินกู้',
      userDisplayName: 'เจ้าของสมุดคุมเงินกู้',
      attestationType: 'none',
      excludeCredentials: existing.map((cred) => ({
        id: cred.credential_id,
        ...(cred.transports?.length ? { transports: cred.transports } : {}),
      })),
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'required',
        authenticatorAttachment: 'platform',
      },
    });

    const challengeId = await db.saveWebAuthnChallenge(options.challenge, 'register');
    return res.json({ challengeId, options });
  } catch (err) {
    return next(err);
  }
}

async function verifyPasskeyRegister(req, res, next) {
  try {
    const { challengeId, response, deviceName } = req.body || {};
    if (!challengeId || !response) {
      return res.status(400).json({ error: 'ข้อมูลการลงทะเบียนไม่ครบถ้วน' });
    }

    const expectedChallenge = await db.consumeWebAuthnChallenge(challengeId, 'register');
    if (!expectedChallenge) {
      return res.status(400).json({ error: 'คำขอหมดอายุแล้ว กรุณากดเพิ่มสแกนหน้าใหม่อีกครั้ง' });
    }

    const { rpID, expectedOrigin } = resolveRpConfig(req);
    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response,
        expectedChallenge,
        expectedOrigin,
        expectedRPID: rpID,
        requireUserVerification: true,
      });
    } catch {
      return res.status(400).json({ error: 'ไม่สามารถยืนยันข้อมูลสแกนหน้า / ลายนิ้วมือได้' });
    }

    if (!verification.verified || !verification.registrationInfo) {
      return res.status(400).json({ error: 'การลงทะเบียนสแกนหน้า / ลายนิ้วมือไม่สำเร็จ' });
    }

    const { credential } = verification.registrationInfo;
    const saved = await db.savePasskey({
      credential_id: credential.id,
      public_key: Buffer.from(credential.publicKey).toString('base64url'),
      counter: Number(credential.counter || 0),
      transports: credential.transports || response?.response?.transports || [],
      device_name: typeof deviceName === 'string' && deviceName.trim() ? deviceName.trim() : 'อุปกรณ์นี้',
    });
    const list = await db.listPasskeys();

    return res.json({
      verified: true,
      passkey: toPublicPasskey(saved),
      passkeys: list.map(toPublicPasskey),
    });
  } catch (err) {
    return next(err);
  }
}

async function removePasskey(req, res, next) {
  try {
    const deleted = await db.deletePasskey(req.params.credentialId);
    if (!deleted) {
      return res.status(404).json({ error: 'ไม่พบอุปกรณ์ที่ต้องการลบ' });
    }
    const list = await db.listPasskeys();
    return res.json({
      deleted: true,
      passkeys: list.map(toPublicPasskey),
    });
  } catch (err) {
    return next(err);
  }
}

async function getPasskeyLoginOptions(req, res, next) {
  try {
    const existing = await db.listPasskeys();
    if (existing.length === 0) {
      return res.status(400).json({
        error: 'ยังไม่ได้ตั้งค่าสแกนหน้า / ลายนิ้วมือ กรุณากรอกรหัส PIN เพื่อตั้งค่าก่อน',
      });
    }

    const { rpID } = resolveRpConfig(req);
    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: existing.map((cred) => ({
        id: cred.credential_id,
        ...(cred.transports?.length ? { transports: cred.transports } : {}),
      })),
      userVerification: 'required',
    });

    const challengeId = await db.saveWebAuthnChallenge(options.challenge, 'authenticate');
    return res.json({ challengeId, options });
  } catch (err) {
    return next(err);
  }
}

async function verifyPasskeyLogin(req, res, next) {
  try {
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      return res.status(500).json({
        error: 'ระบบยังไม่ได้ตั้งค่า JWT_SECRET ในไฟล์ .env',
      });
    }

    const { challengeId, response } = req.body || {};
    if (!challengeId || !response || !response.id) {
      return res.status(400).json({ error: 'ข้อมูลยืนยันตัวตนไม่ครบถ้วน' });
    }

    const expectedChallenge = await db.consumeWebAuthnChallenge(challengeId, 'authenticate');
    if (!expectedChallenge) {
      return res.status(400).json({ error: 'คำขอหมดอายุแล้ว กรุณากดสแกนใหม่อีกครั้ง' });
    }

    const saved = await db.findPasskeyById(response.id);
    if (!saved) {
      return res.status(401).json({
        error: 'ไม่พบข้อมูลสแกนหน้าของอุปกรณ์นี้ กรุณาใช้รหัส PIN เพื่อตั้งค่าใหม่',
      });
    }

    const { rpID, expectedOrigin } = resolveRpConfig(req);
    let verification;
    try {
      verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge,
        expectedOrigin,
        expectedRPID: rpID,
        credential: {
          id: saved.credential_id,
          publicKey: new Uint8Array(Buffer.from(saved.public_key, 'base64url')),
          counter: Number(saved.counter || 0),
          transports: saved.transports || [],
        },
        requireUserVerification: true,
      });
    } catch {
      return res.status(401).json({ error: 'ไม่สามารถยืนยันสแกนหน้า / ลายนิ้วมือได้' });
    }

    if (!verification.verified) {
      return res.status(401).json({ error: 'ยืนยันสแกนหน้า / ลายนิ้วมือไม่สำเร็จ' });
    }

    await db.updatePasskeyCounter(
      saved.credential_id,
      verification.authenticationInfo.newCounter
    );

    const expiresIn = process.env.JWT_EXPIRES_IN || '12h';
    const token = jwt.sign(
      { role: 'lender', scope: 'loan-tracker', authMethod: 'passkey' },
      jwtSecret,
      { expiresIn }
    );

    return res.json({
      token,
      expiresIn,
      demoMode: db.isDemoMode(),
      lineConfigured: lineService.isLineConfigured(),
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getConfig,
  verifyPin,
  getSession,
  resetPinRateLimit,
  listPasskeys,
  getPasskeyRegisterOptions,
  verifyPasskeyRegister,
  removePasskey,
  getPasskeyLoginOptions,
  verifyPasskeyLogin,
};

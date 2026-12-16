/* Password hashing, phone normalization, and stateless HMAC token helpers */

const crypto = require('crypto');

let fallbackSecret = null;
let warnedMissingSecret = false;

function getAuthSecret() {
  const configured = process.env.AUTH_SECRET && process.env.AUTH_SECRET.trim();
  if (configured) {
    return configured;
  }

  if (!fallbackSecret) {
    fallbackSecret = crypto.randomBytes(32).toString('hex');
  }

  if (process.env.NODE_ENV === 'production' && !warnedMissingSecret) {
    warnedMissingSecret = true;
    console.warn(
      'WARNING: AUTH_SECRET is not set. Using an ephemeral secret; sessions will reset on restart.'
    );
  }

  return fallbackSecret;
}

function normalizePhone(rawPhone) {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return salt + ':' + hash;
}

function verifyPassword(password, storedHash) {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, key] = parts;
  const hashBuffer = crypto.scryptSync(password, salt, 64);
  const keyBuffer = Buffer.from(key, 'hex');
  if (hashBuffer.length !== keyBuffer.length) return false;
  return crypto.timingSafeEqual(hashBuffer, keyBuffer);
}

function signToken(payload, ttlSeconds = 7 * 24 * 60 * 60) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({
      ...payload,
      iat: now,
      exp: now + ttlSeconds,
    })
  ).toString('base64url');

  const data = header + '.' + body;
  const signature = crypto
    .createHmac('sha256', getAuthSecret())
    .update(data)
    .digest('base64url');

  return data + '.' + signature;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [header, body, sig] = parts;
  const data = header + '.' + body;
  const expectedSig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(data)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload || typeof payload.exp !== 'number') return null;
    if (Math.floor(Date.now() / 1000) >= payload.exp) return null;
    return payload;
  } catch (err) {
    return null;
  }
}

module.exports = {
  normalizePhone,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
};

const crypto = require('crypto');
const jwt = require('jsonwebtoken');

function getSecrets() {
  const { JWT_ACCESS_SECRET, JWT_REFRESH_SECRET } = process.env;

  if (!JWT_ACCESS_SECRET || JWT_ACCESS_SECRET.length < 32
    || !JWT_REFRESH_SECRET || JWT_REFRESH_SECRET.length < 32) {
    const error = new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must each be at least 32 characters');
    error.statusCode = 503;
    throw error;
  }

  if (JWT_ACCESS_SECRET === JWT_REFRESH_SECRET) {
    const error = new Error('JWT access and refresh secrets must be different');
    error.statusCode = 503;
    throw error;
  }

  return { JWT_ACCESS_SECRET, JWT_REFRESH_SECRET };
}

function signAccessToken(userId, sessionId) {
  const { JWT_ACCESS_SECRET } = getSecrets();

  return jwt.sign(
    { type: 'access', sid: sessionId },
    JWT_ACCESS_SECRET,
    {
      subject: String(userId),
      expiresIn: process.env.ACCESS_TOKEN_TTL || '15m'
    }
  );
}

function signRefreshToken(userId, sessionId) {
  const { JWT_REFRESH_SECRET } = getSecrets();

  return jwt.sign(
    { type: 'refresh', sid: String(sessionId) },
    JWT_REFRESH_SECRET,
    {
      subject: String(userId),
      jwtid: crypto.randomUUID(),
      expiresIn: process.env.REFRESH_TOKEN_TTL || '30d'
    }
  );
}

function verifyAccessToken(token) {
  const { JWT_ACCESS_SECRET } = getSecrets();
  return jwt.verify(token, JWT_ACCESS_SECRET);
}

function verifyRefreshToken(token) {
  const { JWT_REFRESH_SECRET } = getSecrets();
  return jwt.verify(token, JWT_REFRESH_SECRET);
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function getRefreshTokenExpiry(token) {
  const payload = jwt.decode(token);

  if (!payload || typeof payload.exp !== 'number') {
    throw new Error('Generated refresh token has no expiration');
  }

  return new Date(payload.exp * 1000);
}

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashToken,
  getRefreshTokenExpiry
};

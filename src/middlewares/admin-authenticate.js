const jwt = require('jsonwebtoken');

function getAdminSecret() {
  const secret = process.env.ADMIN_JWT_SECRET;

  if (!secret || secret.length < 32) {
    const error = new Error('ADMIN_JWT_SECRET must be set to a random value of at least 32 characters');
    error.statusCode = 503;
    throw error;
  }

  return secret;
}

function authenticateAdmin(req, _res, next) {
  const authorization = req.get('authorization');

  if (!authorization || !authorization.startsWith('Bearer ')) {
    const error = new Error('Admin authentication required');
    error.statusCode = 401;
    return next(error);
  }

  try {
    const payload = jwt.verify(authorization.slice(7).trim(), getAdminSecret());

    if (payload.type !== 'admin' || !payload.sub) {
      const error = new Error('Invalid admin token');
      error.statusCode = 401;
      return next(error);
    }

    req.admin = { email: payload.sub };
    return next();
  } catch (error) {
    if (error.statusCode) return next(error);
    const unauthorized = new Error('Invalid or expired admin token');
    unauthorized.statusCode = 401;
    return next(unauthorized);
  }
}

module.exports = { authenticateAdmin, getAdminSecret };

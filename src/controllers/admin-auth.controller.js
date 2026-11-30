const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { getAdminSecret } = require('../middlewares/admin-authenticate');

function constantTimeEquals(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  return leftBuffer.length === rightBuffer.length
    && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function login(req, res, next) {
  const body = req.body || {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const configuredEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const configuredPassword = process.env.ADMIN_PASSWORD || '';

  if (!configuredEmail || !configuredPassword) {
    const error = new Error('Configure ADMIN_EMAIL and ADMIN_PASSWORD before using the admin panel');
    error.statusCode = 503;
    return next(error);
  }

  if (!email || !password
    || !constantTimeEquals(email, configuredEmail)
    || !constantTimeEquals(password, configuredPassword)) {
    const error = new Error('Invalid admin email or password');
    error.statusCode = 401;
    return next(error);
  }

  try {
    const token = jwt.sign(
      { type: 'admin' },
      getAdminSecret(),
      { subject: configuredEmail, expiresIn: '8h' }
    );

    return res.json({
      success: true,
      data: {
        token,
        admin: { email: configuredEmail }
      }
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { login };

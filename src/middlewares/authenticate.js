const RestaurantUser = require('../models/restaurant-user.model');
const { verifyAccessToken } = require('../utils/auth-tokens');

async function authenticate(req, _res, next) {
  const authorization = req.get('authorization');

  if (!authorization || !authorization.startsWith('Bearer ')) {
    return resUnauthorized(next, 'Authentication required');
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    return resUnauthorized(next, 'Authentication required');
  }

  try {
    const payload = verifyAccessToken(token);

    if (payload.type !== 'access' || !payload.sub || !payload.sid) {
      return resUnauthorized(next, 'Invalid access token');
    }

    const user = await RestaurantUser.findOne({
      _id: payload.sub,
      account_status: 'active',
      is_verified: true,
      sessions: {
        $elemMatch: {
          _id: payload.sid,
          expiresAt: { $gt: new Date() }
        }
      }
    }).select('_id');

    if (!user) {
      return resUnauthorized(next, 'Session has expired or been revoked');
    }

    req.auth = { userId: payload.sub, sessionId: String(payload.sid) };
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return resUnauthorized(next, 'Invalid or expired access token');
    }

    return next(error);
  }
}

function resUnauthorized(next, message) {
  const error = new Error(message);
  error.statusCode = 401;
  return next(error);
}

module.exports = authenticate;

const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const mongoose = require('mongoose');
const RestaurantUser = require('../models/restaurant-user.model');
const { sendOtpEmail } = require('../config/email');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  getRefreshTokenExpiry
} = require('../utils/auth-tokens');
const {
  uploadProfileImage: uploadHostedProfileImage,
  deleteProfileImage: deleteHostedProfileImage
} = require('../services/image-storage');

const OTP_LIFETIME_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function publicUser(user) {
  return {
    id: String(user._id),
    restaurant_name: user.restaurant_name,
    description: user.description,
    address: user.address,
    latitude: user.latitude,
    longitude: user.longitude,
    opening_time: user.opening_time,
    closing_time: user.closing_time,
    is_open: user.is_open,
    email: user.email,
    role: user.role,
    account_status: user.account_status,
    is_verified: user.is_verified,
    profile_image: user.profile_image,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

async function removePreviousProfileImage(url, fileId) {
  if (fileId) {
    await deleteHostedProfileImage(fileId);
    return;
  }
  if (!url || !url.startsWith('/uploads/profiles/')) return;

  const filename = path.basename(url);
  try {
    await fs.unlink(path.join(__dirname, '../../uploads/profiles', filename));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function setRefreshCookie(res, token) {
  res.cookie('refreshToken', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api',
    expires: getRefreshTokenExpiry(token)
  });
}

function clearRefreshCookie(res) {
  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api'
  });
}

function readCookie(req, name) {
  const cookieHeader = req.get('cookie') || '';
  const item = cookieHeader.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));

  if (!item) return null;

  try {
    return decodeURIComponent(item.slice(name.length + 1));
  } catch {
    return null;
  }
}

function getRefreshToken(req) {
  const bodyToken = req.body && req.body.refreshToken;
  return typeof bodyToken === 'string' && bodyToken.trim()
    ? bodyToken.trim()
    : readCookie(req, 'refreshToken');
}

async function createOtp() {
  const otp = crypto.randomInt(100000, 1000000).toString();
  return { otp, hash: await bcrypt.hash(otp, 10) };
}

async function issueOtp(user, purpose) {
  const { otp, hash } = await createOtp();
  const fieldPrefix = purpose === 'email verification' ? 'verification' : 'passwordReset';

  user[`${fieldPrefix}OtpHash`] = hash;
  user[`${fieldPrefix}OtpExpiresAt`] = new Date(Date.now() + OTP_LIFETIME_MS);
  user[`${fieldPrefix}OtpAttempts`] = 0;
  await user.save();

  await sendOtpEmail({
    to: user.email,
    subject: purpose === 'email verification' ? 'Verify your restaurant account' : 'Reset your password',
    purpose,
    otp
  });
}

async function checkOtp(user, purpose, otp) {
  const fieldPrefix = purpose === 'email verification' ? 'verification' : 'passwordReset';
  const hashField = `${fieldPrefix}OtpHash`;
  const expiresField = `${fieldPrefix}OtpExpiresAt`;
  const attemptsField = `${fieldPrefix}OtpAttempts`;
  const expiresAt = user[expiresField];

  if (!user[hashField] || !expiresAt || expiresAt <= new Date()
    || user[attemptsField] >= MAX_OTP_ATTEMPTS) {
    return false;
  }

  const matches = await bcrypt.compare(otp, user[hashField]);
  if (!matches) {
    user[attemptsField] += 1;
    await user.save();
    return false;
  }

  return true;
}

function clearOtp(user, purpose) {
  const fieldPrefix = purpose === 'email verification' ? 'verification' : 'passwordReset';
  user[`${fieldPrefix}OtpHash`] = undefined;
  user[`${fieldPrefix}OtpExpiresAt`] = undefined;
  user[`${fieldPrefix}OtpAttempts`] = 0;
}

async function register(req, res) {
  const body = req.body || {};
  const email = normalizeEmail(body.email);
  const restaurantName = typeof body.restaurant_name === 'string'
    ? body.restaurant_name.trim()
    : '';
  const password = body.password;

  if (!restaurantName || !email || !password) {
    throw httpError(400, 'restaurant_name, email, and password are required');
  }

  if (!validateEmail(email)) {
    throw httpError(400, 'Enter a valid email address');
  }

  if (typeof password !== 'string' || password.length < 8
    || Buffer.byteLength(password, 'utf8') > 72) {
    throw httpError(400, 'Password must be at least 8 characters and no more than 72 UTF-8 bytes');
  }

  const hostedImage = req.file ? await uploadHostedProfileImage(req.file) : null;
  const user = new RestaurantUser({
    restaurant_name: restaurantName,
    description: body.description,
    address: body.address,
    latitude: body.latitude,
    longitude: body.longitude,
    opening_time: body.opening_time,
    closing_time: body.closing_time,
    is_open: body.is_open,
    email,
    password: await bcrypt.hash(password, 12),
    profile_image: hostedImage ? hostedImage.url : null,
    profile_image_file_id: hostedImage ? hostedImage.fileId : null,
    role: 'restaurant_user'
  });

  try {
    await user.save();
  } catch (error) {
    if (hostedImage) {
      try {
        await deleteHostedProfileImage(hostedImage.fileId);
      } catch (cleanupError) {
        console.error('Could not clean up profile image after failed registration:', cleanupError.message);
      }
    }
    throw error;
  }

  await issueOtp(user, 'email verification');

  res.status(201).json({
    success: true,
    message: 'Restaurant account created. Check your email for the verification code.',
    data: { user: publicUser(user) }
  });
}

async function verifyEmail(req, res) {
  const body = req.body || {};
  const email = normalizeEmail(body.email);
  const otp = typeof body.otp === 'string' ? body.otp.trim() : '';

  if (!email || !/^\d{6}$/.test(otp)) {
    throw httpError(400, 'A valid email and 6-digit otp are required');
  }

  const user = await RestaurantUser.findOne({ email })
    .select('+verificationOtpHash +verificationOtpExpiresAt +verificationOtpAttempts');

  if (!user || user.is_verified) {
    throw httpError(400, 'Invalid or expired verification code');
  }

  if (!await checkOtp(user, 'email verification', otp)) {
    throw httpError(400, 'Invalid or expired verification code');
  }

  user.is_verified = true;
  clearOtp(user, 'email verification');
  await user.save();

  res.json({ success: true, message: 'Email verified successfully' });
}

async function resendVerification(req, res) {
  const email = normalizeEmail((req.body || {}).email);

  if (!email) throw httpError(400, 'Email is required');

  const user = await RestaurantUser.findOne({ email })
    .select('+verificationOtpHash +verificationOtpExpiresAt +verificationOtpAttempts');

  if (user && !user.is_verified) {
    await issueOtp(user, 'email verification');
  }

  res.json({
    success: true,
    message: 'If the account exists and is not verified, a verification code has been sent'
  });
}

async function login(req, res) {
  const body = req.body || {};
  const email = normalizeEmail(body.email);
  const password = body.password;

  if (!email || typeof password !== 'string') {
    throw httpError(400, 'Email and password are required');
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw httpError(401, 'Invalid email or password');
  }

  const user = await RestaurantUser.findOne({ email })
    .select('+password +sessions.refreshTokenHash');
  if (!user || !await bcrypt.compare(password, user.password)) {
    throw httpError(401, 'Invalid email or password');
  }
  if (!user.is_verified) {
    throw httpError(403, 'Verify your email before logging in');
  }
  if (user.account_status !== 'active') {
    throw httpError(403, 'This account is not active');
  }

  user.sessions = user.sessions.filter((session) => session.expiresAt > new Date());
  const sessionId = new mongoose.Types.ObjectId();
  const accessToken = signAccessToken(user._id, sessionId);
  const refreshToken = signRefreshToken(user._id, sessionId);
  user.sessions.push({
    _id: sessionId,
    refreshTokenHash: hashToken(refreshToken),
    expiresAt: getRefreshTokenExpiry(refreshToken)
  });
  await user.save();
  setRefreshCookie(res, refreshToken);

  res.json({
    success: true,
    message: 'Login successful',
    data: {
      user: publicUser(user),
      accessToken,
      refreshToken
    }
  });
}

async function refreshToken(req, res) {
  const token = getRefreshToken(req);

  if (!token) throw httpError(401, 'Refresh token is required');

  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      throw httpError(401, 'Invalid or expired refresh token');
    }
    throw error;
  }

  if (payload.type !== 'refresh' || !payload.sub || !payload.sid || !payload.jti) {
    throw httpError(401, 'Invalid refresh token');
  }

  const existingHash = hashToken(token);
  const accessToken = signAccessToken(payload.sub, payload.sid);
  const newRefreshToken = signRefreshToken(payload.sub, payload.sid);
  const nextHash = hashToken(newRefreshToken);
  const user = await RestaurantUser.findOneAndUpdate({
    _id: payload.sub,
    account_status: 'active',
    is_verified: true,
    sessions: {
      $elemMatch: {
        _id: payload.sid,
        refreshTokenHash: existingHash,
        expiresAt: { $gt: new Date() }
      }
    }
  }, {
    $set: {
      'sessions.$.refreshTokenHash': nextHash,
      'sessions.$.expiresAt': getRefreshTokenExpiry(newRefreshToken)
    }
  }, { new: true }).select('_id');

  if (!user) throw httpError(401, 'Refresh token has already been used or revoked');

  setRefreshCookie(res, newRefreshToken);
  res.json({
    success: true,
    message: 'Token refreshed',
    data: { accessToken, refreshToken: newRefreshToken }
  });
}

async function forgotPassword(req, res) {
  const email = normalizeEmail((req.body || {}).email);

  if (!email) throw httpError(400, 'Email is required');

  const user = await RestaurantUser.findOne({ email })
    .select('+passwordResetOtpHash +passwordResetOtpExpiresAt +passwordResetOtpAttempts');

  if (user) {
    await issueOtp(user, 'password reset');
  }

  res.json({
    success: true,
    message: 'If an account exists for this email, a password reset code has been sent'
  });
}

async function resetPassword(req, res) {
  const body = req.body || {};
  const email = normalizeEmail(body.email);
  const otp = typeof body.otp === 'string' ? body.otp.trim() : '';
  const password = body.newPassword;

  if (!email || !/^\d{6}$/.test(otp) || typeof password !== 'string') {
    throw httpError(400, 'A valid email, 6-digit otp, and newPassword are required');
  }
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    throw httpError(400, 'Password must be at least 8 characters and no more than 72 UTF-8 bytes');
  }

  const user = await RestaurantUser.findOne({ email })
    .select('+password +passwordResetOtpHash +passwordResetOtpExpiresAt +passwordResetOtpAttempts');

  if (!user || !await checkOtp(user, 'password reset', otp)) {
    throw httpError(400, 'Invalid or expired password reset code');
  }

  user.password = await bcrypt.hash(password, 12);
  clearOtp(user, 'password reset');
  user.sessions = [];
  await user.save();

  res.json({ success: true, message: 'Password reset successfully. Please log in again.' });
}

async function getCurrentUser(req, res) {
  const user = await RestaurantUser.findById(req.auth.userId);

  if (!user) throw httpError(404, 'User not found');

  res.json({ success: true, data: { user: publicUser(user) } });
}

async function updateProfile(req, res) {
  const user = await RestaurantUser.findById(req.auth.userId)
    .select('+profile_image_file_id');

  if (!user) {
    throw httpError(404, 'User not found');
  }

  const editableFields = [
    'restaurant_name',
    'description',
    'address',
    'latitude',
    'longitude',
    'opening_time',
    'closing_time',
    'is_open'
  ];

  const body = req.body || {};
  for (const field of editableFields) {
    if (Object.hasOwn(body, field)) {
      user[field] = body[field];
    }
  }

  const previousImage = user.profile_image;
  const previousImageFileId = user.profile_image_file_id;
  const hostedImage = req.file ? await uploadHostedProfileImage(req.file) : null;
  if (hostedImage) {
    user.profile_image = hostedImage.url;
    user.profile_image_file_id = hostedImage.fileId;
  }

  try {
    await user.save();
  } catch (error) {
    if (hostedImage) {
      try {
        await deleteHostedProfileImage(hostedImage.fileId);
      } catch (cleanupError) {
        console.error('Could not clean up profile image after failed profile update:', cleanupError.message);
      }
    }
    throw error;
  }

  let cleanupWarning;
  if (hostedImage) {
    try {
      await removePreviousProfileImage(previousImage, previousImageFileId);
    } catch (error) {
      cleanupWarning = error.message;
    }
  }

  res.json({
    success: true,
    message: 'Profile updated successfully',
    data: {
      user: publicUser(user),
      ...(cleanupWarning ? { warning: cleanupWarning } : {})
    }
  });
}

async function logout(req, res) {
  await RestaurantUser.updateOne(
    { _id: req.auth.userId },
    { $pull: { sessions: { _id: req.auth.sessionId } } }
  );

  clearRefreshCookie(res);
  res.json({ success: true, message: 'Logged out successfully' });
}

module.exports = {
  register,
  verifyEmail,
  resendVerification,
  login,
  refreshToken,
  forgotPassword,
  resetPassword,
  getCurrentUser,
  updateProfile,
  logout
};

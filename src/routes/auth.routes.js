const express = require('express');
const authController = require('../controllers/auth.controller');
const authenticate = require('../middlewares/authenticate');
const {
  uploadProfileImage,
  validateExpectedImageField,
  validateImageSignature,
} = require('../middlewares/profile-image');

const router = express.Router();

router.post(
  '/register',
  uploadProfileImage,
  validateExpectedImageField('profileImage'),
  validateImageSignature,
  authController.register,
);
router.post('/verify-email', authController.verifyEmail);
router.post('/resend-verification', authController.resendVerification);
router.post('/login', authController.login);
router.post('/refresh-token', authController.refreshToken);
router.post('/forgot-password', authController.forgotPassword);
router.post('/reset-password', authController.resetPassword);
router.get('/me', authenticate, authController.getCurrentUser);
router.patch(
  '/profile',
  authenticate,
  uploadProfileImage,
  validateExpectedImageField('profileImage'),
  validateImageSignature,
  authController.updateProfile,
);
router.post('/logout', authenticate, authController.logout);

module.exports = router;

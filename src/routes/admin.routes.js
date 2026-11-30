const express = require('express');
const rateLimit = require('express-rate-limit');
const adminAuthController = require('../controllers/admin-auth.controller');
const adminController = require('../controllers/admin.controller');
const { authenticateAdmin } = require('../middlewares/admin-authenticate');
const {
  uploadProfileImage,
  validateExpectedImageField,
  validateImageSignature
} = require('../middlewares/profile-image');

const router = express.Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many admin login attempts. Try again later.' }
});

router.post('/auth/login', loginLimiter, adminAuthController.login);
router.get('/auth/me', authenticateAdmin, (req, res) => {
  res.json({ success: true, data: { admin: { email: req.admin.email } } });
});
router.get('/dashboard', authenticateAdmin, adminController.getDashboard);
router.get('/restaurants', authenticateAdmin, adminController.listRestaurants);
router.post('/restaurants', authenticateAdmin, uploadProfileImage, validateExpectedImageField('restaurantImage'), validateImageSignature, adminController.createRestaurant);
router.patch('/restaurants/:id', authenticateAdmin, uploadProfileImage, validateExpectedImageField('restaurantImage'), validateImageSignature, adminController.updateRestaurant);
router.delete('/restaurants/:id', authenticateAdmin, adminController.deleteRestaurant);
router.get('/customers', authenticateAdmin, adminController.listCustomers);
router.post('/customers', authenticateAdmin, uploadProfileImage, validateExpectedImageField('customerImage'), validateImageSignature, adminController.createCustomer);
router.patch('/customers/:id', authenticateAdmin, uploadProfileImage, validateExpectedImageField('customerImage'), validateImageSignature, adminController.updateCustomer);
router.delete('/customers/:id', authenticateAdmin, adminController.deleteCustomer);
router.get('/categories', authenticateAdmin, adminController.listCategories);
router.post('/categories', authenticateAdmin, uploadProfileImage, validateExpectedImageField('categoryImage'), validateImageSignature, adminController.createCategory);
router.patch('/categories/:id', authenticateAdmin, uploadProfileImage, validateExpectedImageField('categoryImage'), validateImageSignature, adminController.updateCategory);
router.delete('/categories/:id', authenticateAdmin, adminController.deleteCategory);

module.exports = router;

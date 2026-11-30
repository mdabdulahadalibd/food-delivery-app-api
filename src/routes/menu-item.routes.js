const express = require('express');
const menuItemController = require('../controllers/menu-item.controller');
const authenticate = require('../middlewares/authenticate');
const {
  receiveMenuImages,
  validateImageSignature
} = require('../middlewares/profile-image');

const router = express.Router();

router.get('/menu-items/mine', authenticate, menuItemController.listMyMenuItems);
router.get('/restaurants/:restaurantId/menu-items', menuItemController.listRestaurantMenuItems);
router.get('/menu-items/:id/reviews', menuItemController.listFoodReviews);
router.get('/menu-items/:id', menuItemController.getMenuItem);
router.post('/menu-items', authenticate, receiveMenuImages, validateImageSignature, menuItemController.createMenuItem);
router.patch('/menu-items/:id', authenticate, receiveMenuImages, validateImageSignature, menuItemController.updateMenuItem);
router.delete('/menu-items/:id', authenticate, menuItemController.deleteMenuItem);

module.exports = router;

const express = require('express');
const healthRoutes = require('./health.routes');
const categoryRoutes = require('./category.routes');
const menuItemRoutes = require('./menu-item.routes');

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/categories', categoryRoutes);
router.use('/', menuItemRoutes);

module.exports = router;

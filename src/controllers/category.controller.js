const RestaurantCategory = require('../models/restaurant-category.model');

async function listCategories(_req, res) {
  const categories = await RestaurantCategory.find({ is_active: true })
    .select('name slug description image_url')
    .sort({ name: 1 })
    .lean();

  res.json({
    success: true,
    data: { items: categories }
  });
}

module.exports = { listCategories };

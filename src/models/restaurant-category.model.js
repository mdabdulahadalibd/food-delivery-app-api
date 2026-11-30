const mongoose = require('mongoose');

const restaurantCategorySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80
  },
  slug: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    unique: true,
    maxlength: 100
  },
  description: {
    type: String,
    trim: true,
    maxlength: 300,
    default: ''
  },
  image_url: {
    type: String,
    trim: true,
    default: ''
  },
  image_file_id: {
    type: String,
    trim: true,
    select: false,
    default: null
  },
  is_active: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true,
  collection: 'restaurant_categories'
});

restaurantCategorySchema.index({ name: 'text', slug: 'text' });

module.exports = mongoose.model('RestaurantCategory', restaurantCategorySchema);

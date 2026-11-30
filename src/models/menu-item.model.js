const mongoose = require('mongoose');

const menuImageSchema = new mongoose.Schema({
  url: {
    type: String,
    required: true,
    trim: true
  },
  file_id: {
    type: String,
    required: true,
    select: false
  }
}, { _id: false });

const variationSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 60
  },
  price: {
    type: Number,
    required: true,
    min: 0
  },
  is_default: {
    type: Boolean,
    default: false
  },
  is_available: {
    type: Boolean,
    default: true
  }
}, { _id: true });

const menuItemSchema = new mongoose.Schema({
  restaurant_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'restaurant_user',
    required: true,
    index: true
  },
  category_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'RestaurantCategory',
    required: true,
    index: true
  },
  category_name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120
  },
  description: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ''
  },
  imagelist: {
    type: [menuImageSchema],
    default: []
  },
  price: {
    type: Number,
    required: true,
    min: 0
  },
  is_available: {
    type: Boolean,
    default: true
  },
  variations: {
    type: [variationSchema],
    default: [],
    validate: {
      validator(variations) {
        return variations.filter((variation) => variation.is_default).length <= 1;
      },
      message: 'Only one variation can be selected as the default'
    }
  }
}, {
  timestamps: true,
  collection: 'menu_items'
});

menuItemSchema.index({ restaurant_id: 1, category_id: 1, is_available: 1 });
menuItemSchema.index({ restaurant_id: 1, name: 1 });

module.exports = mongoose.model('MenuItem', menuItemSchema);

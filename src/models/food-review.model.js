const mongoose = require('mongoose');

const foodReviewSchema = new mongoose.Schema({
  food_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MenuItem',
    required: true,
    index: true
  },
  user_name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120
  },
  rating: {
    type: Number,
    required: true,
    min: 1,
    max: 5
  },
  comment: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ''
  },
  created_at: {
    type: Date,
    default: Date.now
  }
}, {
  collection: 'food_reviews',
  versionKey: false
});

foodReviewSchema.index({ food_id: 1, created_at: -1 });

module.exports = mongoose.model('FoodReview', foodReviewSchema);

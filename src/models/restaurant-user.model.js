const mongoose = require('mongoose');

const authSessionSchema = new mongoose.Schema({
  refreshTokenHash: {
    type: String,
    required: true,
    select: false
  },
  expiresAt: {
    type: Date,
    required: true
  }
}, { timestamps: true });

const restaurantUserSchema = new mongoose.Schema({
  restaurant_name: {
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
  address: {
    type: String,
    trim: true,
    maxlength: 300,
    default: ''
  },
  latitude: {
    type: Number,
    min: -90,
    max: 90
  },
  longitude: {
    type: Number,
    min: -180,
    max: 180
  },
  opening_time: {
    type: String,
    match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'Opening time must use HH:mm format']
  },
  closing_time: {
    type: String,
    match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'Closing time must use HH:mm format']
  },
  is_open: {
    type: Boolean,
    default: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    maxlength: 254
  },
  password: {
    type: String,
    required: true,
    select: false
  },
  role: {
    type: String,
    enum: ['restaurant_user'],
    default: 'restaurant_user',
    immutable: true
  },
  account_status: {
    type: String,
    enum: ['active', 'suspended'],
    default: 'active'
  },
  is_verified: {
    type: Boolean,
    default: false
  },
  profile_image: {
    type: String,
    default: null
  },
  profile_image_file_id: {
    type: String,
    default: null,
    select: false
  },
  category: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'RestaurantCategory',
    default: null,
    index: true
  },
  sessions: {
    type: [authSessionSchema],
    default: []
  },
  verificationOtpHash: {
    type: String,
    select: false
  },
  verificationOtpExpiresAt: {
    type: Date,
    select: false
  },
  verificationOtpAttempts: {
    type: Number,
    default: 0,
    select: false
  },
  passwordResetOtpHash: {
    type: String,
    select: false
  },
  passwordResetOtpExpiresAt: {
    type: Date,
    select: false
  },
  passwordResetOtpAttempts: {
    type: Number,
    default: 0,
    select: false
  }
}, {
  timestamps: true,
  collection: 'restaurant_users'
});

module.exports = mongoose.model('restaurant_user', restaurantUserSchema);

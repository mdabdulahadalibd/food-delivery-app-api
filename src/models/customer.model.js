const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120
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
  phone: {
    type: String,
    trim: true,
    maxlength: 30,
    default: ''
  },
  address: {
    type: String,
    trim: true,
    maxlength: 300,
    default: ''
  },
  profile_image: {
    type: String,
    trim: true,
    default: ''
  },
  profile_image_file_id: {
    type: String,
    trim: true,
    select: false,
    default: null
  },
  account_status: {
    type: String,
    enum: ['active', 'suspended'],
    default: 'active'
  },
  is_verified: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true,
  collection: 'customers'
});

customerSchema.index({ name: 'text', email: 'text', phone: 'text' });

module.exports = mongoose.model('Customer', customerSchema);

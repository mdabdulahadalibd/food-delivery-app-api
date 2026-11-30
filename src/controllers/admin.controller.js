const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const RestaurantUser = require('../models/restaurant-user.model');
const Customer = require('../models/customer.model');
const RestaurantCategory = require('../models/restaurant-category.model');
const {
  uploadProfileImage,
  deleteProfileImage
} = require('../services/image-storage');

const restaurantEditableFields = [
  'restaurant_name',
  'description',
  'address',
  'latitude',
  'longitude',
  'opening_time',
  'closing_time',
  'is_open',
  'email',
  'account_status',
  'is_verified',
  'category'
];

const customerEditableFields = [
  'name',
  'email',
  'phone',
  'address',
  'account_status',
  'is_verified'
];

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function validateId(id) {
  if (!mongoose.isValidObjectId(id)) throw httpError(400, 'Invalid resource ID');
}

function parseBoolean(value, defaultValue = false) {
  if (value === undefined) return defaultValue;
  if (value === true || value === 'true' || value === '1') return true;
  if (value === false || value === 'false' || value === '0') return false;
  throw httpError(400, 'Boolean fields must be true or false');
}

function publicCustomer(customer) {
  const data = customer.toObject ? customer.toObject() : { ...customer };
  delete data.password;
  delete data.profile_image_file_id;
  return data;
}

function publicRestaurant(restaurant) {
  const data = restaurant.toObject ? restaurant.toObject() : { ...restaurant };
  for (const field of [
    'password',
    'sessions',
    'verificationOtpHash',
    'verificationOtpExpiresAt',
    'verificationOtpAttempts',
    'passwordResetOtpHash',
    'passwordResetOtpExpiresAt',
    'passwordResetOtpAttempts',
    'profile_image_file_id'
  ]) {
    delete data[field];
  }
  return data;
}

function publicCategory(category) {
  const data = category.toObject ? category.toObject() : { ...category };
  delete data.image_file_id;
  return data;
}

function parsePagination(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  return { page, limit, skip: (page - 1) * limit };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function userFilter(query) {
  const filter = {};
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  if (search) {
    const expression = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { restaurant_name: expression },
      { name: expression },
      { email: expression },
      { address: expression }
    ];
  }
  if (['active', 'suspended'].includes(query.status)) {
    filter.account_status = query.status;
  }
  if (query.verified === 'true' || query.verified === 'false') {
    filter.is_verified = query.verified === 'true';
  }
  return filter;
}

function slugify(value) {
  return value.toLowerCase().trim()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

async function createUniqueCategorySlug(name, excludeId) {
  const slugBase = slugify(name);
  const base = slugBase || `category-${new mongoose.Types.ObjectId().toString().slice(-8)}`;
  let candidate = base;
  let suffix = 2;

  while (await RestaurantCategory.exists({
    slug: candidate,
    ...(excludeId ? { _id: { $ne: excludeId } } : {})
  })) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }

  return candidate;
}

async function cleanupUploadedImage(fileId, context) {
  if (!fileId) return;

  try {
    await deleteProfileImage(fileId);
  } catch (error) {
    console.error(`Could not clean up uploaded image ${context}:`, error.message);
  }
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function getDashboard(_req, res) {
  const [
    restaurants,
    activeRestaurants,
    customers,
    activeCustomers,
    categories,
    recentRestaurants,
    recentCustomers
  ] = await Promise.all([
    RestaurantUser.countDocuments(),
    RestaurantUser.countDocuments({ account_status: 'active' }),
    Customer.countDocuments(),
    Customer.countDocuments({ account_status: 'active' }),
    RestaurantCategory.countDocuments(),
    RestaurantUser.find().sort({ createdAt: -1 }).limit(5)
      .select('restaurant_name email account_status is_verified profile_image createdAt'),
    Customer.find().sort({ createdAt: -1 }).limit(5)
      .select('name email account_status is_verified createdAt')
  ]);

  res.json({
    success: true,
    data: {
      totals: {
        restaurants,
        activeRestaurants,
        customers,
        activeCustomers,
        categories
      },
      recentRestaurants,
      recentCustomers
    }
  });
}

async function listRestaurants(req, res) {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = userFilter(req.query);
  if (req.query.category && mongoose.isValidObjectId(req.query.category)) {
    filter.category = req.query.category;
  }

  const [items, total] = await Promise.all([
    RestaurantUser.find(filter)
      .select('-password -sessions -verificationOtpHash -verificationOtpExpiresAt -verificationOtpAttempts -passwordResetOtpHash -passwordResetOtpExpiresAt -passwordResetOtpAttempts -profile_image_file_id')
      .populate('category', 'name slug')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    RestaurantUser.countDocuments(filter)
  ]);

  res.json({
    success: true,
    data: { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }
  });
}

async function createRestaurant(req, res) {
  const body = req.body || {};
  const restaurantName = typeof body.restaurant_name === 'string'
    ? body.restaurant_name.trim()
    : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body.password;

  if (!restaurantName || !email || typeof password !== 'string') {
    throw httpError(400, 'restaurant_name, email, and password are required');
  }
  if (!isValidEmail(email)) throw httpError(400, 'Enter a valid email address');
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    throw httpError(400, 'Password must be at least 8 characters and no more than 72 UTF-8 bytes');
  }
  if (!['active', 'suspended'].includes(body.account_status || 'active')) {
    throw httpError(400, 'account_status must be active or suspended');
  }
  if (body.category) {
    if (!mongoose.isValidObjectId(body.category)
      || !await RestaurantCategory.exists({ _id: body.category })) {
      throw httpError(400, 'Selected restaurant category does not exist');
    }
  }

  const hostedImage = req.restaurantImage
    ? await uploadProfileImage(req.restaurantImage, '/restaurant-profiles')
    : null;
  let restaurant;
  try {
    restaurant = await RestaurantUser.create({
      restaurant_name: restaurantName,
      email,
      password: await bcrypt.hash(password, 12),
      description: body.description,
      address: body.address,
      latitude: body.latitude,
      longitude: body.longitude,
      opening_time: body.opening_time,
      closing_time: body.closing_time,
      is_open: parseBoolean(body.is_open, true),
      category: body.category || null,
      account_status: body.account_status || 'active',
      is_verified: parseBoolean(body.is_verified),
      profile_image: hostedImage ? hostedImage.url : '',
      profile_image_file_id: hostedImage ? hostedImage.fileId : null,
      role: 'restaurant_user'
    });
  } catch (error) {
    await cleanupUploadedImage(hostedImage?.fileId, 'after restaurant creation failed');
    throw error;
  }

  res.status(201).json({
    success: true,
    message: 'Restaurant created',
    data: { item: publicRestaurant(restaurant) }
  });
}

async function updateRestaurant(req, res) {
  validateId(req.params.id);
  const body = req.body || {};
  const restaurant = await RestaurantUser.findById(req.params.id)
    .select('+profile_image_file_id');
  if (!restaurant) throw httpError(404, 'Restaurant not found');
  const previousImageFileId = restaurant.profile_image_file_id;

  for (const field of restaurantEditableFields) {
    if (Object.hasOwn(body, field)) {
      if (field === 'category' && (body[field] === '' || body[field] === null)) {
        restaurant[field] = null;
      } else {
        restaurant[field] = field === 'email' && typeof body[field] === 'string'
          ? body[field].trim().toLowerCase()
          : body[field];
      }
    }
  }

  if (!isValidEmail(restaurant.email)) throw httpError(400, 'Enter a valid email address');
  if (!['active', 'suspended'].includes(restaurant.account_status)) {
    throw httpError(400, 'account_status must be active or suspended');
  }
  if (restaurant.category && (!mongoose.isValidObjectId(restaurant.category)
    || !await RestaurantCategory.exists({ _id: restaurant.category }))) {
    throw httpError(400, 'Selected restaurant category does not exist');
  }

  if (restaurant.account_status !== 'active' || Object.hasOwn(body, 'email')) {
    restaurant.sessions = [];
  }

  const hostedImage = req.restaurantImage
    ? await uploadProfileImage(req.restaurantImage, '/restaurant-profiles')
    : null;
  if (hostedImage) {
    restaurant.profile_image = hostedImage.url;
    restaurant.profile_image_file_id = hostedImage.fileId;
  }

  try {
    await restaurant.save();
  } catch (error) {
    await cleanupUploadedImage(hostedImage?.fileId, 'after restaurant update failed');
    throw error;
  }

  let warning;
  if (hostedImage && previousImageFileId) {
    try {
      await deleteProfileImage(previousImageFileId);
    } catch (error) {
      warning = error.message;
    }
  }
  res.json({
    success: true,
    message: 'Restaurant updated',
    data: { item: publicRestaurant(restaurant) },
    ...(warning ? { warning } : {})
  });
}

async function deleteRestaurant(req, res) {
  validateId(req.params.id);
  const restaurant = await RestaurantUser.findById(req.params.id)
    .select('+profile_image_file_id');
  if (!restaurant) throw httpError(404, 'Restaurant not found');

  await restaurant.deleteOne();
  let warning;
  if (restaurant.profile_image_file_id) {
    try {
      await deleteProfileImage(restaurant.profile_image_file_id);
    } catch (error) {
      warning = error.message;
    }
  }

  res.json({
    success: true,
    message: 'Restaurant deleted',
    ...(warning ? { warning } : {})
  });
}

async function listCustomers(req, res) {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = userFilter(req.query);

  const [items, total] = await Promise.all([
    Customer.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Customer.countDocuments(filter)
  ]);

  res.json({
    success: true,
    data: { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }
  });
}

async function createCustomer(req, res) {
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body.password;

  if (!name || !email || typeof password !== 'string') {
    throw httpError(400, 'name, email, and password are required');
  }
  if (!isValidEmail(email)) throw httpError(400, 'Enter a valid email address');
  if (!['active', 'suspended'].includes(body.account_status || 'active')) {
    throw httpError(400, 'account_status must be active or suspended');
  }
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    throw httpError(400, 'Password must be at least 8 characters and no more than 72 UTF-8 bytes');
  }

  const hostedImage = req.customerImage
    ? await uploadProfileImage(req.customerImage, '/customer-profiles')
    : null;
  let customer;
  try {
    customer = await Customer.create({
      name,
      email,
      password: await bcrypt.hash(password, 12),
      phone: body.phone,
      address: body.address,
      profile_image: hostedImage ? hostedImage.url : '',
      profile_image_file_id: hostedImage ? hostedImage.fileId : null,
      account_status: body.account_status || 'active',
      is_verified: parseBoolean(body.is_verified)
    });
  } catch (error) {
    await cleanupUploadedImage(hostedImage?.fileId, 'after customer creation failed');
    throw error;
  }

  res.status(201).json({
    success: true,
    message: 'Customer created',
    data: { item: publicCustomer(customer) }
  });
}

async function updateCustomer(req, res) {
  validateId(req.params.id);
  const body = req.body || {};
  const customer = await Customer.findById(req.params.id).select('+password +profile_image_file_id');
  if (!customer) throw httpError(404, 'Customer not found');
  const previousImageFileId = customer.profile_image_file_id;

  for (const field of customerEditableFields) {
    if (Object.hasOwn(body, field)) {
      customer[field] = field === 'email' && typeof body[field] === 'string'
        ? body[field].trim().toLowerCase()
        : body[field];
    }
  }

  if (Object.hasOwn(body, 'password')) {
    const password = body.password;
    if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
      throw httpError(400, 'Password must be at least 8 characters and no more than 72 UTF-8 bytes');
    }
    customer.password = await bcrypt.hash(password, 12);
  }

  if (!isValidEmail(customer.email)) throw httpError(400, 'Enter a valid email address');
  if (!['active', 'suspended'].includes(customer.account_status)) {
    throw httpError(400, 'account_status must be active or suspended');
  }

  const hostedImage = req.customerImage
    ? await uploadProfileImage(req.customerImage, '/customer-profiles')
    : null;
  if (hostedImage) {
    customer.profile_image = hostedImage.url;
    customer.profile_image_file_id = hostedImage.fileId;
  }

  try {
    await customer.save();
  } catch (error) {
    await cleanupUploadedImage(hostedImage?.fileId, 'after customer update failed');
    throw error;
  }

  let warning;
  if (hostedImage && previousImageFileId) {
    try {
      await deleteProfileImage(previousImageFileId);
    } catch (error) {
      warning = 'Customer updated, but its previous image could not be deleted from ImageKit.';
      console.error('Previous customer image cleanup failed:', error.message);
    }
  }

  res.json({
    success: true,
    message: 'Customer updated',
    data: { item: publicCustomer(customer) },
    ...(warning ? { warning } : {})
  });
}

async function deleteCustomer(req, res) {
  validateId(req.params.id);
  const customer = await Customer.findById(req.params.id).select('+profile_image_file_id');
  if (!customer) throw httpError(404, 'Customer not found');
  const imageFileId = customer.profile_image_file_id;
  await customer.deleteOne();
  let warning;
  if (imageFileId) {
    try {
      await deleteProfileImage(imageFileId);
    } catch (error) {
      warning = 'Customer deleted, but its image could not be deleted from ImageKit.';
      console.error('Deleted customer image cleanup failed:', error.message);
    }
  }
  res.json({
    success: true,
    message: 'Customer deleted',
    ...(warning ? { warning } : {})
  });
}

async function listCategories(_req, res) {
  const categories = await RestaurantCategory.aggregate([
    {
      $lookup: {
        from: 'restaurant_users',
        localField: '_id',
        foreignField: 'category',
        as: 'restaurants'
      }
    },
    {
      $project: {
        name: 1,
        slug: 1,
        description: 1,
        image_url: 1,
        is_active: 1,
        createdAt: 1,
        updatedAt: 1,
        restaurant_count: { $size: '$restaurants' }
      }
    },
    { $sort: { name: 1 } }
  ]);

  res.json({ success: true, data: { items: categories } });
}

async function createCategory(req, res) {
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) throw httpError(400, 'Category name is required');

  const slug = await createUniqueCategorySlug(name);
  const hostedImage = req.categoryImage
    ? await uploadProfileImage(req.categoryImage, '/restaurant-categories')
    : null;
  let category;

  try {
    category = await RestaurantCategory.create({
      name,
      slug,
      description: body.description,
      image_url: hostedImage ? hostedImage.url : '',
      image_file_id: hostedImage ? hostedImage.fileId : null,
      is_active: body.is_active
    });
  } catch (error) {
    await cleanupUploadedImage(hostedImage?.fileId, 'after create failed');
    throw error;
  }

  res.status(201).json({
    success: true,
    message: 'Category created',
    data: { item: publicCategory(category) }
  });
}

async function updateCategory(req, res) {
  validateId(req.params.id);
  const body = req.body || {};
  const category = await RestaurantCategory.findById(req.params.id).select('+image_file_id');
  if (!category) throw httpError(404, 'Category not found');
  const previousFileId = category.image_file_id;

  if (Object.hasOwn(body, 'name')) {
    if (typeof body.name !== 'string' || !body.name.trim()) {
      throw httpError(400, 'Category name cannot be empty');
    }
    const updatedName = body.name.trim();
    if (updatedName !== category.name) {
      category.name = updatedName;
      category.slug = await createUniqueCategorySlug(category.name, category._id);
    }
  }
  for (const field of ['description', 'is_active']) {
    if (Object.hasOwn(body, field)) category[field] = body[field];
  }

  const hostedImage = req.categoryImage
    ? await uploadProfileImage(req.categoryImage, '/restaurant-categories')
    : null;
  if (hostedImage) {
    category.image_url = hostedImage.url;
    category.image_file_id = hostedImage.fileId;
  }

  try {
    await category.save();
  } catch (error) {
    await cleanupUploadedImage(hostedImage?.fileId, 'after update failed');
    throw error;
  }

  let warning;
  if (hostedImage && previousFileId) {
    try {
      await deleteProfileImage(previousFileId);
    } catch (error) {
      warning = 'Category updated, but its previous image could not be deleted from ImageKit.';
      console.error('Previous category image cleanup failed:', error.message);
    }
  }

  res.json({
    success: true,
    message: 'Category updated',
    data: { item: publicCategory(category) },
    ...(warning ? { warning } : {})
  });
}

async function deleteCategory(req, res) {
  validateId(req.params.id);
  const category = await RestaurantCategory.findById(req.params.id).select('+image_file_id');
  if (!category) throw httpError(404, 'Category not found');

  const assignedCount = await RestaurantUser.countDocuments({ category: category._id });
  if (assignedCount > 0) {
    throw httpError(409, `Cannot delete this category; ${assignedCount} restaurant(s) still use it`);
  }

  const imageFileId = category.image_file_id;
  await category.deleteOne();
  let warning;
  if (imageFileId) {
    try {
      await deleteProfileImage(imageFileId);
    } catch (error) {
      warning = 'Category deleted, but its image could not be deleted from ImageKit.';
      console.error('Deleted category image cleanup failed:', error.message);
    }
  }

  res.json({
    success: true,
    message: 'Category deleted',
    ...(warning ? { warning } : {})
  });
}

module.exports = {
  getDashboard,
  listRestaurants,
  createRestaurant,
  updateRestaurant,
  deleteRestaurant,
  listCustomers,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory
};

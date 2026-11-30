const mongoose = require('mongoose');
const FoodReview = require('../models/food-review.model');
const MenuItem = require('../models/menu-item.model');
const RestaurantCategory = require('../models/restaurant-category.model');
const RestaurantUser = require('../models/restaurant-user.model');
const {
  uploadProfileImage,
  deleteProfileImage
} = require('../services/image-storage');

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function parseBoolean(value, field, defaultValue) {
  if (value === undefined) return defaultValue;
  if (value === true || value === 'true' || value === '1') return true;
  if (value === false || value === 'false' || value === '0') return false;
  throw httpError(400, `${field} must be true or false`);
}

function parsePrice(value, field = 'price') {
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) {
    throw httpError(400, `${field} must be a valid non-negative number`);
  }
  const price = Number(value);
  if (!Number.isFinite(price) || price < 0) {
    throw httpError(400, `${field} must be a valid non-negative number`);
  }
  return price;
}

function parseVariations(value) {
  if (value === undefined || value === '') return undefined;
  let variations = value;
  if (typeof variations === 'string') {
    try {
      variations = JSON.parse(variations);
    } catch {
      throw httpError(400, 'variations must be a valid JSON array');
    }
  }
  if (!Array.isArray(variations)) {
    throw httpError(400, 'variations must be an array');
  }

  const names = new Set();
  const parsed = variations.map((variation) => {
    if (!variation || typeof variation !== 'object' || Array.isArray(variation)) {
      throw httpError(400, 'Each variation must be an object');
    }
    const name = typeof variation.name === 'string' ? variation.name.trim() : '';
    const price = parsePrice(variation.price, 'variation price');
    if (!name || name.length > 60) {
      throw httpError(400, 'Each variation needs a name and a valid non-negative price');
    }
    const normalizedName = name.toLowerCase();
    if (names.has(normalizedName)) throw httpError(400, 'Variation names must be unique');
    names.add(normalizedName);
    return {
      name,
      price,
      is_default: parseBoolean(variation.is_default, 'variation is_default', false),
      is_available: parseBoolean(variation.is_available, 'variation is_available', true)
    };
  });

  if (parsed.length && parsed.filter((variation) => variation.is_default).length !== 1) {
    throw httpError(400, 'Select exactly one default variation');
  }
  return parsed;
}

function publicMenuItem(item) {
  const data = item.toObject ? item.toObject() : { ...item };
  data.id = String(data._id);
  data.imagelist = (data.imagelist || []).map((image) => (
    typeof image === 'string' ? image : image.url
  ));
  return data;
}

async function uploadFoodImages(files, restaurantId) {
  const uploaded = [];
  try {
    for (const file of files) {
      uploaded.push(await uploadProfileImage(file, `/menu-items/${restaurantId}`));
    }
    return uploaded;
  } catch (error) {
    await cleanupImageFiles(uploaded.map((image) => image.fileId), 'after an incomplete menu image upload');
    throw error;
  }
}

async function cleanupImageFiles(fileIds, context) {
  const failedFileIds = [];
  for (const fileId of fileIds.filter(Boolean)) {
    try {
      await deleteProfileImage(fileId);
    } catch (error) {
      console.error(`Could not clean up menu image ${context}:`, error.message);
      failedFileIds.push(fileId);
    }
  }
  return failedFileIds;
}

function parsePagination(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

async function getReviewSummary(foodIds) {
  const summaries = await FoodReview.aggregate([
    { $match: { food_id: { $in: foodIds } } },
    {
      $group: {
        _id: '$food_id',
        average_rating: { $avg: '$rating' },
        review_count: { $sum: 1 }
      }
    }
  ]);
  return new Map(summaries.map((summary) => [
    String(summary._id),
    {
      average_rating: Number(summary.average_rating.toFixed(2)),
      review_count: summary.review_count
    }
  ]));
}

async function addReviewSummaries(items) {
  if (!items.length) return items;
  const summaries = await getReviewSummary(items.map((item) => item._id));
  return items.map((item) => ({
    ...publicMenuItem(item),
    ...(summaries.get(String(item._id)) || { average_rating: 0, review_count: 0 })
  }));
}

function buildMenuFilter(query, restaurantId) {
  const filter = { restaurant_id: restaurantId };
  if (query.category_id !== undefined) {
    if (!mongoose.isValidObjectId(query.category_id)) {
      throw httpError(400, 'Invalid category_id');
    }
    filter.category_id = query.category_id;
  }
  if (query.is_available !== undefined) {
    filter.is_available = parseBoolean(query.is_available, 'is_available');
  }
  return filter;
}

async function listMyMenuItems(req, res) {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = buildMenuFilter(req.query, req.auth.userId);
  const [items, total] = await Promise.all([
    MenuItem.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    MenuItem.countDocuments(filter)
  ]);

  res.json({
    success: true,
    data: {
      items: await addReviewSummaries(items),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    }
  });
}

async function listRestaurantMenuItems(req, res) {
  if (!mongoose.isValidObjectId(req.params.restaurantId)) {
    throw httpError(400, 'Invalid restaurant ID');
  }
  const restaurant = await RestaurantUser.findOne({
    _id: req.params.restaurantId,
    account_status: 'active',
    is_verified: true
  }).select('_id');
  if (!restaurant) throw httpError(404, 'Restaurant not found');

  const { page, limit, skip } = parsePagination(req.query);
  const filter = buildMenuFilter(req.query, restaurant._id);
  const [items, total] = await Promise.all([
    MenuItem.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    MenuItem.countDocuments(filter)
  ]);

  res.json({
    success: true,
    data: {
      items: await addReviewSummaries(items),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    }
  });
}

async function getMenuItem(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw httpError(400, 'Invalid food ID');
  const item = await MenuItem.findById(req.params.id).lean();
  if (!item) throw httpError(404, 'Food item not found');
  const restaurant = await RestaurantUser.exists({
    _id: item.restaurant_id,
    account_status: 'active',
    is_verified: true
  });
  if (!restaurant) throw httpError(404, 'Food item not found');
  const [food] = await addReviewSummaries([item]);
  res.json({ success: true, data: { item: food } });
}

async function createMenuItem(req, res) {
  const body = req.body || {};
  if (Object.hasOwn(body, 'imagelist') || Object.hasOwn(body, 'image_url')) {
    throw httpError(400, 'Upload food images as files using the images field');
  }
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const price = parsePrice(body.price);
  if (!name) throw httpError(400, 'Food name is required');
  if (name.length > 120) throw httpError(400, 'Food name must not exceed 120 characters');
  if (!Number.isFinite(price) || price < 0) throw httpError(400, 'price must be a valid non-negative number');
  if (!mongoose.isValidObjectId(body.category_id)) throw httpError(400, 'A valid category_id is required');

  const category = await RestaurantCategory.findOne({
    _id: body.category_id,
    is_active: true
  }).select('name');
  if (!category) throw httpError(400, 'Selected category does not exist or is inactive');

  const variations = parseVariations(body.variations);
  const uploadedImages = await uploadFoodImages(req.foodImages || [], req.auth.userId);
  let item;
  try {
    item = await MenuItem.create({
      restaurant_id: req.auth.userId,
      category_id: category._id,
      category_name: category.name,
      name,
      description: body.description,
      imagelist: uploadedImages.map((image) => ({
        url: image.url,
        file_id: image.fileId
      })),
      price,
      is_available: parseBoolean(body.is_available, 'is_available', true),
      variations: variations || []
    });
  } catch (error) {
    await cleanupImageFiles(uploadedImages.map((image) => image.fileId), 'after menu item creation failed');
    throw error;
  }

  res.status(201).json({
    success: true,
    message: 'Food item created',
    data: { item: (await addReviewSummaries([item]))[0] }
  });
}

async function updateMenuItem(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw httpError(400, 'Invalid food ID');
  const item = await MenuItem.findOne({
    _id: req.params.id,
    restaurant_id: req.auth.userId
  }).select('+imagelist.file_id');
  if (!item) throw httpError(404, 'Food item not found');

  const body = req.body || {};
  if (Object.hasOwn(body, 'imagelist') || Object.hasOwn(body, 'image_url')) {
    throw httpError(400, 'Upload replacement food images as files using the images field');
  }
  if (Object.hasOwn(body, 'name')) {
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 120) {
      throw httpError(400, 'Food name must be between 1 and 120 characters');
    }
    item.name = body.name.trim();
  }
  if (Object.hasOwn(body, 'description')) item.description = body.description;
  if (Object.hasOwn(body, 'price')) {
    item.price = parsePrice(body.price);
  }
  if (Object.hasOwn(body, 'is_available')) {
    item.is_available = parseBoolean(body.is_available, 'is_available');
  }
  if (Object.hasOwn(body, 'variations')) {
    item.variations = parseVariations(body.variations);
  }
  if (Object.hasOwn(body, 'category_id')) {
    if (!mongoose.isValidObjectId(body.category_id)) throw httpError(400, 'Invalid category_id');
    const category = await RestaurantCategory.findOne({
      _id: body.category_id,
      is_active: true
    }).select('name');
    if (!category) throw httpError(400, 'Selected category does not exist or is inactive');
    item.category_id = category._id;
    item.category_name = category.name;
  }

  const uploadedImages = await uploadFoodImages(req.foodImages || [], req.auth.userId);
  const previousFileIds = uploadedImages.length
    ? item.imagelist.map((image) => image.file_id).filter(Boolean)
    : [];
  if (uploadedImages.length) {
    item.imagelist = uploadedImages.map((image) => ({
      url: image.url,
      file_id: image.fileId
    }));
  }

  try {
    await item.save();
  } catch (error) {
    await cleanupImageFiles(uploadedImages.map((image) => image.fileId), 'after menu item update failed');
    throw error;
  }

  const failedCleanup = await cleanupImageFiles(previousFileIds, 'after menu item image replacement');
  res.json({
    success: true,
    message: 'Food item updated',
    data: { item: (await addReviewSummaries([item]))[0] },
    ...(failedCleanup.length
      ? { warning: 'Food item updated, but one or more previous images could not be deleted from ImageKit.' }
      : {})
  });
}

async function deleteMenuItem(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw httpError(400, 'Invalid food ID');
  const item = await MenuItem.findOne({
    _id: req.params.id,
    restaurant_id: req.auth.userId
  }).select('+imagelist.file_id');
  if (!item) throw httpError(404, 'Food item not found');

  const imageFileIds = item.imagelist.map((image) => image.file_id).filter(Boolean);
  await FoodReview.deleteMany({ food_id: item._id });
  await item.deleteOne();
  const failedCleanup = await cleanupImageFiles(imageFileIds, 'after menu item deletion');
  res.json({
    success: true,
    message: 'Food item and its reviews deleted',
    ...(failedCleanup.length
      ? { warning: 'Food item deleted, but one or more images could not be deleted from ImageKit.' }
      : {})
  });
}

async function listFoodReviews(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw httpError(400, 'Invalid food ID');
  const foodExists = await MenuItem.exists({ _id: req.params.id });
  if (!foodExists) throw httpError(404, 'Food item not found');

  const { page, limit, skip } = parsePagination(req.query);
  const filter = { food_id: req.params.id };
  const [items, total, summary] = await Promise.all([
    FoodReview.find(filter).sort({ created_at: -1 }).skip(skip).limit(limit).lean(),
    FoodReview.countDocuments(filter),
    getReviewSummary([new mongoose.Types.ObjectId(req.params.id)])
  ]);
  const rating = summary.get(req.params.id) || { average_rating: 0, review_count: 0 };

  res.json({
    success: true,
    data: {
      items,
      ...rating,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    }
  });
}

module.exports = {
  listMyMenuItems,
  listRestaurantMenuItems,
  getMenuItem,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
  listFoodReviews
};

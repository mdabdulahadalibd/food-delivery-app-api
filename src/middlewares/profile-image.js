const multer = require('multer');

const imageTypeByMime = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/apng': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
  'image/x-ms-bmp': 'bmp',
  'image/tiff': 'tiff',
  'image/x-tiff': 'tiff',
  'image/vnd.microsoft.icon': 'ico',
  'image/x-icon': 'ico',
  'image/avif': 'avif',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'application/octet-stream': null
};

const imageExtensionByType = {
  jpeg: '.jpg',
  png: '.png',
  webp: '.webp',
  gif: '.gif',
  bmp: '.bmp',
  tiff: '.tiff',
  avif: '.avif',
  heic: '.heic',
  heif: '.heif',
  ico: '.ico'
};

const MAX_PROFILE_IMAGE_SIZE = 500 * 1024;

function validateImageMimeType(_req, file, callback) {
  if (!Object.hasOwn(imageTypeByMime, file.mimetype)) {
    const error = new Error('Image must be JPEG, PNG, WebP, GIF, BMP, TIFF, AVIF, HEIC, or HEIF');
    error.statusCode = 400;
    return callback(error);
  }

  return callback(null, true);
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PROFILE_IMAGE_SIZE, files: 1 },
  fileFilter: validateImageMimeType
}).fields([
  { name: 'profileImage', maxCount: 1 },
  { name: 'profile_image', maxCount: 1 },
  { name: 'restaurantImage', maxCount: 1 },
  { name: 'customerImage', maxCount: 1 },
  { name: 'categoryImage', maxCount: 1 }
]);

const uploadMenuImages = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PROFILE_IMAGE_SIZE, files: 5 },
  fileFilter: validateImageMimeType
}).array('images', 5);

function receiveMenuImages(req, res, next) {
  uploadMenuImages(req, res, (error) => {
    if (error) return next(error);
    req.foodImages = req.files || [];
    return next();
  });
}

function uploadProfileImage(req, res, next) {
  upload(req, res, (error) => {
    if (error) return next(error);

    const camelCaseFile = req.files && req.files.profileImage && req.files.profileImage[0];
    const snakeCaseFile = req.files && req.files.profile_image && req.files.profile_image[0];
    const restaurantImageFile = req.files && req.files.restaurantImage && req.files.restaurantImage[0];
    const customerImageFile = req.files && req.files.customerImage && req.files.customerImage[0];
    const categoryImageFile = req.files && req.files.categoryImage && req.files.categoryImage[0];

    const imageFiles = [
      camelCaseFile,
      snakeCaseFile,
      restaurantImageFile,
      customerImageFile,
      categoryImageFile
    ].filter(Boolean);
    if (imageFiles.length > 1) {
      const invalidUpload = new Error('Upload only one image file per request using the field for that resource');
      invalidUpload.statusCode = 400;
      return next(invalidUpload);
    }

    req.file = camelCaseFile || snakeCaseFile;
    req.restaurantImage = restaurantImageFile;
    req.customerImage = customerImageFile;
    req.categoryImage = categoryImageFile;
    return next();
  });
}

function validateExpectedImageField(fieldName) {
  const allowedRequestProperties = {
    profileImage: 'file',
    restaurantImage: 'restaurantImage',
    customerImage: 'customerImage',
    categoryImage: 'categoryImage'
  };
  const expectedProperty = allowedRequestProperties[fieldName];
  if (!expectedProperty) throw new Error(`Unsupported image field: ${fieldName}`);

  return function validateImageField(req, _res, next) {
    const uploadedFile = req.file
      || req.restaurantImage
      || req.customerImage
      || req.categoryImage;
    if (uploadedFile && !req[expectedProperty]) {
      const fieldLabel = fieldName === 'profileImage'
        ? 'profileImage or profile_image'
        : fieldName;
      const error = new Error(`Use the ${fieldLabel} field to upload this image`);
      error.statusCode = 400;
      return next(error);
    }

    return next();
  };
}

async function validateImageSignature(req, _res, next) {
  const files = [
    req.file,
    req.restaurantImage,
    req.customerImage,
    req.categoryImage,
    ...(req.foodImages || [])
  ].filter(Boolean);
  if (!files.length) {
    return next();
  }

  try {
    for (const file of files) {
      const bytes = file.buffer.subarray(0, 12);
      let detectedType;

      if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
        detectedType = 'jpeg';
      } else if (bytes.length >= 8
        && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
        detectedType = 'png';
      } else if (bytes.length >= 6 && ['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6))) {
        detectedType = 'gif';
      } else if (bytes.length >= 12
        && bytes.toString('ascii', 0, 4) === 'RIFF'
        && bytes.toString('ascii', 8, 12) === 'WEBP') {
        detectedType = 'webp';
      } else if (bytes.length >= 2 && bytes.toString('ascii', 0, 2) === 'BM') {
        detectedType = 'bmp';
      } else if (bytes.length >= 4
        && bytes.subarray(0, 4).equals(Buffer.from([0x00, 0x00, 0x01, 0x00]))) {
        detectedType = 'ico';
      } else if (bytes.length >= 4
        && (bytes.subarray(0, 4).equals(Buffer.from([0x49, 0x49, 0x2a, 0x00]))
          || bytes.subarray(0, 4).equals(Buffer.from([0x4d, 0x4d, 0x00, 0x2a])))) {
        detectedType = 'tiff';
      } else if (bytes.length >= 12 && bytes.toString('ascii', 4, 8) === 'ftyp') {
        const brand = bytes.toString('ascii', 8, 12);
        if (['avif', 'avis'].includes(brand)) detectedType = 'avif';
        else if (['heic', 'heix', 'hevc', 'hevx'].includes(brand)) detectedType = 'heic';
        else if (brand === 'mif1') detectedType = 'heif';
      }

      const expectedType = imageTypeByMime[file.mimetype];
      if (!detectedType || (expectedType && expectedType !== detectedType)) {
        const error = new Error('Uploaded file content must be a supported raster image and match its image type');
        error.statusCode = 400;
        throw error;
      }

      file.detectedImageType = detectedType;
      file.imageExtension = imageExtensionByType[detectedType];
    }

    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  uploadProfileImage,
  receiveMenuImages,
  validateExpectedImageField,
  validateImageSignature,
  MAX_PROFILE_IMAGE_SIZE
};

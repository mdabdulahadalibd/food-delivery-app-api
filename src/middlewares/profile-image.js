const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const uploadDirectory = path.join(__dirname, '../../uploads/profiles');

const storage = multer.diskStorage({
  destination: async (_req, _file, callback) => {
    try {
      await fs.mkdir(uploadDirectory, { recursive: true });
      callback(null, uploadDirectory);
    } catch (error) {
      callback(error);
    }
  },
  filename: (_req, file, callback) => {
    const extensions = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp'
    };
    const extension = extensions[file.mimetype];
    callback(null, `${crypto.randomUUID()}${extension}`);
  }
});

const uploadProfileImage = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const acceptedTypes = ['image/jpeg', 'image/png', 'image/webp'];

    if (!acceptedTypes.includes(file.mimetype)) {
      const error = new Error('Profile image must be JPEG, PNG, or WebP');
      error.statusCode = 400;
      return callback(error);
    }

    return callback(null, true);
  }
}).single('profileImage');

async function validateImageSignature(req, _res, next) {
  if (!req.file) {
    return next();
  }

  let handle;
  try {
    handle = await fs.open(req.file.path, 'r');
    const signature = Buffer.alloc(12);
    const { bytesRead } = await handle.read(signature, 0, signature.length, 0);
    const bytes = signature.subarray(0, bytesRead);
    const validJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const validPng = bytes.length >= 8
      && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const validWebp = bytes.length >= 12
      && bytes.toString('ascii', 0, 4) === 'RIFF'
      && bytes.toString('ascii', 8, 12) === 'WEBP';
    const detectedType = validJpeg
      ? 'image/jpeg'
      : validPng
        ? 'image/png'
        : validWebp
          ? 'image/webp'
          : null;

    if (!detectedType || detectedType !== req.file.mimetype) {
      const error = new Error('Uploaded file content must match its JPEG, PNG, or WebP type');
      error.statusCode = 400;
      throw error;
    }

    return next();
  } catch (error) {
    try {
      await fs.unlink(req.file.path);
    } catch (cleanupError) {
      if (cleanupError.code !== 'ENOENT') {
        return next(cleanupError);
      }
    }

    return next(error);
  } finally {
    if (handle) {
      await handle.close();
    }
  }
}

module.exports = { uploadProfileImage, validateImageSignature, uploadDirectory };

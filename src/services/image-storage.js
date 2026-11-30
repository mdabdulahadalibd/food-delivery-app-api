const crypto = require('crypto');
const ImageKit = require('@imagekit/nodejs').default;
const { toFile } = require('@imagekit/nodejs');

let imageKitClient;

function getImageKitClient() {
  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;

  if (!privateKey) {
    const error = new Error('Configure IMAGEKIT_PRIVATE_KEY to upload images');
    error.statusCode = 503;
    throw error;
  }

  if (!imageKitClient) {
    imageKitClient = new ImageKit({ privateKey });
  }

  return imageKitClient;
}

async function uploadProfileImage(file, folder = '/restaurant-profiles') {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw new Error('A validated image file is required');
  }

  try {
    if (!file.imageExtension) {
      throw new Error('Validated image is missing its file extension');
    }

    const fileName = `${crypto.randomUUID()}${file.imageExtension}`;
    const result = await getImageKitClient().files.upload({
      file: await toFile(file.buffer, fileName),
      fileName,
      folder,
      useUniqueFileName: false
    });

    if (!result.fileId || !result.url) {
      throw new Error('Image hosting returned an incomplete upload result');
    }

    return { fileId: result.fileId, url: result.url };
  } catch (cause) {
    if (cause.statusCode === 503 && cause.message.startsWith('Configure ')) {
      throw cause;
    }

    console.error('Image upload failed:', cause.message);
    const error = new Error('Image hosting failed. Check ImageKit configuration and free-tier quota.');
    error.statusCode = 503;
    throw error;
  }
}

async function deleteProfileImage(fileId) {
  if (!fileId) return;

  try {
    await getImageKitClient().files.delete(fileId);
  } catch (cause) {
    console.error('Image cleanup failed:', cause.message);
    const error = new Error('The previous image could not be removed from ImageKit.');
    error.statusCode = 503;
    throw error;
  }
}

module.exports = { uploadProfileImage, deleteProfileImage };

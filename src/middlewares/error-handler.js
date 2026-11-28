function errorHandler(err, _req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = statusCode === 500 ? 'Internal server error' : err.message;

  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(err.errors).map((error) => error.message).join(', ');
  } else if (err.code === 11000) {
    statusCode = 409;
    message = 'An account with this email already exists';
  } else if (err.name === 'MulterError') {
    statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message = err.code === 'LIMIT_FILE_SIZE'
      ? 'Profile image must be 5 MB or smaller'
      : 'Invalid profile image upload';
  } else if (statusCode === 500) {
    console.error(err);
  }

  res.status(statusCode).json({
    success: false,
    message
  });
}

module.exports = errorHandler;

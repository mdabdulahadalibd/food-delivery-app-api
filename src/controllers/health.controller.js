const mongoose = require('mongoose');

function getHealth(_req, res) {
  const databaseConnected = mongoose.connection.readyState === 1;

  res.status(databaseConnected ? 200 : 503).json({
    success: databaseConnected,
    message: databaseConnected ? 'API is ready' : 'Database is not connected',
    data: {
      database: databaseConnected ? 'connected' : 'disconnected'
    }
  });
}

module.exports = { getHealth };

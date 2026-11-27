# Food Delivery API

A starter REST API using Node.js, Express, and MongoDB (Mongoose).

## Setup

1. Install Node.js and start a local MongoDB server, or create a MongoDB Atlas database.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env` and set `MONGODB_URI` to your MongoDB connection string.
4. Start the API in development mode:

   ```bash
   npm run dev
   ```

   Or start it normally with `npm start`.

The API runs at `http://localhost:5000` by default. Check `GET /api/v1/health` to see
whether the server and MongoDB connection are ready.

## Project structure

```text
src/
├── config/          # Environment and database configuration
├── controllers/     # Request handlers
├── middlewares/     # Not-found and error handling
├── models/          # Mongoose models
├── routes/          # API route definitions
├── app.js           # Express app and middleware setup
└── server.js        # Database connection and HTTP server startup
```

Add feature-specific files (for example, `user.model.js`, `user.controller.js`,
and `user.routes.js`) in their corresponding folders.

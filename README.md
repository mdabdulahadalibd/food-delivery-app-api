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

## Restaurant authentication

Set `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` to different random values of at least
32 characters. Configure `SMTP_HOST`, `SMTP_PORT`, and `MAIL_FROM` (and SMTP credentials
when required) to deliver verification and password-reset codes. Without SMTP settings,
email-code requests return an explicit service configuration error.

Restaurant accounts are stored in the `restaurant_users` MongoDB collection with the
role `restaurant_user`. Refresh sessions are embedded in the same user document; the
auth feature does not create a separate session collection. Registration accepts JSON
or `multipart/form-data`; use the
`profileImage` field for an optional JPEG, PNG, or WebP profile image (maximum 5 MB).
The `is_verified` and `account_status` values are server-controlled.

| Method | Endpoint | Authentication |
| --- | --- | --- |
| POST | `/api/auth/register` | No |
| POST | `/api/auth/verify-email` | No |
| POST | `/api/auth/resend-verification` | No |
| POST | `/api/auth/login` | No |
| POST | `/api/auth/refresh-token` | No; accepts `refreshToken` in the body or HTTP-only cookie |
| POST | `/api/auth/forgot-password` | No |
| POST | `/api/auth/reset-password` | No |
| GET | `/api/auth/me` | Bearer access token |
| PATCH | `/api/auth/profile` | Bearer access token |
| POST | `/api/auth/logout` | Bearer access token |

The same routes are also available under `/api/v1/auth`. Registration requires
`restaurant_name`, `email`, and `password`; the remaining restaurant fields
(`description`, `address`, `latitude`, `longitude`, `opening_time`, `closing_time`,
and `is_open`) are optional. Passwords must be at least 8 characters and no more than
72 UTF-8 bytes. OTP operations use `{ "email": "...", "otp": "123456" }`;
password reset additionally requires `newPassword`. Login returns `accessToken` and
`refreshToken`; protected endpoints use `Authorization: Bearer <accessToken>`.

Profile image URLs are served under `/uploads/profiles/`. A successful logout revokes
the current session, including its access token.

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

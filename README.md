# Food Delivery API

A starter REST API using Node.js, Express, and MongoDB (Mongoose).

## Setup

1. Install Node.js and start a local MongoDB server, or create a MongoDB Atlas
   database.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env` and set `MONGODB_URI` to your MongoDB
   connection string.
4. Start the API in development mode:

   ```bash
   npm run dev
   ```

   Or start it normally with `npm start`.

The API runs at `http://localhost:5000` by default. Check `GET /api/v1/health`
to see whether the server and MongoDB connection are ready.

## Public restaurant categories

The restaurant app can load active categories without authentication:
`GET http://localhost:5000/api/v1/categories`. The response contains each
category's `_id`, `name`, generated `slug`, `description`, and hosted
`image_url`, sorted by name. Inactive categories and internal ImageKit file IDs
are not returned.

## Restaurant menu and food reviews

Restaurant menu management requires the restaurant's verified access token as a
Bearer token. Restaurants can only list, edit, or delete their own menu items:

| Method | Endpoint                                       | Purpose                                |
| ------ | ---------------------------------------------- | -------------------------------------- |
| GET    | `/api/v1/menu-items/mine`                      | List this restaurant's food items      |
| POST   | `/api/v1/menu-items`                           | Add a food item                        |
| PATCH  | `/api/v1/menu-items/:id`                       | Update a food item                     |
| DELETE | `/api/v1/menu-items/:id`                       | Delete a food item and its reviews     |
| GET    | `/api/v1/restaurants/:restaurantId/menu-items` | Public restaurant menu                 |
| GET    | `/api/v1/menu-items/:id`                       | Public food item details               |
| GET    | `/api/v1/menu-items/:id/reviews`               | Public food reviews and rating summary |

Create a food item using `multipart/form-data`: `category_id`, `name`, `price`,
optional `description`, optional `is_available` (`true`/`false`), optional
`variations` (JSON array), and up to five image files under the repeated
`images` field. Each image must be a supported raster file no larger than 500 KB
and is uploaded to ImageKit. The API stores the selected category's name with
`category_id`; clients cannot override `category_name` or `restaurant_id`.
Variations use `name`, `price`, `is_default`, and `is_available`; when
variations are supplied exactly one must be the default. Updating with one or
more `images` replaces the item's entire image list and removes the previous
hosted images. Omitting `images` keeps the current list. Deleting a food item
also deletes its hosted images and review records.

Menu responses contain `imagelist` as hosted URL strings plus `average_rating`
and `review_count` (both zero until reviews exist). Reviews have `food_id`,
`user_name`, `rating` (1-5), `comment`, and `created_at`. Review submission is
not enabled yet: customer authentication is not available in this API, and
accepting unverified public reviews would allow spoofed names. Add review
creation after customer login is implemented.

## Restaurant authentication

Set `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` to different random values of
at least 32 characters. Configure `SMTP_HOST`, `SMTP_PORT`, and `MAIL_FROM` (and
SMTP credentials when required) to deliver verification and password-reset
codes. Configure `IMAGEKIT_PRIVATE_KEY` to host profile images. Without SMTP or
image-hosting settings, the corresponding requests return an explicit service
configuration error. Browser clients may call the API from origins listed in
`CORS_ORIGIN`; separate multiple origins with commas (for example,
`http://localhost:3000,http://localhost:5173`). Add your deployed frontend's
exact origin there and restart the API. Requests from tools such as Postman and
Thunder Client do not require a browser CORS origin.

## Admin dashboard

The separate responsive React app is in `admin/`. Configure `ADMIN_EMAIL`,
`ADMIN_PASSWORD`, and an independent `ADMIN_JWT_SECRET` (at least 32 random
characters) in `.env`. Admin credentials are environment-only and are not stored
in MongoDB. Install dependencies with `npm install` and, on a fresh checkout,
`npm run admin:install`. Start both the API and admin dashboard together with
`npm run dev:all`. Open the URL printed by Vite (default
`http://localhost:5173`). The processes stop together when either one exits. The
dashboard supports overview, restaurant/customer create-update-delete, and
restaurant-category management. Customers and categories are stored in the
`customers` and `restaurant_categories` collections. Category deletion is
blocked while restaurants are assigned to it. Category slugs are generated from
category names (with a unique fallback for names without an ASCII slug); no slug
input is needed. Category images can be selected as files in the dashboard and
are hosted by ImageKit. They use the same supported raster formats and 500 KB
limit as restaurant profile images; replacing or deleting a category image also
removes its previous hosted asset. For direct API requests, authenticate with
the admin bearer token and send `POST /api/admin/categories` or
`PATCH /api/admin/categories/:id` as `multipart/form-data` with `name`, optional
`description`, optional `is_active`, and an optional image file under
`categoryImage`. Do not send a `slug`; the API generates it. Restaurant and
customer create/update endpoints also accept `multipart/form-data` with an
optional image file named `restaurantImage` or `customerImage`, respectively.
Restaurant, customer, and category images all use the same validated image
formats, 500 KB limit, ImageKit hosting, and old-image cleanup behavior.

The frontend API base can be changed with `admin/.env`:
`VITE_API_BASE_URL=http://localhost:5000/api/admin`.

Restaurant accounts are stored in the `restaurant_users` MongoDB collection with
the role `restaurant_user`. Refresh sessions are embedded in the same user
document; the auth feature does not create a separate session collection.
Registration accepts JSON or `multipart/form-data`; use `profileImage` (or
`profile_image`) for an optional JPEG, PNG/APNG, WebP, GIF, BMP, TIFF, ICO,
AVIF, HEIC, or HEIF profile image (maximum 500 KB). Larger images are rejected
with a warning response. SVG and other active/document formats are not accepted.
Profile images upload to ImageKit and the hosted URL is returned as
`profile_image`; the private API key is only used server-side. The current
[ImageKit free plan](https://imagekit.io/plans) lists 3 GB DAM storage and 20 GB
monthly bandwidth; these limits can change and are not unlimited. Create an
ImageKit account, copy its private API key into `IMAGEKIT_PRIVATE_KEY`, then
restart the API. Replacing a profile image saves the new image and then deletes
the previous hosted asset; if cleanup fails, the response includes a warning.
The `is_verified` and `account_status` values are server-controlled.

| Method | Endpoint                        | Authentication                                             |
| ------ | ------------------------------- | ---------------------------------------------------------- |
| POST   | `/api/auth/register`            | No                                                         |
| POST   | `/api/auth/verify-email`        | No                                                         |
| POST   | `/api/auth/resend-verification` | No                                                         |
| POST   | `/api/auth/login`               | No                                                         |
| POST   | `/api/auth/refresh-token`       | No; accepts `refreshToken` in the body or HTTP-only cookie |
| POST   | `/api/auth/forgot-password`     | No                                                         |
| POST   | `/api/auth/reset-password`      | No                                                         |
| GET    | `/api/auth/me`                  | Bearer access token                                        |
| PATCH  | `/api/auth/profile`             | Bearer access token                                        |
| POST   | `/api/auth/logout`              | Bearer access token                                        |

The same routes are also available under `/api/v1/auth`. Registration requires
`restaurant_name`, `email`, and `password`; the remaining restaurant fields
(`description`, `address`, `latitude`, `longitude`, `opening_time`,
`closing_time`, and `is_open`) are optional. Passwords must be at least 8
characters and no more than 72 UTF-8 bytes. OTP operations use
`{ "email": "...", "otp": "123456" }`; password reset additionally requires
`newPassword`. Login returns `accessToken` and `refreshToken`; protected
endpoints use `Authorization: Bearer <accessToken>`.

Profile image URLs are served under `/uploads/profiles/`. A successful logout
revokes the current session, including its access token.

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

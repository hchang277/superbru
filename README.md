# Superbru API

Superbru backend API built with NestJS, MongoDB, JWT auth, Google/Facebook login,
refresh sessions, and Swagger docs.

## Features

- MongoDB connection through Mongoose
- Auth endpoints for register, login, refresh, logout, social login, and forgot password
- JWT access tokens with Bearer auth
- Refresh tokens stored as hashes in `refresh_sessions`
- Users stored in MongoDB `users` collection
- Password reset tokens stored as hashes in `password_reset_tokens`
- Swagger docs at `/api-docs`

## Project structure

```text
src/
  common/
    decorators/
      public.decorator.ts
    guards/
      auth.guard.ts
  modules/
    auth/
      dto/
      schemas/
      auth.controller.ts
      auth.module.ts
      auth.service.ts
    users/
      dto/
      schemas/
      users.controller.ts
      users.module.ts
      users.repository.ts
      users.service.ts
```

## Requirements

- Node.js 18+
- MongoDB Atlas or local MongoDB

## Environment variables

Create a `.env` file:

```bash
PORT=2155
MONGODB_URI=mongodb+srv://USERNAME:PASSWORD@cluster0.xxxxx.mongodb.net/superbru?retryWrites=true&w=majority

JWT_ACCESS_SECRET=change_this_to_a_long_random_secret
JWT_ACCESS_EXPIRES_IN=15m
REFRESH_TOKEN_EXPIRES_DAYS=30

GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_CALLBACK_URL=http://localhost:2155/auth/google/callback
APP_LINK_DOMAIN=http://localhost:2155
MOBILE_APP_SCHEME=superbru

FACEBOOK_APP_ID=your_facebook_app_id
FACEBOOK_APP_SECRET=your_facebook_app_secret
```

`GOOGLE_CLIENT_SECRET` and `GOOGLE_CALLBACK_URL` are only needed for the
browser redirect flow (`GET /auth/google`). The token API flow
(`POST /auth/google-login`) only needs `GOOGLE_CLIENT_ID`.

## Install

```bash
npm i
```

## Run

```bash
npm run start:dev
```

Swagger: `http://localhost:2155/api-docs`

Health check: `http://localhost:2155/health`

## Auth API

Public endpoints:

- `POST /auth/register`
- `POST /auth/login`
- `GET /auth/google`
- `POST /auth/google-login`
- `POST /auth/facebook-login`
- `POST /auth/forgot-password`
- `POST /auth/refresh`

Protected endpoint:

- `POST /auth/logout`

Protected requests must include:

```text
Authorization: Bearer <accessToken>
```

Register body:

```json
{
  "email": "jane@example.com",
  "password": "Password123",
  "name": "Jane Doe"
}
```

Login body:

```json
{
  "email": "jane@example.com",
  "password": "Password123"
}
```

Register and login return:

```json
{
  "accessToken": "...",
  "refreshToken": "...",
  "user": {
    "id": "...",
    "email": "jane@example.com",
    "name": "Jane Doe",
    "providers": ["local"],
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

Refresh body:

```json
{
  "refreshToken": "..."
}
```

Logout does not need a body. Send only the Bearer access token.

Google browser redirect flow:

```text
GET /auth/google
```

Google Cloud OAuth client must include this authorized redirect URI:

```text
http://localhost:2155/auth/google/callback
```

After Google login, the callback redirects to:

```text
http://localhost:2155/auth/callback?response=<encoded-json>
```

For mobile deep link redirect, call:

```text
GET /auth/google?platform=android
GET /auth/google?platform=ios
```

The callback uses `MOBILE_APP_SCHEME`, for example:

```text
superbru://auth/callback?response=<encoded-json>
```

Google token API flow:

```text
POST /auth/google-login
```

Body:

```json
{
  "idToken": "google_id_token_from_client"
}
```

Mobile Google login flow:

```text
1. Mobile app logs in with Google Sign-In SDK
2. Google SDK returns idToken
3. Mobile calls POST /auth/google-login
4. Backend verifies idToken with Google
5. Backend returns Superbru accessToken, refreshToken, and user
```

Facebook token API flow:

```text
POST /auth/facebook-login
```

Body:

```json
{
  "accessToken": "facebook_access_token_from_client"
}
```

Mobile Facebook login flow:

```text
1. Mobile app logs in with Facebook Login SDK
2. Facebook SDK returns accessToken
3. Mobile calls POST /auth/facebook-login
4. Backend validates accessToken with Facebook
5. Backend returns Superbru accessToken, refreshToken, and user
```

Forgot password body:

```json
{
  "email": "jane@example.com"
}
```

It always returns `{ "success": true }`. The first version creates a reset token
hash in MongoDB but does not send email yet.

## Users API

Base route: `/users`

- `GET /users`
- `GET /users/:id`
- `POST /users`
- `PATCH /users/:id`
- `DELETE /users/:id`

All users endpoints require Bearer auth.

Example create payload:

```json
{
  "name": "Jane Doe",
  "email": "jane@example.com"
}
```

## Superbru or Bruno quick test

Environment:

```text
baseUrl=http://localhost:2155
```

Flow:

1. `POST {{baseUrl}}/auth/register`
2. Save `accessToken` and `refreshToken` from the response
3. Call `GET {{baseUrl}}/users` with `Authorization: Bearer {{accessToken}}`
4. Call `POST {{baseUrl}}/auth/refresh` with `refreshToken`
5. Call `POST {{baseUrl}}/auth/logout` with Bearer token

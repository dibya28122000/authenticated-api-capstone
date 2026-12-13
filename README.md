# Capstone: Authenticated API with Tests

A Node.js and Express API with JWT authentication, bcrypt password hashing, per-user data ownership, SQLite persistence, and automated Jest/Supertest tests.

## Requirements

- Node.js 18 or later
- npm

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your environment file by copying `.env.example` to `.env`.

3. Set `JWT_SECRET` in `.env` to a long, random secret (at least 32 characters). Do not commit `.env`.

4. Start the server:

   ```bash
   npm start
   ```

The server runs at `http://localhost:3000`.

## Run automated tests

```bash
npm test
```

Tests use an isolated in-memory SQLite database and do not need a running server or a local `.env` file.

## API endpoints

| Method | Route | Authentication | Purpose |
|---|---|---|---|
| GET | `/` | No | API status |
| POST | `/api/auth/register` | No | Register an account |
| POST | `/api/auth/login` | No | Log in and receive a JWT |
| GET | `/api/notes` | Bearer token | List the signed-in user's notes |
| POST | `/api/notes` | Bearer token | Create a note for the signed-in user |
| GET | `/api/notes/:id` | Bearer token | Read one of the signed-in user's notes |

## Register

POST `/api/auth/register`

```json
{
  "email": "alice@example.com",
  "password": "password123"
}
```

The response includes a JWT token. Passwords are hashed with bcrypt before storage.

## Login

POST `/api/auth/login` with the same email and password. The response includes a JWT token.

## Use protected routes

Add this HTTP header to protected requests:

```text
Authorization: Bearer YOUR_TOKEN
```

Example create-note body:

```json
{
  "title": "My private note",
  "body": "Only my account can access this note."
}
```

## Security and tests

- Passwords are stored as bcrypt hashes, never as plain text.
- JWTs are verified by authentication middleware.
- SQL statements use parameterized values.
- Note queries always filter by the authenticated user's ID.
- A user attempting to access another user's note receives 404.
- Error responses do not include stack traces.
- Jest and Supertest cover successful and unsuccessful paths, including registration, login, missing/invalid tokens, malformed input, and cross-user access.

## Project structure

- `src/app.js` — routes, authentication middleware and error handling.
- `src/db.js` — SQLite database setup.
- `src/server.js` — production server entry point.
- `test/auth.test.js` — automated API tests.
- `.env.example` — environment variable template.

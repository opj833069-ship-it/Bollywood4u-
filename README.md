# Bollywood4u full-stack starter

A responsive movie discovery website with an admin dashboard and SQLite database.

## Features
- Public movie catalog with search and category filter
- Individual movie detail pages
- Admin login
- Add, edit, delete movies
- Poster upload (JPG, PNG, WebP; max 4 MB) or poster URL
- Trailer and authorized streaming links
- SQLite persistence

## Requirements
Node.js 18+ (20+ recommended) and npm.

## Run locally
1. Extract this project folder.
2. In the project folder run `npm install`.
3. Copy `.env.example` to `.env`.
4. Change `SESSION_SECRET`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD` in `.env`.
5. Run `npm start`.
6. Open `http://localhost:3000`.
7. Admin dashboard: `http://localhost:3000/admin`.

The database is created automatically in `data/bollywood4u.sqlite`. Uploaded posters are stored in `uploads/`.

## Before production
- Set `NODE_ENV=production` and use HTTPS.
- Set a strong unique `SESSION_SECRET` and admin password.
- Use a persistent disk for SQLite and uploaded images, or migrate to managed PostgreSQL/object storage.
- Configure a persistent session store (the default Express MemoryStore is for development only).
- Add rate limiting, CSRF protection, backups, monitoring, and privacy/terms pages.
- Configure reverse proxy and secure cookies for your host.
- Only publish posters, trailers, and watch links you own or are licensed to use. This starter does not host copyrighted movie files.

## API
- `GET /api/movies?q=&category=`
- `GET /api/movies/:id`
- `POST /api/admin/login`
- `POST /api/admin/logout`
- `GET /api/admin/me`
- `POST /api/admin/movies` (multipart form)
- `PUT /api/admin/movies/:id` (multipart form)
- `DELETE /api/admin/movies/:id`

Admin routes require a logged-in session.

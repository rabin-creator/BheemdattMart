# BheemdattMart Backend Starter

This is the first backend foundation for BheemdattMart. It includes MongoDB connection, customer registration/login with hashed passwords and JWT, and seller application submission.

## 1. Requirements
- Node.js LTS
- MongoDB Atlas account (or a local MongoDB server)

## 2. Install
Open PowerShell in this folder:

```powershell
npm install
```

## 3. Configure environment
Copy `.env.example` to `.env`, then fill in:
- `MONGODB_URI`: your MongoDB connection string
- `JWT_SECRET`: a long random secret
- `CLIENT_URL`: `http://localhost:5173`

Never share your `.env` file or commit it to GitHub.

## 4. Run
```powershell
npm run dev
```

API runs at `http://localhost:5000`.

## 5. Test
- `GET /` — API health
- `POST /api/auth/register` — `{ "name": "Test User", "phone": "9800000000", "password": "testpass123" }`
- `POST /api/auth/login` — `{ "phone": "9800000000", "password": "testpass123" }`
- `GET /api/auth/me` — header `Authorization: Bearer YOUR_TOKEN`
- `POST /api/sellers/apply` — bearer token plus `{ "shopName": "Test Shop", "phone": "9800000000", "location": "Bhimdatta", "description": "General store" }`
- `GET /api/sellers/my-application` — bearer token

## Important
This is a starter API, not the complete production backend. Admin approval endpoints, product/order APIs, role-protected admin routes, validation hardening, rate limiting, and frontend integration are next. Do not deploy with placeholder secrets or expose database credentials.

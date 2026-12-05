# Step 1 Bootstrap Validation (Read-Only)

## 1. Source & Target Mapping
| Source (`backend/server.js`) | Target | Purpose |
| :--- | :--- | :--- |
| Lines 1–132 (dotenv, env checks) | `src/config/environment.js` | Env loading & `DEV_MODE` / `PRO_MONGO_URI` checks |
| Lines 160–165 (`new Razorpay`) | `src/config/integrations.js` | Razorpay client initialization |
| Lines 232–323 (Mongoose connect + retry) | `src/config/database.js` | `DEV_MODE` vs `PRO_MONGO_URI` & `BLOCK_PROD_FALLBACK` guard |
| Lines 133–196, 1477–1575 | `src/app.js` | Express app, middleware order, 21 route mounts, 404 & error handler |
| Lines 1604–1655 (`app.listen`, `gracefulShutdown`) | `src/server.js` | HTTP listen & `SIGINT`/`SIGTERM` shutdown |

## 2. Compatibility Preserved
- `npm start` (`node server.js`) & `npm dev` (`nodemon server.js`) preserved via thin root `backend/server.js` entry or `package.json` compatibility.
- Exact middleware & 21 route mount order preserved.

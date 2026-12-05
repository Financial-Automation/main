# Target Backend Architecture (Phase 3)

## 1. Application Bootstrap & Server Split
- `backend/src/server.js`: Process bootstrap, environment validation, MongoDB connection, HTTP server listen, graceful `SIGINT`/`SIGTERM` shutdown.
- `backend/src/app.js`: Express app setup, `compression`, `cors`, JSON body parsing (`50mb`), static `/uploads`, API route mounting, 404 handler, and centralized error middleware.

## 2. Configuration Management (`backend/src/config/`)
- `environment.js`: Centralized env loader (`DEV_MODE`, `DEV_MONGO_URI`, `PRO_MONGO_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `RAZORPAY_*`, `BLOCK_PROD_FALLBACK`).
- `database.js`: Mongoose connection manager with fail-closed production guard and reconnect logic.
- `integrations.js`: Razorpay, Gemini, Nodemailer, and Supabase client initialization.

## 3. Middleware Architecture (`backend/src/middleware/`)
- `authenticateUser`: Verifies JWT, attaches `req.user` (`userId`, `role`, `storeId`).
- `checkSubscription`: Validates active/trial subscription status.
- `checkModuleAccess(moduleKey)`: Enforces plan-level module permissions.
- `errorHandler`: Standardized JSON error formatting preserving existing HTTP status codes and `{ message }` contracts.

## 4. Module Layering (`backend/src/modules/<module>/`)
Each domain module follows:
- `*.routes.js` → HTTP endpoint definitions & middleware attachment
- `*.controller.js` → Request parsing, response formatting
- `*.service.js` → Business workflow orchestration & Python engine calls
- `*.repository.js` → Mongoose DB queries (single owner per collection)
- `*.validator.js` → Input validation

## 5. Testing Architecture (`backend/test/`)
- Keep `node --test --test-concurrency=1 test/*.test.js` with `mongodb-memory-server`.
- Organize into `unit/`, `integration/`, `golden-flow/`, and `parity/` tests.

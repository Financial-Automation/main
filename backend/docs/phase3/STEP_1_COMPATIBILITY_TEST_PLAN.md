# Step 1 Compatibility Test Plan

1. **App Initialization:** `src/app.js` exports Express app without side-effect `app.listen()` during unit tests.
2. **Environment Config:** `DEV_MODE=true` selects `DEV_MONGO_URI`; `DEV_MODE=false` requires `PRO_MONGO_URI`.
3. **MongoDB Lifecycle:** Connection succeeds on valid URI; `BLOCK_PROD_FALLBACK` prevents prod fallback in dev.
4. **Middleware Order:** `compression` → `json(50mb)` → `cors` → `/uploads` → routes → 404 → error handler.
5. **Route Availability:** All 21 `/api/*` prefixes respond with expected auth/401/200 behaviour.
6. **Existing Suite:** `cd backend && npm test` maintains baseline (130+ passing, 0 new failures).
7. **Graceful Shutdown:** `SIGINT`/`SIGTERM` closes HTTP server and Mongoose connection cleanly.

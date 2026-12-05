# Server Bootstrap Behaviour Baseline (`backend/server.js`)

## Exact Execution Order
1. **Env Loading:** `dotenv` loads `backend/.env` (`NODE_ENV !== "test" && CI !== "true"`).
2. **Middleware Registration:**
   - `compression()` (line 133)
   - Request logging / security headers middleware (line 136)
   - `express.json({ limit: '50mb' })` & `express.urlencoded({ limit: '50mb', extended: true })` (lines 167–168)
   - `cors(corsOptions)` (line 193)
   - `express.static("uploads")` at `/uploads` (line 196)
3. **Database Lifecycle:**
   - `isDevelopment = process.env.DEV_MODE === 'true'` (line 233)
   - `blockProdFallback = process.env.BLOCK_PROD_FALLBACK !== 'false'` (line 234)
   - Uses `DEV_MONGO_URI || "mongodb://127.0.0.1:27017/Financialautomation"` in dev, `PRO_MONGO_URI` in prod.
4. **Route Mounts (lines 1477–1497):** All 21 `/api/*` routers mounted in exact order, followed by 404 handler (line 1566) and global error handler (line 1574).
5. **Startup & Shutdown:** `app.listen(PORT, HOST)` (line 1604) with `SIGTERM` and `SIGINT` handlers (lines 1639–1640) calling `gracefulShutdown`.

# Step 2 Auth Inventory (Read-Only)

## Existing Auth & Middleware Files
- `backend/utils/authMiddleware.js`:
  - `authenticateUser(req, res, next)` (line 144) — verifies `Authorization: Bearer <token>`, checks `User` in DB, attaches `req.user` (`id`, `role`, `email`, etc.).
  - `checkSubscription(req, res, next)` (line 225) — validates `Subscription` & `Plan`, handles trial/expiry/downgrade, caches subscription state.
  - `checkModuleAccess(moduleName)` (line 338) — enforces plan-level module permissions.
  - `checkPlanLimit(userId, userRole, resourceType)` (line 411) — enforces resource limits per plan.
  - `invalidateUserCache(userId)`, `getSubscriptionCacheMetrics()`, `resetSubscriptionCacheMetrics()`.
- `backend/routes/authRoutes.js`: Auth endpoints (login, register, store auth, password reset).
- `backend/src/app.js`: Inline auth/subscription/Razorpay/plan endpoints.
- **Models:** `User.js`, `Plan.js`, `Subscription.js`.

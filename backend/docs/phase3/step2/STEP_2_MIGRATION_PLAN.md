# Step 2 Migration Plan

1. Extract `authMiddleware.js` into `src/middleware/auth.middleware.js` and `src/middleware/subscription.middleware.js` (keep `utils/authMiddleware.js` as re-export shim so existing routes never break).
2. Extract `routes/authRoutes.js` + inline auth routes from `src/app.js` into `src/modules/auth/` (`auth.routes.js`, `auth.controller.js`, `auth.service.js`).
3. Extract inline plan/subscription routes from `src/app.js` into `src/modules/subscription/`.
4. Add `test/step2AuthSubscription.test.js` and run full `npm test`.
5. Commit on `backend-restructure` (`1 commit`).

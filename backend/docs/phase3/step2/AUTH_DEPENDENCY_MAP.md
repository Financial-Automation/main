# Auth Dependency Map (Read-Only)

## Direct Callers of `utils/authMiddleware.js`
- `src/app.js`: Mounts `authenticateUser`, `checkSubscription`, `checkModuleAccess` on 20 of 21 `/api/*` route groups (`/api/purchase-templates` is mounted without them).
- Downstream routes importing `authenticateUser` / `checkPlanLimit`: `invoiceRoutes.js`, `purchaseInvoiceRoutes.js`, `inventoryRoutes.js`, `customerRoutes.js`, `aiRoutes.js`, etc.
- **Target Mapping:**
  - `utils/authMiddleware.js` → `src/middleware/auth.middleware.js` + `src/middleware/subscription.middleware.js` (keep `utils/authMiddleware.js` re-exporting for backward compatibility during migration).
  - `routes/authRoutes.js` + inline auth in `src/app.js` → `src/modules/auth/*`.
  - Inline subscription/plans in `src/app.js` → `src/modules/subscription/*`.

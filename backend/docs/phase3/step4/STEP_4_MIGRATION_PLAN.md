# Step 4 — Migration Plan (Read-Only)

1. Move `backend/routes/invoiceRoutes.js` → `backend/src/modules/invoice/invoice.routes.js` (using shared `authenticateUser` from `src/middleware/authMiddleware.js`).
2. Keep `backend/routes/invoiceRoutes.js` as a re-export shim (`export { default } from "../src/modules/invoice/invoice.routes.js";`).
3. Keep `backend/utils/invoiceCalculator.js` intact (or re-export from `src/modules/invoice/invoice.calculator.js`) with zero formula changes.
4. Run `cd backend && npm test` and commit on `backend-restructure`.

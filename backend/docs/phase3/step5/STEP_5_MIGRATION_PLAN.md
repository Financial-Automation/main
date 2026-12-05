# Step 5 — Migration Plan (Read-Only)

1. Extract `backend/routes/purchaseInvoiceRoutes.js` → `backend/src/modules/purchase-invoice/purchaseInvoice.routes.js` (using shared `authenticateUser` from `src/middleware/authMiddleware.js`).
2. Keep `backend/routes/purchaseInvoiceRoutes.js` as a re-export shim (`export { default }` & `export *`).
3. Add `backend/test/step5PurchaseInvoice.test.js` and run `cd backend && npm test`.
4. Commit on `backend-restructure`.

# Step 5 — Golden Test Plan

- Verify `routes/purchaseInvoiceRoutes.js` shim re-exports `src/modules/purchase-invoice/purchaseInvoice.routes.js`.
- Verify `PurchaseInvoice` model registration, `InventoryItem` stock increase/reversal, supplier payment `balance` update, bookkeeping entry creation/removal, and `npm test` (0 new failures).

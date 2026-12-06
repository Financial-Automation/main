# Step 5 — Purchase Invoice File Inventory (Read-Only)

- **Route File:** `backend/routes/purchaseInvoiceRoutes.js` (639 lines, 8 endpoints, mounted at `/api/purchase-invoice` in `src/app.js` line 1492).
- **Templates:** `backend/routes/purchaseInvoiceTemplateRoutes.js`, `backend/models/PurchaseInvoiceTemplate.js`.
- **Models:** Inline `PurchaseInvoice` schema/model in `purchaseInvoiceRoutes.js`, `InventoryItem.js`, `BookkeepingEntry.js`.
- **Frontend:** `src/pages/Inventory.tsx` (purchase invoice tab), `src/pages/PublicPurchaseInvoiceView.tsx`, `src/pages/PurchaseInvoiceTemplateEditor.tsx`.

# Step 4 — Sales Invoice File Inventory (Read-Only)

- **Route File:** `backend/routes/invoiceRoutes.js` (1,476 lines, 14 endpoints, mounted at `/api/invoice` in `src/app.js` line 1489).
- **Calculator:** `backend/utils/invoiceCalculator.js` (483 lines) — authoritative Node.js invoice & GST math.
- **Models:** `backend/models/Invoice.js` (175 lines), `Customer.js`, `InventoryItem.js`, `BookkeepingEntry.js`, `Payment.js`.
- **Frontend Mirror:** `src/utils/invoiceCalculator.ts` (used by `src/pages/AutomationInvoice.tsx` for live UI preview).
- **Legacy Python Script:** `backend/automation_of_invoice_ui_ai.py`.
- **Tests:** `backend/test/invoiceCalculator.test.js`, `invoiceIncrementalPayment.test.js`, `invoicePaymentReconciliation.test.js`.

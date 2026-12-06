# Step 5 — Purchase Invoice Calculation Audit (Read-Only)

- Purchase invoice totals, GST (CGST/SGST/IGST, ITC), and `balance` are currently computed in `src/pages/Inventory.tsx` (frontend preview) and persisted/validated in `purchaseInvoiceRoutes.js`.
- **Note:** Purchase `paymentMethod` enum validation (`'credit'` issue documented in Phase 2) must be preserved/documented separately unless explicitly approved to fix.

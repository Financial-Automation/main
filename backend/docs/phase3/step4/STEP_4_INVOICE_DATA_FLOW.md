# Step 4 — Sales Invoice Data Flow (Read-Only)

1. **Create (`POST /create`):** Validates & recalculates totals via `invoiceCalculator.js`, saves `Invoice`, posts `accountingEngine.processInvoiceEvent`, updates bookkeeping, invalidates finance cache.
2. **Edit (`PUT /:id`):** Recalculates totals, updates `Invoice`, updates accounting/bookkeeping & cache.
3. **Delete (`DELETE /:id`):** Restores `InventoryItem` stock quantities, removes/reverses bookkeeping & accounting entries, invalidates cache.
4. **Status / Payment (`PATCH /:id/status`):** Updates `paidAmount`, `balanceDue`, and status (`paid` / `partial` / `pending`), posts payment accounting event.

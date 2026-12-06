# Critical Flow Test Plan (Phase 2)

## End-to-End Financial Chain
1. **Purchase Invoice Creation:** Create purchase invoice → verify supplier payable increases, ITC GST recorded, and `StockMovement` + `Inventory` stock quantity increases.
2. **Sales Invoice Creation:** Create sales invoice (intra-state & inter-state) → verify CGST/SGST vs IGST split, `balanceDue`, `Accounts Receivable` increase, and stock deduction.
3. **Partial & Full Payment:** Apply partial payment → verify `balanceDue` decreases and status becomes `partial`; apply remaining payment → status becomes `paid` and `Accounts Receivable` drops to `0`.
4. **Bookkeeping & COGS:** Verify `BookkeepingEntry` and `JournalEntry` double-entry debit/credit balance and COGS recognition.
5. **Financial Statements & Dashboard:** Verify `Profit & Loss`, `Balance Sheet`, `Cash Flow`, `Financial Ratios`, and `Dashboard` metrics all reconcile with zero discrepancy.
6. **Negative & Boundary Cases:** Duplicate invoice numbers, overpayments, negative stock, expired subscription (`403`), and cross-tenant access (`403`/`404`).

# Step 4 — Calculation Ownership Audit (Read-Only)

- **Authoritative Owner (Current):** `backend/utils/invoiceCalculator.js` (`roundDec(val, 2)`, `determineIsInterState`, `calculateLineItem`, `calculateInvoiceTotals`, `validateAndRecalculateInvoice`, `calculateAndValidateInvoice`).
- **Frontend Preview:** `src/utils/invoiceCalculator.ts` (mirrors Node.js rules for instant UI preview; server recalculates on save).
- **Target Architecture:** Keep `invoiceCalculator.js` authoritative during Step 4 structural migration; do not switch to Python until parity tests pass with 0.00 variance.

# Pull Request: Backend Modularization & Python Financial Engine Migration (`backend-restructure` → `main`)

## Summary (Steps 1–10)
- **Bootstrap & Config (Step 1):** Extracted `src/app.js`, `src/server.js`, `src/config/{environment,database,integrations}.js`.
- **Auth & Subscription (Step 2):** Extracted `src/middleware/authMiddleware.js` with cache & single-flight coalescing.
- **Inventory (Step 3):** Extracted `models/InventoryItem.js` and modularized `src/modules/inventory/`.
- **Sales & Purchase Invoices (Steps 4–5):** Migrated to `src/modules/{invoice,purchase-invoice}/` + `python-engine/invoice_engine.py` (`Decimal`).
- **Bookkeeping & Tax/GST (Step 6):** Migrated to `src/modules/{bookkeeping,tax}/` + `bookkeeping_engine.py` & `gst_engine.py`.
- **Statements, Ratios & Remaining Modules (Steps 7–8):** Migrated `reports`, `payroll`, `bank-reconciliation`, `fraud-detection`, `ai` + Python engines.
- **Verification (Steps 9–10):** 151/152 backend tests pass (1 known `GEMINI_API_KEY` env test), `tsc --noEmit` 0 errors, `vite build` clean.
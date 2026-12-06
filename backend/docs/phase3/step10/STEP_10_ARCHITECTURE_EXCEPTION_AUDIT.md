# Step 10 Architecture Exception Audit
1. `src/utils/invoiceCalculator.ts` — Non-authoritative UI preview only (Low risk; server recalculates on save).
2. `backend/utils/financeAggregator.js` — MongoDB aggregation + cache layer (Low risk; covered by 151/152 passing tests).
3. `civilRoutes.js` / `civilEngineeringRoutes.js` — Intentionally excluded non-financial-automation domain.
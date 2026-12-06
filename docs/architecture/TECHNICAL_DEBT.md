# Technical Debt
1. `src/pages/Inventory.tsx` (~5,000 lines) can be further split into tab sub-components.
2. `src/utils/invoiceCalculator.ts` remains as non-authoritative UI preview.
3. `backend/utils/financeAggregator.js` performs MongoDB aggregation alongside Python engines.
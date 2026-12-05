# Step 9 Remaining Technical Debt
1. `src/utils/invoiceCalculator.ts` frontend preview mirror still exists alongside `POST /api/invoice/calculate`.
2. `backend/utils/financeAggregator.js` still performs Node-side MongoDB aggregation alongside Python engines.
3. `/api/purchase-templates` route mount in `src/app.js` lacks `authenticateUser`.
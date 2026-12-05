# Step 4 — Sales Invoice Dependency Map (Read-Only)

- `invoiceRoutes.js` → `invoiceCalculator.js` (`calculateAndValidateInvoice`, `validateAndRecalculateInvoice`), `Invoice.js`, `InventoryItem.js` (stock restore on delete), `accountingEngine.js` (`processInvoiceEvent`), `bookkeepingHelper.js`, `financeAggregator.js` (`invalidateFinanceCache`).
- `invoiceRoutes.js` also defines a local `verifyToken` middleware alongside `src/app.js` `authenticateUser` + `checkSubscription` + `checkModuleAccess("invoice")`.

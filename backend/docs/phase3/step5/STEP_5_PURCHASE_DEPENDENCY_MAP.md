# Step 5 — Purchase Invoice Dependency Map (Read-Only)

- `purchaseInvoiceRoutes.js` → `InventoryItem.js` (create/increment/reverse stock), `bookkeepingHelper.js` (`upsertAutomatedBookkeepingEntry`, `removeAutomatedBookkeepingEntry`), `financeAggregator.js` (`invalidateFinanceCache`).
- Defines local `verifyToken` middleware alongside `src/app.js` `authenticateUser` + `checkSubscription` + `checkModuleAccess("invoice")`.

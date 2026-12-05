# Complete Dependency Map (Phase 3)

## Core Module Dependencies
- `invoice` → `inventory` (stock deduction), `accounting` (`processInvoiceEvent`), `bookkeeping` (`upsertAutomatedBookkeepingEntry`), `reports` (`invalidateFinanceCache`).
- `purchase-invoice` → `inventory` (stock creation/update), `bookkeeping` (`upsertAutomatedBookkeepingEntry`), `tax` (ITC), `reports` (`invalidateFinanceCache`).
- `payments` → `invoice` / `purchase-invoice` (balanceDue & status update), `accounting`, `reports` (`invalidateFinanceCache`).
- `reports` (`financeAggregator`) → reads `Invoice`, `PurchaseInvoice`, `BookkeepingEntry`, `StockMovement`, `JournalEntry`, `LedgerAccount` (read-only aggregation).
- `ai` (`cfoTools`) → calls `reports` (`getFinanceMetrics`, `getLiveBalanceSheet`, `getGstAnalytics`), `inventory`, `payroll`.

## Circular Dependencies & Cross-Module Writes Identified
1. **Risk:** `accountingEngine.js` updates `FinancialRatios` while `financialRatiosRoutes.js` calls `accountingEngine.js`. **Fix:** Move ratio persistence into `reports/ratios.service.js` and keep `accounting` focused on `JournalEntry` + `LedgerAccount`.
2. **Risk:** `invoiceRoutes.js` and `purchaseInvoiceRoutes.js` directly mutate `Inventory` / `StockMovement` collections. **Fix:** Route all stock mutations through `inventory.service.js`.

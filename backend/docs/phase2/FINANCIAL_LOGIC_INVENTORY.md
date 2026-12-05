# Financial Logic Inventory (Phase 2)

## 1. Invoice & Tax Calculation (`backend/utils/invoiceCalculator.js`)
- `roundDec(val, decimals = 2)`: Standard decimal rounding helper used across all invoice & tax math.
- `normalizeState(state)` & `determineIsInterState(placeOfSupply, sellerState = "Tamil Nadu")`: Determines intra-state (`CGST + SGST`) vs inter-state (`IGST`).
- `calculateLineItem(item, isInterState = false)`: Computes line subtotal, discount, taxable value, CGST/SGST/IGST, and line total.
- `calculateInvoiceTotals(...)`: Aggregates line items, shipping, invoice-level discount, tax totals, and grand total.
- `validateAndRecalculateInvoice(invoiceData, sellerState)` / `calculateAndValidateInvoice(invoiceData)`: Authoritative server-side recalculation before saving invoices.
- **Callers:** `routes/invoiceRoutes.js`, `routes/purchaseInvoiceRoutes.js`, `test/invoiceCalculator.test.js`.

## 2. Accounting Engine (`backend/utils/accountingEngine.js`)
- `seedDefaultAccounts(userId)`: Seeds default Chart of Accounts (`LedgerAccount`) per tenant.
- `updateFinancialRatios(userId)`: Recomputes financial ratios from ledger & statement totals.
- `processInvoiceEvent(invoiceId, eventType, extraData)`: Posts double-entry `JournalEntry` records for invoice creation, payment, and cancellation.
- **Callers:** `routes/invoiceRoutes.js`, `routes/purchaseInvoiceRoutes.js`, `routes/financialRatiosRoutes.js`.

## 3. Financial Aggregation & Statements (`backend/utils/financeAggregator.js`)
- `invalidateFinanceCache(userId)`: Clears per-user cached metrics after mutations.
- `resolvePeriod(period)`: Converts period keys (`this-month`, `last-month`, `this-quarter`, `this-year`, etc.) into `[start, end]` date ranges.
- `getFinanceMetrics(userId, start, end)`: Computes Revenue, Expenses, COGS, Net Profit, Total Receivables, Total Payables.
- `getLiveBalanceSheet(userId, period)`: Computes Assets, Liabilities, and Equity balances.
- `getGstAnalytics(userId, period)`: Computes Output GST, Input Tax Credit (ITC), and Net GST Payable.
- **Callers:** `server.js` (dashboard), `routes/profitLossRoutes.js`, `routes/balanceSheetRoutes.js`, `routes/taxRoutes.js`, `utils/cfoTools.js`.

## 4. Bookkeeping Automation (`backend/utils/bookkeepingHelper.js`)
- `upsertAutomatedBookkeepingEntry(...)`: Creates or updates automated `BookkeepingEntry` records linked by `referenceId`.
- `removeAutomatedBookkeepingEntry({ userId, referenceId })`: Removes linked automated bookkeeping entries on deletion/reversal.
- **Callers:** `routes/invoiceRoutes.js`, `routes/purchaseInvoiceRoutes.js`, `routes/inventoryRoutes.js`.

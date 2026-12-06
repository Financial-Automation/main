# Step 6 Dependency Map

- `bookkeeping.routes.js` → `authenticateUser`, `BookkeepingEntry`, `Category`, `callPythonEngine("bookkeeping", ...)`.
- `tax.routes.js` → `GstTransaction`, `financeAggregator.js`, `callPythonEngine("gst", ...)`.
- `bookkeepingHelper.js` & `accountingEngine.js` preserved for `invoice.routes.js` & `purchaseInvoice.routes.js`.

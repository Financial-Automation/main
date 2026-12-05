# Step 3 — Inventory Module Pre-Implementation Validation (Read-Only)

## 1. Inventory Files & Models
- **Route File:** `backend/routes/inventoryRoutes.js` (736 lines, mounted at `/api/inventory` in `src/app.js` line 1486 with `authenticateUser`, `checkSubscription`, `checkModuleAccess("inventory")`).
- **Inline Model Coupling Risk:** `InventoryItem` schema & model are defined **inline** inside `inventoryRoutes.js` (lines 25–49) instead of `backend/models/`.
- **Separate Models Used:** `Sale.js`, `Category.js`, `BookkeepingEntry.js`, `StockMovement.js` (used by `accountingEngine.js`).
- **Utilities:** `utils/inventoryInstrumentation.js`, `utils/bookkeepingHelper.js`, `utils/financeAggregator.js`.
- **Legacy Python Script:** `backend/inventory_management_ui_ai.py` (116 lines).

## 2. Endpoints in `inventoryRoutes.js` (13 routes)
- `GET /instrumentation-stats`, `POST /instrumentation-reset`
- `POST /add`, `GET /low-stock`, `GET /all`, `POST /sell/:id`, `GET /sales`, `DELETE /:id`
- `GET /categories`, `POST /categories`, `DELETE /categories/:id`
- `POST /reserve/:id`, `POST /restore/:id`

## 3. Critical Data Flows Traced
1. **Purchase → Inventory:** `purchaseInvoiceRoutes.js` (POST/PUT/DELETE) directly calls `mongoose.model("InventoryItem")` to create/increment/reverse stock.
2. **Sales Invoice → Inventory:** Frontend/app calls `POST /api/inventory/reserve/:id` (deduct) & `POST /api/inventory/restore/:id`; `invoiceRoutes.js` (line 842) directly restores `InventoryItem` stock on delete. Direct POS sales use `POST /api/inventory/sell/:id` (creates `Sale` + decrements `InventoryItem`).
3. **Stock Adjustment / Add / Delete → Bookkeeping:** `inventoryRoutes.js` calls `upsertAutomatedBookkeepingEntry` & `removeAutomatedBookkeepingEntry` (`utils/bookkeepingHelper.js`) + `invalidateFinanceCache`.
4. **Inventory → COGS & Accounting:** `accountingEngine.js` (lines 288, 580) logs `StockMovement`; `financeAggregator.js` (line 224) computes COGS from `BookkeepingEntry` (`Inventory Stock` + `Cost of Goods Sold` + `COGS`).
5. **Inventory → Balance Sheet, GST, Dashboard & CFO:** `financeAggregator.js` computes `currentInventoryValuation = sum(quantity * (costPrice || price))` (line 416) and includes `Sale` records in GST analytics (line 511); `cfoTools.js` exposes `get_inventory_valuation`.

## 4. Key Risks Before Migration
- Extracting `InventoryItem` into `backend/models/InventoryItem.js` (imported by `inventory`, `purchaseInvoice`, `invoice`, and `financeAggregator`) will remove load-order fragility without altering MongoDB collection names or schemas.
- `inventoryRoutes.js` contains a duplicate local `verifyToken` middleware (lines 52–67) that must remain behaviour-compatible until auth cleanup is approved.

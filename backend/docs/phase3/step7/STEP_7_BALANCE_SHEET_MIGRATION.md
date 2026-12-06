# Step 7 Balance Sheet Migration
Migrated `balanceSheetRoutes.js` → `src/modules/reports/balanceSheet.routes.js` + shim; `balance_sheet_engine.py` validates `totalAssets == totalLiabilities + equity`.
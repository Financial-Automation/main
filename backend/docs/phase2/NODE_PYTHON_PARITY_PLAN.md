# Node.js vs Python Calculation Parity Plan (Phase 2)

## Authoritative Migration Rules
1. **Decimal Precision:** All Python engines must use `decimal.Decimal` with `ROUND_HALF_UP` matching `roundDec(val, 2)` in `backend/utils/invoiceCalculator.js`.
2. **Parity Gate:** Before removing any Node.js formula in `invoiceCalculator.js`, `accountingEngine.js`, or `financeAggregator.js`, a parity test suite must run identical JSON inputs through both Node.js and Python and assert **0.00 variance**.
3. **Target Engines:**
   - `invoice_engine.py` ↔ `invoiceCalculator.js`
   - `gst_engine.py` ↔ `financeAggregator.js` (`getGstAnalytics`)
   - `profit_loss_engine.py` & `balance_sheet_engine.py` ↔ `financeAggregator.js` (`getFinanceMetrics`, `getLiveBalanceSheet`)
   - `financial_ratios_engine.py` ↔ `accountingEngine.js` (`updateFinancialRatios`)

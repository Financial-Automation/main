import test from "node:test";
import assert from "node:assert/strict";
import { callPythonEngine } from "../src/integrations/python-engine/pythonBridge.js";
import plMod from "../src/modules/reports/profitLoss.routes.js";
import plShim from "../routes/profitLossRoutes.js";
import bsMod from "../src/modules/reports/balanceSheet.routes.js";
import bsShim from "../routes/balanceSheetRoutes.js";
import cfMod from "../src/modules/reports/cashflow.routes.js";
import cfShim from "../routes/cashflowRoutes.js";
import cfsMod from "../src/modules/reports/cashFlowStatement.routes.js";
import cfsShim from "../routes/cashFlowStatementRoutes.js";
import frMod from "../src/modules/reports/financialRatios.routes.js";
import frShim from "../routes/financialRatiosRoutes.js";

test("Step 7: all 5 financial statement and ratio route shims re-export modular routers", () => {
  assert.equal(plMod, plShim);
  assert.equal(bsMod, bsShim);
  assert.equal(cfMod, cfShim);
  assert.equal(cfsMod, cfsShim);
  assert.equal(frMod, frShim);
});

test("Step 7: Python profit_loss, balance_sheet, cash_flow, and financial_ratios engines calculate accurately", async () => {
  const pl = await callPythonEngine("profit_loss", "calculate", {
    revenue: 10000,
    cogs: 4000,
    operatingExpenses: 2500,
    otherIncome: 500,
    otherExpenses: 0,
  });
  assert.equal(pl.grossProfit, 6000);
  assert.equal(pl.operatingIncome, 3500);
  assert.equal(pl.netProfit, 4000);

  const bs = await callPythonEngine("balance_sheet", "calculate", {
    currentAssets: 6000,
    nonCurrentAssets: 4000,
    currentLiabilities: 2000,
    nonCurrentLiabilities: 3000,
    equity: 5000,
  });
  assert.equal(bs.totalAssets, 10000);
  assert.equal(bs.totalLiabilities, 5000);
  assert.equal(bs.balanced, true);

  const cf = await callPythonEngine("cash_flow", "calculate", {
    openingCash: 1000,
    operatingCashFlow: 3000,
    investingCashFlow: -500,
    financingCashFlow: 0,
  });
  assert.equal(cf.netCashFlow, 2500);
  assert.equal(cf.closingCash, 3500);

  const ratios = await callPythonEngine("financial_ratios", "calculate", {
    currentAssets: 6000,
    inventory: 1000,
    currentLiabilities: 2000,
    totalLiabilities: 5000,
    equity: 5000,
    revenue: 10000,
    grossProfit: 6000,
    netProfit: 4000,
  });
  assert.equal(ratios.currentRatio, 3);
  assert.equal(ratios.quickRatio, 2.5);
  assert.equal(ratios.grossMargin, 60);
  assert.equal(ratios.netMargin, 40);
  assert.equal(ratios.debtToEquity, 1);
});

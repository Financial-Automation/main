import test from "node:test";
import assert from "node:assert/strict";
import { callPythonEngine } from "../src/integrations/python-engine/pythonBridge.js";
import bkModuleRouter from "../src/modules/bookkeeping/bookkeeping.routes.js";
import bkShimRouter from "../routes/bookkeepingRoutes.js";
import taxModuleRouter from "../src/modules/tax/tax.routes.js";
import taxShimRouter from "../routes/taxRoutes.js";

test("Step 6: bookkeeping and tax route shims re-export modular routers", () => {
  assert.equal(bkModuleRouter, bkShimRouter);
  assert.equal(taxModuleRouter, taxShimRouter);
});

test("Step 6: Python bookkeeping engine calculates summary and validates journal debit/credit balance", async () => {
  const summary = await callPythonEngine("bookkeeping", "calculate_summary", {
    entries: [
      { type: "income", amount: 1500.5, category: "Sales" },
      { type: "expense", amount: 400.25, category: "Rent" },
    ],
  });
  assert.equal(summary.totalIncome, 1500.5);
  assert.equal(summary.totalExpense, 400.25);
  assert.equal(summary.netBalance, 1100.25);

  const balanced = await callPythonEngine("bookkeeping", "validate_journal_balance", {
    lines: [
      { debit: 1000, credit: 0 },
      { debit: 0, credit: 1000 },
    ],
  });
  assert.equal(balanced.balanced, true);
  assert.equal(balanced.difference, 0);

  const unbalanced = await callPythonEngine("bookkeeping", "validate_journal_balance", {
    lines: [
      { debit: 1000, credit: 0 },
      { debit: 0, credit: 900 },
    ],
  });
  assert.equal(unbalanced.balanced, false);
  assert.equal(unbalanced.difference, 100);
});

test("Step 6: Python GST engine calculates Output GST, Input ITC, and Net GST Payable", async () => {
  const gst = await callPythonEngine("gst", "calculate_gst_summary", {
    sales: [{ cgst: 90, sgst: 90, igst: 0 }, { cgst: 0, sgst: 0, igst: 180 }],
    purchases: [{ cgst: 45, sgst: 45, igst: 0 }],
  });
  assert.equal(gst.outputCgst, 90);
  assert.equal(gst.outputSgst, 90);
  assert.equal(gst.outputIgst, 180);
  assert.equal(gst.totalOutputGst, 360);
  assert.equal(gst.totalInputGst, 90);
  assert.equal(gst.netGstPayable, 270);
});

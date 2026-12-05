import test from "node:test";
import assert from "node:assert/strict";
import { callPythonEngine } from "../src/integrations/python-engine/pythonBridge.js";
import prMod from "../src/modules/payroll/payroll.routes.js";
import prShim from "../routes/payrollRoutes.js";
import brMod from "../src/modules/bank-reconciliation/bankReconciliation.routes.js";
import brShim from "../routes/bankReconciliationRoutes.js";
import fdMod from "../src/modules/fraud-detection/fraudDetection.routes.js";
import fdShim from "../routes/fraudDetectionRoutes.js";
import aiMod from "../src/modules/ai/ai.routes.js";
import aiShim from "../routes/aiRoutes.js";

test("Step 8: payroll, bank-reconciliation, fraud-detection, and ai shims re-export modular routers", () => {
  assert.equal(prMod, prShim);
  assert.equal(brMod, brShim);
  assert.equal(fdMod, fdShim);
  assert.equal(aiMod, aiShim);
});

test("Step 8: Python payroll, bank_reconciliation, and fraud_detection engines calculate accurately", async () => {
  const pay = await callPythonEngine("payroll", "calculate", {
    basicSalary: 30000,
    hra: 10000,
    allowances: 5000,
    bonus: 0,
    pf: 1800,
    esi: 0,
    tds: 1200,
    otherDeductions: 0,
  });
  assert.equal(pay.grossSalary, 45000);
  assert.equal(pay.totalDeductions, 3000);
  assert.equal(pay.netSalary, 42000);

  const rec = await callPythonEngine("bank_reconciliation", "reconcile", {
    bankTransactions: [{ amount: 1000 }, { amount: 500 }],
    bookTransactions: [{ amount: 1000 }, { amount: 250 }],
  });
  assert.equal(rec.matchedCount, 1);
  assert.equal(rec.unmatchedCount, 1);
  assert.equal(rec.difference, 250);

  const fraud = await callPythonEngine("fraud_detection", "score", {
    amount: 50000,
    averageAmount: 5000,
    isDuplicate: true,
  });
  assert.equal(fraud.riskScore, 90);
  assert.equal(fraud.riskLevel, "high");
});

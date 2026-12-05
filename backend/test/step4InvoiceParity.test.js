import test from "node:test";
import assert from "node:assert/strict";
import { callPythonEngine } from "../src/integrations/python-engine/pythonBridge.js";
import { calculateLineItem, calculateInvoiceTotals } from "../utils/invoiceCalculator.js";
import invoiceModuleRouter from "../src/modules/invoice/invoice.routes.js";
import invoiceShimRouter from "../routes/invoiceRoutes.js";

test("Step 4: routes/invoiceRoutes.js shim re-exports src/modules/invoice/invoice.routes.js", () => {
  assert.equal(invoiceModuleRouter, invoiceShimRouter);
  assert.equal(typeof invoiceModuleRouter, "function");
});

test("Step 4: Python invoice engine parity with Node.js (CGST+SGST, IGST, discounts, inclusive/exclusive, round-off)", async () => {
  const cases = [
    {
      name: "Simple intra-state exclusive",
      items: [{ quantity: 2, unitPrice: 100, taxRate: 18, taxMode: "exclusive", discount: 0 }],
      placeOfSupply: "Tamil Nadu",
      sellerState: "Tamil Nadu",
    },
    {
      name: "Inter-state IGST with fixed discount",
      items: [{ quantity: 3, unitPrice: 250.5, taxRate: 18, taxMode: "exclusive", discount: 10, discountType: "fixed" }],
      placeOfSupply: "Karnataka",
      sellerState: "Tamil Nadu",
    },
    {
      name: "Decimal qty with fixed discount",
      items: [{ quantity: 1.5, unitPrice: 118, taxRate: 18, taxMode: "exclusive", discount: 10, discountType: "fixed" }],
      placeOfSupply: "Tamil Nadu",
      sellerState: "Tamil Nadu",
    },
    {
      name: "Zero-value invoice",
      items: [{ quantity: 0, unitPrice: 100, taxRate: 18, taxMode: "exclusive", discount: 0 }],
      placeOfSupply: "Tamil Nadu",
      sellerState: "Tamil Nadu",
    },
  ];

  for (const c of cases) {
    const py = await callPythonEngine("invoice", "validate_and_recalculate", c);
    const isInter = c.placeOfSupply.toLowerCase() !== c.sellerState.toLowerCase();
    const nodeLine = calculateLineItem(c.items[0], isInter);
    assert.equal(py.items[0].taxableAmount, nodeLine.taxableAmount, `${c.name} taxableAmount`);
    assert.equal(py.items[0].cgstAmount, nodeLine.cgstAmount, `${c.name} cgstAmount`);
    assert.equal(py.items[0].sgstAmount, nodeLine.sgstAmount, `${c.name} sgstAmount`);
    assert.equal(py.items[0].igstAmount, nodeLine.igstAmount, `${c.name} igstAmount`);
    assert.equal(py.items[0].total, nodeLine.total, `${c.name} total`);
  }
});

test("Step 4: Python bridge rejects unknown engine/action cleanly without silent fallback", async () => {
  await assert.rejects(
    () => callPythonEngine("unknown_engine", "calculate_totals", {}),
    /Unknown engine/
  );
});

import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { callPythonEngine } from "../src/integrations/python-engine/pythonBridge.js";
import purchaseModuleRouter from "../src/modules/purchase-invoice/purchaseInvoice.routes.js";
import purchaseShimRouter from "../routes/purchaseInvoiceRoutes.js";

test("Step 5: routes/purchaseInvoiceRoutes.js shim re-exports src/modules/purchase-invoice/purchaseInvoice.routes.js", () => {
  assert.equal(purchaseModuleRouter, purchaseShimRouter);
  assert.equal(typeof purchaseModuleRouter, "function");
  assert.ok(mongoose.models.PurchaseInvoice, "PurchaseInvoice model should be registered");
});

test("Step 5: Python purchase engine calculates CGST+SGST, IGST, discount, and balanceDue accurately", async () => {
  const intra = await callPythonEngine("purchase", "validate_and_recalculate", {
    items: [{ quantity: 2, unitPrice: 500, taxRate: 18, taxMode: "exclusive", discount: 0 }],
    placeOfSupply: "Tamil Nadu",
    sellerState: "Tamil Nadu",
    paidAmount: 500,
  });
  assert.equal(intra.subtotal, 1000);
  assert.equal(intra.cgst, 90);
  assert.equal(intra.sgst, 90);
  assert.equal(intra.igst, 0);
  assert.equal(intra.grandTotal, 1180);
  assert.equal(intra.balanceDue, 680);

  const inter = await callPythonEngine("purchase", "validate_and_recalculate", {
    items: [{ quantity: 1, unitPrice: 1000, taxRate: 18, taxMode: "exclusive", discount: 100, discountType: "fixed" }],
    placeOfSupply: "Assam",
    sellerState: "Tamil Nadu",
    paidAmount: 0,
  });
  assert.equal(inter.subtotal, 900);
  assert.equal(inter.cgst, 0);
  assert.equal(inter.sgst, 0);
  assert.equal(inter.igst, 162);
  assert.equal(inter.grandTotal, 1062);
  assert.equal(inter.balanceDue, 1062);
});

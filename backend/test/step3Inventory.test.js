import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import InventoryItem from "../models/InventoryItem.js";
import inventoryModuleRouter from "../src/modules/inventory/inventory.routes.js";
import inventoryShimRouter from "../routes/inventoryRoutes.js";

test("Step 3: InventoryItem model is registered and matches mongoose.model('InventoryItem')", () => {
  assert.equal(InventoryItem.modelName, "InventoryItem");
  assert.equal(mongoose.model("InventoryItem"), InventoryItem);
  for (const field of ["userId", "itemName", "sku", "quantity", "price", "costPrice", "gstRate", "minStockLevel"]) {
    assert.ok(InventoryItem.schema.path(field), `Missing schema field: ${field}`);
  }
});

test("Step 3: routes/inventoryRoutes.js shim re-exports src/modules/inventory/inventory.routes.js", () => {
  assert.equal(inventoryModuleRouter, inventoryShimRouter);
  assert.equal(typeof inventoryModuleRouter, "function");
});

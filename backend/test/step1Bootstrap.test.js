import test from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import { PORT, HOST, isDevelopment, blockProdFallback } from "../src/config/environment.js";
import { connectDatabase, scheduleReconnect } from "../src/config/database.js";
import { razorpay } from "../src/config/integrations.js";

test("Step 1: src/config/environment.js exports required bootstrap config", () => {
  assert.ok(PORT);
  assert.ok(HOST);
  assert.equal(typeof isDevelopment, "boolean");
  assert.equal(typeof blockProdFallback, "boolean");
});

test("Step 1: src/config/database.js exports connectDatabase and scheduleReconnect", () => {
  assert.equal(typeof connectDatabase, "function");
  assert.equal(typeof scheduleReconnect, "function");
});

test("Step 1: src/config/integrations.js exports razorpay client", () => {
  assert.ok(razorpay);
  assert.equal(typeof razorpay.orders, "object");
});

test("Step 1: src/app.js exports Express app without side-effect listen", () => {
  assert.equal(typeof app, "function");
  assert.equal(typeof app.use, "function");
});

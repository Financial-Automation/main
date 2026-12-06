import test from "node:test";
import assert from "node:assert/strict";
import * as srcMw from "../src/middleware/authMiddleware.js";
import * as shimMw from "../utils/authMiddleware.js";

test("Step 2: src/middleware/authMiddleware.js and utils/authMiddleware.js shim export identical functions", () => {
  for (const fn of [
    "authenticateUser",
    "checkSubscription",
    "checkModuleAccess",
    "checkPlanLimit",
    "invalidateUserCache",
    "getSubscriptionCacheMetrics",
    "resetSubscriptionCacheMetrics",
  ]) {
    assert.equal(typeof srcMw[fn], "function");
    assert.equal(srcMw[fn], shimMw[fn]);
  }
});

test("Step 2: authenticateUser rejects missing Authorization header with 401", async () => {
  const req = { headers: {}, path: "/api/invoice" };
  let statusCode = null;
  let body = null;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };
  let nextCalled = false;
  await srcMw.authenticateUser(req, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(statusCode, 401);
  assert.ok(body && body.message);
});

test("Step 2: subscription cache metrics reset and read cleanly", () => {
  srcMw.resetSubscriptionCacheMetrics();
  const metrics = srcMw.getSubscriptionCacheMetrics();
  assert.equal(typeof metrics.hits, "number");
  assert.equal(typeof metrics.misses, "number");
});

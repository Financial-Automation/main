import test from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import express from "express";
import aiRoutes, { setGeminiClientOverride } from "../routes/aiRoutes.js";
import User from "../models/User.js";
import Invoice from "../models/Invoice.js";
import { getPurchaseInvoiceModel } from "../utils/financialTools.js";

let mongod;
let app;
let server;
let serverPort;
let authToken;
const testUserId = new mongoose.Types.ObjectId();

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  await User.create({
    _id: testUserId,
    email: "cfo_test@saaiss.in",
    password: "Password123!",
    name: "SaaISS Test Owner",
    sellerName: "SaaISS Solutions Pvt Ltd",
    sellerGSTIN: "33AAAAA0000A1Z5",
    role: "admin",
  });

  const now = new Date();
  const thisMonthDate = new Date(now.getFullYear(), now.getMonth(), Math.min(now.getDate(), 10));

  await Invoice.create({
    userId: testUserId,
    businessName: "SaaISS Enterprise",
    customerName: "Acme Corp",
    invoiceNumber: "INV-2026-999",
    invoiceDate: thisMonthDate,
    subtotal: 42372.88,
    taxAmount: 7627.12,
    grandTotal: 50000,
    amountPaid: 20000,
    balanceDue: 30000,
    status: "sent",
    paymentStatus: "partial",
  });

  const PurchaseInvoice = getPurchaseInvoiceModel();
  await PurchaseInvoice.create({
    userId: testUserId,
    supplierName: "Vendor X",
    billNo: "BILL-2026-999",
    total: 25000,
    balance: 15000,
    status: "pending",
    billDate: thisMonthDate,
  });

  const secret = process.env.JWT_SECRET || "0069cff5788a79456b669c22226ae865030898099c7b76467ae1cbdf12cdbea29a4fb839215600cb3af802cde900104e85ce421ff2a02a33920282359c3825c4";
  authToken = jwt.sign(
    { id: testUserId.toString(), email: "cfo_test@saaiss.in", role: "admin" },
    secret,
    { expiresIn: "1h" }
  );

  app = express();
  app.use(express.json());
  app.use("/api/ai", aiRoutes);

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      serverPort = server.address().port;
      resolve();
    });
  });
});

test.after(async () => {
  setGeminiClientOverride(null);
  if (server) await new Promise((res) => server.close(res));
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

test("Direct Gemini LLM Test 1: General question gets direct, intelligent response", async () => {
  setGeminiClientOverride({
    interactions: {
      create: async () => ({
        status: "completed",
        output_text: "Working capital is Current Assets minus Current Liabilities, measuring short-term liquidity.",
        steps: [{ type: "model_output", content: [{ type: "text", text: "Working capital is Current Assets minus Current Liabilities, measuring short-term liquidity." }] }],
      }),
    },
  });

  const res = await fetch(`http://127.0.0.1:${serverPort}/api/ai/cfo-chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({
      history: [{ role: "user", content: "What is working capital and why is it important for a business?" }],
      period: "this-month",
    }),
  });

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.match(data.reply, /working capital/i);
});

test("Direct Gemini LLM Test 2: Financial query executes tool calling and cites exact live payables (₹15,000.00)", async () => {
  let turn = 0;
  setGeminiClientOverride({
    interactions: {
      create: async ({ input }) => {
        turn += 1;
        if (turn === 1) {
          return {
            status: "requires_action",
            steps: [
              { type: "function_call", id: "fc_payables_1", name: "get_accounts_payable", arguments: { period: "this-month" } },
            ],
          };
        }
        const toolMsg = input.find((s) => s.type === "function_result");
        const parsed = JSON.parse(toolMsg.result);
        const amt = parsed.data.amount.toLocaleString("en-IN", { minimumFractionDigits: 2 });
        return {
          status: "completed",
          output_text: `Your verified Total Payables for this month are **₹${amt}** across ${parsed.data.outstandingInvoiceCount} open bill (Vendor X).`,
          steps: [{ type: "model_output", content: [{ type: "text", text: `Your verified Total Payables for this month are **₹${amt}** across ${parsed.data.outstandingInvoiceCount} open bill (Vendor X).` }] }],
        };
      },
    },
  });

  const res = await fetch(`http://127.0.0.1:${serverPort}/api/ai/cfo-chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({
      history: [{ role: "user", content: "What is my Total Payables this month?" }],
      period: "this-month",
    }),
  });

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.match(data.reply, /15,000/);
  assert.equal(data.toolsExecuted[0].name, "get_accounts_payable");
});

test("Direct Gemini LLM Test 3: Application workflow returns clear steps", async () => {
  setGeminiClientOverride({
    interactions: {
      create: async () => ({
        status: "completed",
        output_text: "To create a sales invoice in SaaISS: 1. Open Invoices -> Create Invoice. 2. Select customer and line items. 3. Save and finalize.",
        steps: [{ type: "model_output", content: [{ type: "text", text: "To create a sales invoice in SaaISS: 1. Open Invoices -> Create Invoice. 2. Select customer and line items. 3. Save and finalize." }] }],
      }),
    },
  });

  const res = await fetch(`http://127.0.0.1:${serverPort}/api/ai/cfo-chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({
      history: [{ role: "user", content: "How do I create a sales invoice in the system?" }],
      period: "this-month",
    }),
  });

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.match(data.reply, /invoice|sales|customer/i);
});

test("Direct Gemini LLM Test 4: When Gemini returns 401 auth failure, endpoint never returns a fake CFO answer", async () => {
  setGeminiClientOverride({
    interactions: {
      create: async () => {
        const err = new Error("401 Unauthorized");
        err.status = 401;
        err.body = JSON.stringify({ error: { code: 401, message: "The bound service account is deleted or disabled.", details: [{ reason: "ACCOUNT_STATE_INVALID" }] } });
        throw err;
      },
    },
  });

  const res = await fetch(`http://127.0.0.1:${serverPort}/api/ai/cfo-chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({
      history: [{ role: "user", content: "What is my net profit?" }],
      period: "this-month",
    }),
  });

  assert.equal(res.status, 401);
  const data = await res.json();
  assert.equal(data.success, false);
  assert.equal(data.code, "GEMINI_AUTH_ERROR");
  assert.equal(data.reply, undefined);
});

import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import express from "express";
import jwt from "jsonwebtoken";

import aiRoutes, { setGeminiClientOverride } from "../routes/aiRoutes.js";
import User from "../models/User.js";
import Invoice from "../models/Invoice.js";
import BookkeepingEntry from "../models/BookkeepingEntry.js";
import Payment from "../models/Payment.js";
import JournalEntry from "../models/JournalEntry.js";
import LedgerAccount from "../models/LedgerAccount.js";
import CashTransaction from "../models/CashTransaction.js";
import Customer from "../models/Customer.js";
import {
  getPurchaseInvoiceModel,
  getInventoryItemModel,
  getPayrollModel,
  getTotalRevenue,
  getTotalExpenses,
  getGrossProfit,
  getNetProfit,
  getProfitMargin,
  getTotalReceivables,
  getTotalPayables,
  getOutstandingInvoices,
  getOverdueInvoices,
  getCustomerPaymentHistory,
  getVendorPaymentHistory,
  getCashAndBankBalances,
  getTrialBalance,
  getBalanceSheetData,
  getProfitAndLoss,
  getCashFlowData,
  getGstManagementData,
  getCustomerDetails,
  getVendorDetails,
  compareFinancialPeriods,
  getExpenseBreakdown,
  getDashboardSummary,
  resolveDateRange,
} from "../utils/financialTools.js";
import {
  runGeminiInteraction,
  checkGeminiHealth,
  GeminiClientError,
} from "../utils/geminiClient.js";
import { createCfoToolExecutor } from "../utils/cfoTools.js";
import { validateCfoAnswer } from "../utils/cfoAnswerValidator.js";

let mongod;
let app;
let server;
let port;

const companyAId = new mongoose.Types.ObjectId();
const companyBId = new mongoose.Types.ObjectId();
const emptyUserId = new mongoose.Types.ObjectId();
const instoreUserId = new mongoose.Types.ObjectId();

let tokenA;
let tokenEmpty;
let tokenInstore;

const JWT_SECRET = process.env.JWT_SECRET || "test_jwt_secret_phase9";

// Independent fixture constants for Company A (this month)
// Sales Invoices (this month):
// - INV-101: subtotal 1,00,000, tax 18,000 (CGST 9k, SGST 9k), grandTotal 1,18,000, paid 50,000, balance 68,000 (Overdue, Customer: Horizon Tech)
// - INV-102: subtotal 2,00,000, tax 36,000 (IGST 36k), grandTotal 2,36,000, paid 2,36,000, balance 0 (Paid, Customer: Zenith Retail)
// - INV-103: subtotal 50,000, tax 9,000, grandTotal 59,000, paid 0, balance 59,000 (Sent, Future due, Customer: Horizon Tech)
// - INV-104: subtotal 40,000, tax 7,200, grandTotal 47,200, status: CANCELLED (must be excluded from revenue, AR, and GST!)
// - INV-105: subtotal 20,000, tax 3,600, grandTotal 23,600, refundAmount: 3,600, amountPaid: 20,000, balanceDue: 0, status: paid
// Active Sales Invoiced Total (excl cancelled, net of refund) = 1,18,000 + 2,36,000 + 59,000 + (23,600 - 3,600) = 4,33,000
// Active AR = 68,000 + 59,000 = 1,27,000
// Active Output GST = 18,000 + 36,000 + 9,000 + 3,600 = 66,600 (CGST 9,000 + ..., SGST 9,000 + ..., IGST 36,000)
//
// Purchase Bills (this month):
// - BILL-201: subtotal 50,000, totalTax 9,000 (CGST 4,500, SGST 4,500), total 59,000, paid 20,000, balance 39,000 (Overdue, Supplier: Apex Raw Materials)
// - BILL-202: subtotal 30,000, totalTax 5,400 (IGST 5,400), total 35,400, paid 0, balance 35,400 (Future due, Supplier: Metro Logistics)
// - BILL-203: subtotal 10,000, totalTax 1,800, total 11,800, status: cancelled (excluded!)
// Active AP = 39,000 + 35,400 = 74,400
// Active Input GST = 9,000 + 5,400 = 14,400
// Net GST Payable = 66,600 - 14,400 = 52,200
//
// Bookkeeping (this month):
// - Income: Sales 4,33,000
// - Expenses: COGS 1,50,000 + Salaries 60,000 + Rent 25,000 + Utilities 15,000 = 2,50,000
// Gross Profit = 4,33,000 - 1,50,000 = 2,83,000
// Net Profit = 4,33,000 - 2,50,000 = 1,83,000
// Net Profit Margin = (1,83,000 / 4,33,000) * 100 = 42.26%
// Gross Profit Margin = (2,83,000 / 4,33,000) * 100 = 65.36%
//
// Bookkeeping (last month):
// - Income: Sales 3,00,000
// - Expenses: Salaries 50,000 + Rent 25,000 + Utilities 10,000 = 85,000
// Last month Net Profit = 2,15,000

test.before(async () => {
  process.env.JWT_SECRET = JWT_SECRET;
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  await User.create([
    {
      _id: companyAId,
      email: "cfo_a@saaiss.in",
      password: "hashed",
      name: "Company A Owner",
      sellerName: "SaaISS Manufacturing Pvt Ltd",
      sellerGSTIN: "33AABCS1429B1ZB",
      role: "admin",
    },
    {
      _id: companyBId,
      email: "cfo_b@saaiss.in",
      password: "hashed",
      name: "Company B Owner",
      sellerName: "Secret Rival Corp",
      role: "admin",
    },
    {
      _id: emptyUserId,
      email: "empty@saaiss.in",
      password: "hashed",
      name: "Empty Co",
      sellerName: "Empty Co",
      role: "admin",
    },
    {
      _id: instoreUserId,
      email: "cashier@saaiss.in",
      password: "hashed",
      name: "Store Cashier",
      role: "instore",
    },
  ]);

  tokenA = jwt.sign({ id: companyAId.toString(), role: "admin" }, JWT_SECRET, { expiresIn: "1h" });
  tokenEmpty = jwt.sign({ id: emptyUserId.toString(), role: "admin" }, JWT_SECRET, { expiresIn: "1h" });
  tokenInstore = jwt.sign({ id: instoreUserId.toString(), role: "instore" }, JWT_SECRET, { expiresIn: "1h" });

  const now = new Date();
  const thisMonthDate = new Date(now.getFullYear(), now.getMonth(), Math.min(now.getDate(), 10), 12, 0, 0);
  const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 15, 12, 0, 0);
  const pastDue = new Date(now.getTime() - 5 * 86400000);
  const futureDue = new Date(now.getTime() + 20 * 86400000);

  await Customer.create([
    { userId: companyAId, name: "Horizon Tech", email: "ap@horizon.in", phone: "9876543210" },
    { userId: companyAId, name: "Zenith Retail", email: "finance@zenith.in", phone: "9876500000" },
  ]);

  const inv101 = await Invoice.create({
    userId: companyAId,
    businessName: "SaaISS Manufacturing Pvt Ltd",
    invoiceNumber: "INV-101",
    customerName: "Horizon Tech",
    invoiceDate: thisMonthDate,
    dueDate: pastDue,
    items: [{ productName: "Industrial Motor", quantity: 2, unitPrice: 50000, taxRate: 18, total: 118000 }],
    subtotal: 100000,
    cgst: 9000,
    sgst: 9000,
    igst: 0,
    taxAmount: 18000,
    grandTotal: 118000,
    amountPaid: 50000,
    balanceDue: 68000,
    status: "sent",
    paymentStatus: "partial",
  });

  const inv102 = await Invoice.create({
    userId: companyAId,
    businessName: "SaaISS Manufacturing Pvt Ltd",
    invoiceNumber: "INV-102",
    customerName: "Zenith Retail",
    invoiceDate: thisMonthDate,
    dueDate: futureDue,
    items: [{ productName: "Control Panel", quantity: 4, unitPrice: 50000, taxRate: 18, total: 236000 }],
    subtotal: 200000,
    cgst: 0,
    sgst: 0,
    igst: 36000,
    taxAmount: 36000,
    grandTotal: 236000,
    amountPaid: 236000,
    balanceDue: 0,
    status: "paid",
    paymentStatus: "paid",
  });

  await Invoice.create([
    {
      userId: companyAId,
      businessName: "SaaISS Manufacturing Pvt Ltd",
      invoiceNumber: "INV-103",
      customerName: "Horizon Tech",
      invoiceDate: thisMonthDate,
      dueDate: futureDue,
      items: [{ productName: "Sensor Kit", quantity: 5, unitPrice: 10000, taxRate: 18, total: 59000 }],
      subtotal: 50000,
      cgst: 4500,
      sgst: 4500,
      igst: 0,
      taxAmount: 9000,
      grandTotal: 59000,
      amountPaid: 0,
      balanceDue: 59000,
      status: "sent",
      paymentStatus: "pending",
    },
    {
      userId: companyAId,
      businessName: "SaaISS Manufacturing Pvt Ltd",
      invoiceNumber: "INV-104",
      customerName: "Cancelled Client",
      invoiceDate: thisMonthDate,
      dueDate: pastDue,
      items: [{ productName: "Cancelled Order", quantity: 1, unitPrice: 40000, taxRate: 18, total: 47200 }],
      subtotal: 40000,
      cgst: 3600,
      sgst: 3600,
      taxAmount: 7200,
      grandTotal: 47200,
      amountPaid: 0,
      balanceDue: 47200,
      status: "cancelled",
      paymentStatus: "cancelled",
    },
    {
      userId: companyAId,
      businessName: "SaaISS Manufacturing Pvt Ltd",
      invoiceNumber: "INV-105",
      customerName: "Zenith Retail",
      invoiceDate: thisMonthDate,
      dueDate: futureDue,
      items: [{ productName: "Cable Reel", quantity: 2, unitPrice: 10000, taxRate: 18, total: 23600 }],
      subtotal: 20000,
      cgst: 1800,
      sgst: 1800,
      taxAmount: 3600,
      grandTotal: 23600,
      refundAmount: 3600,
      amountPaid: 20000,
      balanceDue: 0,
      status: "paid",
      paymentStatus: "paid",
    },
    // Company B isolation invoice
    {
      userId: companyBId,
      businessName: "Secret Rival Corp",
      invoiceNumber: "INV-B-999",
      customerName: "Rival Customer",
      invoiceDate: thisMonthDate,
      dueDate: pastDue,
      items: [{ productName: "Rival Item", quantity: 1, unitPrice: 900000, total: 900000 }],
      subtotal: 900000,
      taxAmount: 0,
      grandTotal: 900000,
      amountPaid: 0,
      balanceDue: 900000,
      status: "sent",
      paymentStatus: "pending",
    },
  ]);

  // Payments including a duplicate idempotencyKey test record
  await Payment.create([
    {
      userId: companyAId,
      invoiceId: inv101._id,
      paymentNumber: "PMT-INV-101-01",
      amount: 50000,
      paymentDate: thisMonthDate,
      paymentMethod: "bank_transfer",
      idempotencyKey: "dup_key_101",
    },
    {
      userId: companyAId,
      invoiceId: inv101._id,
      paymentNumber: "PMT-INV-101-01-DUP",
      amount: 50000,
      paymentDate: thisMonthDate,
      paymentMethod: "bank_transfer",
      idempotencyKey: "dup_key_101",
    },
    {
      userId: companyAId,
      invoiceId: inv102._id,
      paymentNumber: "PMT-INV-102-01",
      amount: 236000,
      paymentDate: thisMonthDate,
      paymentMethod: "upi",
      idempotencyKey: "key_102",
    },
  ]);

  const PurchaseInvoice = getPurchaseInvoiceModel();
  await PurchaseInvoice.create([
    {
      userId: companyAId,
      billNo: "BILL-201",
      supplierName: "Apex Raw Materials",
      billDate: thisMonthDate.toISOString().split("T")[0],
      createdAt: thisMonthDate,
      dueDate: pastDue,
      subtotal: 50000,
      totalCgst: 4500,
      totalSgst: 4500,
      totalIgst: 0,
      totalTax: 9000,
      total: 59000,
      paid: 20000,
      balance: 39000,
      status: "completed",
    },
    {
      userId: companyAId,
      billNo: "BILL-202",
      supplierName: "Metro Logistics",
      billDate: thisMonthDate.toISOString().split("T")[0],
      createdAt: thisMonthDate,
      dueDate: futureDue,
      subtotal: 30000,
      totalCgst: 0,
      totalSgst: 0,
      totalIgst: 5400,
      totalTax: 5400,
      total: 35400,
      paid: 0,
      balance: 35400,
      status: "completed",
    },
    {
      userId: companyAId,
      billNo: "BILL-203",
      supplierName: "Cancelled Vendor",
      billDate: thisMonthDate.toISOString().split("T")[0],
      createdAt: thisMonthDate,
      dueDate: pastDue,
      subtotal: 10000,
      totalTax: 1800,
      total: 11800,
      paid: 0,
      balance: 11800,
      status: "cancelled",
    },
  ]);

  await BookkeepingEntry.create([
    { userId: companyAId, date: thisMonthDate, type: "income", category: "Sales", amount: 433000, description: "This month sales" },
    { userId: companyAId, date: thisMonthDate, type: "expense", category: "Cost of Goods Sold", amount: 150000, description: "Direct COGS" },
    { userId: companyAId, date: thisMonthDate, type: "expense", category: "Salaries", amount: 60000, description: "Monthly staff salaries" },
    { userId: companyAId, date: thisMonthDate, type: "expense", category: "Rent", amount: 25000, description: "Factory rent" },
    { userId: companyAId, date: thisMonthDate, type: "expense", category: "Utilities", amount: 15000, description: "Electricity" },
    // Last month entries
    { userId: companyAId, date: lastMonthDate, type: "income", category: "Sales", amount: 300000, description: "Last month sales" },
    { userId: companyAId, date: lastMonthDate, type: "expense", category: "Salaries", amount: 50000, description: "Last month salaries" },
    { userId: companyAId, date: lastMonthDate, type: "expense", category: "Rent", amount: 25000, description: "Last month rent" },
    { userId: companyAId, date: lastMonthDate, type: "expense", category: "Utilities", amount: 10000, description: "Last month utilities" },
  ]);

  // Seed LedgerAccounts + balanced JournalEntries (plus duplicate entryNumber check)
  const [cashAcc, arAcc, salesAcc, cogsAcc] = await LedgerAccount.create([
    { userId: companyAId, name: "Cash/Bank", code: "10000", type: "Asset", balance: 286000 },
    { userId: companyAId, name: "Accounts Receivable", code: "12000", type: "Asset", balance: 127000 },
    { userId: companyAId, name: "Sales Revenue", code: "40000", type: "Revenue", balance: 433000 },
    { userId: companyAId, name: "Cost of Goods Sold", code: "50000", type: "Expense", balance: 150000 },
  ]);

  await JournalEntry.create([
    {
      userId: companyAId,
      entryNumber: "JE-TEST-001",
      date: thisMonthDate,
      description: "Balanced sales & COGS entry",
      referenceType: "INVOICE",
      referenceId: inv101._id,
      lines: [
        { accountId: cashAcc._id, accountName: "Cash/Bank", debit: 286000, credit: 0 },
        { accountId: arAcc._id, accountName: "Accounts Receivable", debit: 147000, credit: 0 },
        { accountId: salesAcc._id, accountName: "Sales Revenue", debit: 0, credit: 433000 },
      ],
    },
    {
      // Duplicate entryNumber should be deduplicated by Trial Balance
      userId: companyAId,
      entryNumber: "JE-TEST-001",
      date: thisMonthDate,
      description: "Duplicate journal entry",
      referenceType: "INVOICE",
      referenceId: inv101._id,
      lines: [
        { accountId: cashAcc._id, accountName: "Cash/Bank", debit: 286000, credit: 0 },
        { accountId: arAcc._id, accountName: "Accounts Receivable", debit: 147000, credit: 0 },
        { accountId: salesAcc._id, accountName: "Sales Revenue", debit: 0, credit: 433000 },
      ],
    },
    {
      userId: companyAId,
      entryNumber: "JE-TEST-002",
      date: thisMonthDate,
      description: "COGS recognition",
      referenceType: "PURCHASE",
      referenceId: new mongoose.Types.ObjectId(),
      lines: [
        { accountId: cogsAcc._id, accountName: "Cost of Goods Sold", debit: 150000, credit: 0 },
        { accountId: cashAcc._id, accountName: "Cash/Bank", debit: 0, credit: 150000 },
      ],
    },
  ]);

  await CashTransaction.create([
    { userId: companyAId, date: thisMonthDate, description: "Receipts", type: "inflow", amount: 306000, referenceType: "PAYMENT", referenceId: inv102._id },
    { userId: companyAId, date: thisMonthDate, description: "Vendor payments", type: "outflow", amount: 20000, referenceType: "PURCHASE", referenceId: new mongoose.Types.ObjectId() },
  ]);

  const InventoryItem = getInventoryItemModel();
  await InventoryItem.create([
    { userId: companyAId, itemName: "Industrial Motor", sku: "IM-01", quantity: 4, price: 50000, costPrice: 30000 },
    { userId: companyAId, itemName: "Control Panel", sku: "CP-02", quantity: 25, price: 50000, costPrice: 28000 },
  ]);

  const Payroll = getPayrollModel();
  await Payroll.create([
    { userId: companyAId, employeeName: "Arun Kumar", employeeId: "E-101", employeeDepartment: "Production", grossSalary: 60000, totalDeductions: 7200, netSalary: 52800 },
  ]);

  app = express();
  app.use(express.json());
  app.use("/api/ai", aiRoutes);

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      port = server.address().port;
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

// ============================================================================
// A. GEMINI API TESTS (8 Scenarios)
// ============================================================================
test("A1. Valid Gemini API connection & health endpoint returns 200 healthy", async () => {
  setGeminiClientOverride({
    interactions: {
      create: async () => ({
        status: "completed",
        output_text: "OK",
        steps: [{ type: "model_output", content: [{ type: "text", text: "OK" }] }],
      }),
    },
  });

  const res = await fetch(`http://127.0.0.1:${port}/api/ai/health`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.connected, true);
  assert.equal(body.status, "connected");
  assert.equal(body.authentication, "valid");
  assert.equal(body.httpStatus, 200);
  assert.ok(body.model);
  assert.ok(body.timestamp);
  assert.equal(JSON.stringify(body).includes("GEMINI_API_KEY"), false);
});

test("A2. Invalid API key returns 401 without retries or secret leak", async () => {
  let calls = 0;
  const mockClient = {
    interactions: {
      create: async () => {
        calls += 1;
        const e = new Error("401 Unauthorized");
        e.status = 401;
        e.body = JSON.stringify({ error: { code: 401, message: "API key invalid AIzaFakeSecret1234567890", details: [{ reason: "ACCOUNT_STATE_INVALID" }] } });
        throw e;
      },
    },
  };

  await assert.rejects(
    () => runGeminiInteraction({ input: "hi", client: mockClient, apiKey: "AIzaFakeSecret1234567890", maxRetries: 2 }),
    (err) => err instanceof GeminiClientError && err.status === 401 && !err.message.includes("AIzaFakeSecret1234567890")
  );
  assert.equal(calls, 1, "401 must never retry");

  const health401 = await checkGeminiHealth({ client: mockClient, apiKey: "AIzaFakeSecret1234567890", includeModelDiscovery: false });
  assert.equal(health401.connected, false);
  assert.equal(health401.status, "disconnected");
  assert.equal(health401.authentication, "invalid");
  assert.equal(health401.httpStatus, 401);
  assert.equal(health401.errorCode, "AUTHENTICATION_FAILED");
  assert.equal(health401.code, "GEMINI_AUTH_ERROR");
});

test("A2b. Suspended Google project returns 403 CONSUMER_SUSPENDED disconnected status", async () => {
  const mockClient = {
    interactions: {
      create: async () => {
        const e = new Error("403 Permission denied");
        e.status = 403;
        e.body = JSON.stringify({ error: { code: 403, message: "Consumer 'projects/12345' has been suspended.", details: [{ reason: "CONSUMER_SUSPENDED" }] } });
        throw e;
      },
    },
  };
  const health403 = await checkGeminiHealth({ client: mockClient, apiKey: "AIzaFakeKey1234567890", includeModelDiscovery: false });
  assert.equal(health403.connected, false);
  assert.equal(health403.status, "disconnected");
  assert.equal(health403.authentication, "invalid");
  assert.equal(health403.httpStatus, 403);
  assert.equal(health403.code, "GEMINI_PERMISSION_DENIED");
  assert.match(health403.message, /CONSUMER_SUSPENDED/);
});

test("A3. Invalid model returns 404 after exhausting model candidates", async () => {
  const mockClient = {
    interactions: {
      create: async () => {
        const e = new Error("Model not found");
        e.status = 404;
        throw e;
      },
    },
  };
  await assert.rejects(
    () => runGeminiInteraction({ input: "hi", model: "non-existent-model", client: mockClient, apiKey: "AIzaFakeKey1234567890", maxRetries: 1 }),
    (err) => err instanceof GeminiClientError && err.status === 404
  );
});

test("A4. Missing environment variable returns 401 GEMINI_API_KEY_MISSING", async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "";
  try {
    const health = await checkGeminiHealth({ apiKey: "" });
    assert.equal(health.connected, false);
    assert.equal(health.status, "disconnected");
    assert.equal(health.authentication, "invalid");
    assert.equal(health.httpStatus, 401);
    assert.equal(health.code, "GEMINI_API_KEY_MISSING");
    assert.equal(health.errorCode, "AUTHENTICATION_FAILED");
  } finally {
    process.env.GEMINI_API_KEY = prevKey;
  }
});

test("A5. Quota exceeded (429) retries with bounded backoff then surfaces 429", async () => {
  let calls = 0;
  const mockClient = {
    interactions: {
      create: async () => {
        calls += 1;
        const e = new Error("Resource exhausted");
        e.status = 429;
        throw e;
      },
    },
  };
  await assert.rejects(
    () => runGeminiInteraction({ input: "hi", client: mockClient, apiKey: "AIzaValid1234567890", maxRetries: 2, baseDelayMs: 5 }),
    (err) => err instanceof GeminiClientError && err.status === 429
  );
  assert.equal(calls, 3, "429 should attempt 1 initial + 2 bounded retries");
});

test("A6. Request timeout surfaces 408 GEMINI_TIMEOUT", async () => {
  const mockClient = {
    interactions: {
      create: () => new Promise(() => {}), // never resolves
    },
  };
  await assert.rejects(
    () => runGeminiInteraction({ input: "hi", client: mockClient, apiKey: "AIzaValid1234567890", timeoutMs: 25, maxRetries: 1, baseDelayMs: 5 }),
    (err) => err instanceof GeminiClientError && err.status === 408 && err.code === "GEMINI_TIMEOUT"
  );
});

test("A7. Empty response surfaces 502 GEMINI_EMPTY_RESPONSE", async () => {
  const mockClient = {
    interactions: {
      create: async () => ({ status: "completed", output_text: "   ", steps: [{ type: "model_output", content: [{ type: "text", text: "" }] }] }),
    },
  };
  await assert.rejects(
    () => runGeminiInteraction({ input: "hi", client: mockClient, apiKey: "AIzaValid1234567890", maxRetries: 0 }),
    (err) => err instanceof GeminiClientError && err.status === 502 && err.code === "GEMINI_EMPTY_RESPONSE"
  );
});

test("A8. Malformed response surfaces 502 GEMINI_MALFORMED_RESPONSE", async () => {
  const mockClient = {
    interactions: {
      create: async () => ({ unexpected: true }),
    },
  };
  await assert.rejects(
    () => runGeminiInteraction({ input: "hi", client: mockClient, apiKey: "AIzaValid1234567890", maxRetries: 0 }),
    (err) => err instanceof GeminiClientError && err.status === 502 && err.code === "GEMINI_MALFORMED_RESPONSE"
  );
});

test("A9. Structured error response preserves MODEL_NOT_FOUND, NETWORK_ERROR, 400, 403, and 500 categories", async () => {
  // 404 MODEL_NOT_FOUND over HTTP endpoint
  setGeminiClientOverride({
    interactions: {
      create: async () => {
        const e = new Error("Model gemini-bad-model not found");
        e.status = 404;
        throw e;
      },
    },
  });
  const res404 = await fetch(`http://127.0.0.1:${port}/api/ai/cfo-chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({ message: "Hello" }),
  });
  assert.equal(res404.status, 404);
  const body404 = await res404.json();
  assert.equal(body404.success, false);
  assert.equal(body404.provider, "gemini");
  assert.equal(body404.errorCode, "MODEL_NOT_FOUND");
  assert.ok(body404.model);
  assert.ok(body404.requestId);

  // NETWORK_ERROR classification
  const netErrClient = {
    interactions: {
      create: async () => {
        const e = new Error("fetch failed");
        e.code = "ENOTFOUND";
        throw e;
      },
    },
  };
  await assert.rejects(
    () => runGeminiInteraction({ input: "hi", client: netErrClient, apiKey: "AIzaValid1234567890", maxRetries: 0 }),
    (err) => err instanceof GeminiClientError && err.status === 503 && err.code === "NETWORK_ERROR"
  );

  // 400 Bad Request, 403 Permission Denied, 500 Internal Server Error
  for (const [httpCode, expectedCode] of [[400, "GEMINI_BAD_REQUEST"], [403, "GEMINI_PERMISSION_DENIED"], [500, "GEMINI_INTERNAL_ERROR"]]) {
    const errClient = {
      interactions: {
        create: async () => {
          const e = new Error(`Error ${httpCode}`);
          e.status = httpCode;
          throw e;
        },
      },
    };
    await assert.rejects(
      () => runGeminiInteraction({ input: "hi", client: errClient, apiKey: "AIzaValid1234567890", maxRetries: 0 }),
      (err) => err instanceof GeminiClientError && err.status === httpCode && err.code === expectedCode
    );
  }
});

// ============================================================================
// B. DATABASE ACCESS, ISOLATION & FILTERING TESTS (6 Scenarios)
// ============================================================================
test("B1-B2. Company isolation & role-based authorization", async () => {
  const recA = await getTotalReceivables({ userId: companyAId, period: "this-month" });
  const recB = await getTotalReceivables({ userId: companyBId, period: "this-month" });
  assert.equal(recA.amount, 127000);
  assert.equal(recB.amount, 900000);
  assert.equal(recA.invoices.some((i) => i.invoiceNumber === "INV-B-999"), false);

  // Unauthenticated request rejected with 401
  const unauthRes = await fetch(`http://127.0.0.1:${port}/api/ai/cfo-chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "What is my revenue?" }),
  });
  assert.equal(unauthRes.status, 401);

  // Instore role blocked from payroll with 403
  const instoreRes = await fetch(`http://127.0.0.1:${port}/api/ai/cfo-chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenInstore}` },
    body: JSON.stringify({ message: "Show payroll summary" }),
  });
  assert.equal(instoreRes.status, 403);
});

test("B3-B4. Empty company records & missing invoice return safe zeroed/not-found results", async () => {
  const emptySummary = await getDashboardSummary({ userId: emptyUserId, period: "this-month" });
  assert.equal(emptySummary.totalRevenue, 0);
  assert.equal(emptySummary.totalExpenses, 0);
  assert.equal(emptySummary.totalReceivables, 0);
  assert.equal(emptySummary.totalPayables, 0);

  const exec = createCfoToolExecutor({ userId: companyAId });
  const missingInv = await exec("get_invoice_details", { invoiceNumber: "INV-DOES-NOT-EXIST" });
  assert.equal(missingInv.success, true);
  assert.equal(missingInv.data.found, false);
});

test("B5-B6. Date filtering, invalid custom date range, & duplicate deduplication", async () => {
  const lastMonthPL = await getProfitAndLoss({ userId: companyAId, period: "last-month" });
  assert.equal(lastMonthPL.totalRevenue, 300000);
  assert.equal(lastMonthPL.totalExpenses, 85000);
  assert.equal(lastMonthPL.netProfit, 215000);

  assert.throws(() => resolveDateRange("custom", new Date(), "2026-12-10", "2026-12-01"), (e) => e.status === 400);

  // Duplicate payment deduplication (PMT-INV-101-01 + PMT-INV-102-01 + REC-INV-105 = 3; duplicate PMT-INV-101-01-DUP excluded)
  const payHistory = await getCustomerPaymentHistory({ userId: companyAId, period: "this-month" });
  assert.equal(payHistory.totalPaymentsCount, 3, "Duplicate idempotencyKey payment must be deduplicated");
  assert.equal(payHistory.totalCollected, 306000);
});

// ============================================================================
// C. ACCOUNTING ACCURACY TESTS (9 Scenarios)
// ============================================================================
test("C1-C9. Revenue, expenses, profit, partial payments, overdue, trial balance, cancelled, refunds, GST", async () => {
  const rev = await getTotalRevenue({ userId: companyAId, period: "this-month" });
  assert.equal(rev.totalRevenue, 433000);
  assert.equal(rev.cashCollected, 306000); // 433,000 - 127,000 AR

  const exp = await getTotalExpenses({ userId: companyAId, period: "this-month" });
  assert.equal(exp.totalExpenses, 250000);

  const gp = await getGrossProfit({ userId: companyAId, period: "this-month" });
  assert.equal(gp.grossProfit, 283000); // 433,000 - 150,000 COGS
  assert.equal(gp.grossProfitMargin, 65.36);

  const np = await getNetProfit({ userId: companyAId, period: "this-month" });
  assert.equal(np.netProfit, 183000); // 433,000 - 250,000

  const pm = await getProfitMargin({ userId: companyAId, period: "this-month" });
  assert.equal(pm.netProfitMargin, 42.26);

  const ar = await getTotalReceivables({ userId: companyAId, period: "this-month" });
  assert.equal(ar.amount, 127000); // INV-101 (68k) + INV-103 (59k); INV-104 cancelled excluded

  const ap = await getTotalPayables({ userId: companyAId, period: "this-month" });
  assert.equal(ap.amount, 74400); // BILL-201 (39k) + BILL-202 (35.4k); BILL-203 cancelled excluded

  const overdue = await getOverdueInvoices({ userId: companyAId });
  assert.equal(overdue.overdueSalesCount, 1);
  assert.equal(overdue.overdueSalesInvoices[0].invoiceNumber, "INV-101");
  assert.equal(overdue.overduePurchaseCount, 1);
  assert.equal(overdue.overduePurchaseInvoices[0].billNo || overdue.overduePurchaseInvoices[0].invoiceNumber, "BILL-201");

  const tb = await getTrialBalance({ userId: companyAId, period: "this-month" });
  assert.equal(tb.isBalanced, true);
  assert.equal(tb.totalDebits, tb.totalCredits);
  assert.equal(tb.totalDebits, 583000); // JE-TEST-001 (433k) + JE-TEST-002 (150k); duplicate JE-TEST-001 excluded!

  const gst = await getGstManagementData({ userId: companyAId, period: "this-month" });
  assert.equal(gst.outputGst, 66600); // Cancelled INV-104 (7,200) excluded!
  assert.equal(gst.inputGst, 14400);  // Cancelled BILL-203 (1,800) excluded!
  assert.equal(gst.gstPayable, 52200);
});

// ============================================================================
// D. CFO QUESTION ACCURACY — 26 END-TO-END SCENARIOS + VALIDATION REJECTION
// ============================================================================
const CFO_SCENARIOS = [
  {
    q: "What is my total revenue this month?",
    tool: "get_revenue",
    args: { period: "this-month" },
    buildReply: (d) => `Your verified total revenue this month is **₹${d.totalRevenue.toLocaleString("en-IN", { minimumFractionDigits: 2 })}** (accrual), with ₹${d.cashCollected.toLocaleString("en-IN", { minimumFractionDigits: 2 })} collected in cash.`,
    verify: (d) => assert.equal(d.totalRevenue, 433000),
  },
  {
    q: "How much profit did my business make this month?",
    tool: "get_profit_and_loss",
    args: { period: "this-month" },
    buildReply: (d) => `Your verified net profit this month is **₹${d.netProfit.toLocaleString("en-IN", { minimumFractionDigits: 2 })}** (${d.profitMargin}% margin) on revenue of ₹${d.totalRevenue.toLocaleString("en-IN", { minimumFractionDigits: 2 })}.`,
    verify: (d) => assert.equal(d.netProfit, 183000),
  },
  {
    q: "What are my total expenses this month?",
    tool: "get_expenses",
    args: { period: "this-month" },
    buildReply: (d) => `Your verified total expenses this month are **₹${d.totalExpenses.toLocaleString("en-IN", { minimumFractionDigits: 2 })}**.`,
    verify: (d) => assert.equal(d.totalExpenses, 250000),
  },
  {
    q: "Which customers have outstanding payments?",
    tool: "get_accounts_receivable",
    args: { period: "this-month" },
    buildReply: (d) => `Horizon Tech owes **₹${d.customers[0].amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}** across ${d.customers[0].invoiceCount} invoices. Total receivables: ₹${d.amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}.`,
    verify: (d) => { assert.equal(d.amount, 127000); assert.equal(d.customers[0].customerName, "Horizon Tech"); },
  },
  {
    q: "Which invoices are overdue?",
    tool: "get_overdue_invoices",
    args: { type: "all" },
    buildReply: (d) => `Overdue sales invoice: **${d.overdueSalesInvoices[0].invoiceNumber}** (₹${d.overdueSalesAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}). Overdue purchase bill: **${d.overduePurchaseInvoices[0].invoiceNumber}** (₹${d.overduePurchaseAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}).`,
    verify: (d) => { assert.equal(d.overdueSalesAmount, 68000); assert.equal(d.overduePurchaseAmount, 39000); },
  },
  {
    q: "What is my current cash balance?",
    tool: "get_cash_and_bank_balances",
    args: { period: "this-month" },
    buildReply: (d) => `Your current verified cash & bank balance is **₹${d.currentCashBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}**.`,
    verify: (d) => assert.equal(d.currentCashBalance, 286000),
  },
  {
    q: "Compare this month with last month.",
    tool: "compare_financial_periods",
    args: { currentPeriod: "this-month", comparePeriod: "last-month" },
    buildReply: (d) => `Revenue changed from ₹${d.revenue.previous.toLocaleString("en-IN", { minimumFractionDigits: 2 })} to **₹${d.revenue.current.toLocaleString("en-IN", { minimumFractionDigits: 2 })}** (+₹${d.revenue.change.toLocaleString("en-IN", { minimumFractionDigits: 2 })}). Net profit moved from ₹${d.netProfit.previous.toLocaleString("en-IN", { minimumFractionDigits: 2 })} to ₹${d.netProfit.current.toLocaleString("en-IN", { minimumFractionDigits: 2 })}.`,
    verify: (d) => { assert.equal(d.revenue.current, 433000); assert.equal(d.revenue.previous, 300000); },
  },
  {
    q: "Which expense category costs me the most?",
    tool: "get_expense_breakdown",
    args: { period: "this-month" },
    buildReply: (d) => `Your highest expense category is **${d.topCategory.category}** at **₹${d.topCategory.amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}**.`,
    verify: (d) => { assert.equal(d.topCategory.category, "Cost of Goods Sold"); assert.equal(d.topCategory.amount, 150000); },
  },
  {
    q: "What is my gross profit margin?",
    tool: "get_gross_profit",
    args: { period: "this-month" },
    buildReply: (d) => `Your gross profit is **₹${d.grossProfit.toLocaleString("en-IN", { minimumFractionDigits: 2 })}**, giving a gross profit margin of **${d.grossProfitMargin}%**.`,
    verify: (d) => { assert.equal(d.grossProfit, 283000); assert.equal(d.grossProfitMargin, 65.36); },
  },
  {
    q: "Can my business afford a new employee costing ₹35,000 per month?",
    tool: "get_financial_summary",
    args: { period: "this-month" },
    buildReply: (d) => `With net profit of **₹${d.netProfit.toLocaleString("en-IN", { minimumFractionDigits: 2 })}** and cash balance of ₹${d.currentCashBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}, an estimated ₹35,000.00 monthly hire is affordable if collections stay on track.`,
    verify: (d) => assert.equal(d.netProfit, 183000),
  },
  {
    q: "How can I improve my cash flow?",
    tool: "get_cash_flow",
    args: { period: "this-month" },
    buildReply: (d) => `Your net cash flow this month is **₹${d.netCashFlow.toLocaleString("en-IN", { minimumFractionDigits: 2 })}**. Prioritize collecting overdue receivables to strengthen liquidity.`,
    verify: (d) => assert.equal(d.netCashFlow, 183000),
  },
  {
    q: "Is my business financially healthy?",
    tool: "get_financial_ratios",
    args: { period: "this-month" },
    buildReply: (d) => `Yes — your net profit margin is **${d.ratios.netProfitMargin.value}** and Current Ratio is **${d.ratios.currentRatio.value}**.`,
    verify: (d) => assert.ok(d.ratios.currentRatio.value > 1.5),
  },
  {
    q: "Show my top five customers by revenue.",
    tool: "get_customer_details",
    args: { period: "this-year", limit: 5 },
    buildReply: (d) => `Top customers: 1. **${d.customers[0].customerName}** (₹${d.customers[0].totalInvoiced.toLocaleString("en-IN", { minimumFractionDigits: 2 })}), 2. **${d.customers[1].customerName}** (₹${d.customers[1].totalInvoiced.toLocaleString("en-IN", { minimumFractionDigits: 2 })}).`,
    verify: (d) => { assert.equal(d.customers[0].customerName, "Zenith Retail"); assert.equal(d.customers[0].totalInvoiced, 259600); },
  },
  {
    q: "Explain my balance sheet.",
    tool: "get_balance_sheet",
    args: { period: "this-month" },
    buildReply: (d) => `Total Assets are **₹${d.assets.totalAssets.toLocaleString("en-IN", { minimumFractionDigits: 2 })}**, Total Liabilities are **₹${d.liabilities.totalLiabilities.toLocaleString("en-IN", { minimumFractionDigits: 2 })}**, and Total Equity is **₹${d.equity.totalEquity.toLocaleString("en-IN", { minimumFractionDigits: 2 })}**.`,
    verify: (d) => assert.equal(d.isBalanced, true),
  },
  {
    q: "Why did my expenses increase this month?",
    tool: "compare_financial_periods",
    args: { currentPeriod: "this-month", comparePeriod: "last-month" },
    buildReply: (d) => `Expenses increased by **₹${d.expenses.change.toLocaleString("en-IN", { minimumFractionDigits: 2 })}** (from ₹${d.expenses.previous.toLocaleString("en-IN", { minimumFractionDigits: 2 })} to ₹${d.expenses.current.toLocaleString("en-IN", { minimumFractionDigits: 2 })}), led by ${d.expenseDrivers[0].category}.`,
    verify: (d) => assert.equal(d.expenses.change, 165000),
  },
  {
    q: "What is my total GST liability?",
    tool: "get_gst_summary",
    args: { period: "this-month" },
    buildReply: (d) => `Your net GST payable this month is **₹${d.gstPayable.toLocaleString("en-IN", { minimumFractionDigits: 2 })}** (Output GST ₹${d.outputGst.toLocaleString("en-IN", { minimumFractionDigits: 2 })} minus Input ITC ₹${d.inputGst.toLocaleString("en-IN", { minimumFractionDigits: 2 })}).`,
    verify: (d) => assert.equal(d.gstPayable, 52200),
  },
  {
    q: "What is my total accounts payable?",
    tool: "get_accounts_payable",
    args: { period: "this-month" },
    buildReply: (d) => `Your verified Total Payables are **₹${d.amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}** across ${d.outstandingInvoiceCount} open bills.`,
    verify: (d) => assert.equal(d.amount, 74400),
  },
  {
    q: "Show my vendor details and payables breakdown.",
    tool: "get_vendor_details",
    args: { period: "this-year" },
    buildReply: (d) => `Top vendor: **${d.vendors[0].supplierName}** with total billed ₹${d.vendors[0].totalBilled.toLocaleString("en-IN", { minimumFractionDigits: 2 })} and payable **₹${d.vendors[0].outstandingPayable.toLocaleString("en-IN", { minimumFractionDigits: 2 })}**.`,
    verify: (d) => assert.equal(d.vendors[0].supplierName, "Apex Raw Materials"),
  },
  {
    q: "Show my trial balance.",
    tool: "get_trial_balance",
    args: { period: "this-month" },
    buildReply: (d) => `Your Trial Balance is balanced: Total Debits **₹${d.totalDebits.toLocaleString("en-IN", { minimumFractionDigits: 2 })}** equal Total Credits **₹${d.totalCredits.toLocaleString("en-IN", { minimumFractionDigits: 2 })}**.`,
    verify: (d) => { assert.equal(d.totalDebits, 583000); assert.equal(d.isBalanced, true); },
  },
  {
    q: "Show customer payment history.",
    tool: "get_customer_payment_history",
    args: { period: "this-month" },
    buildReply: (d) => `Recorded **${d.totalPaymentsCount}** customer payments totaling **₹${d.totalCollected.toLocaleString("en-IN", { minimumFractionDigits: 2 })}**.`,
    verify: (d) => assert.equal(d.totalCollected, 306000),
  },
  {
    q: "Show vendor payment history.",
    tool: "get_vendor_payment_history",
    args: { period: "this-month" },
    buildReply: (d) => `Total paid to vendors this month: **₹${d.totalPaidToVendors.toLocaleString("en-IN", { minimumFractionDigits: 2 })}**.`,
    verify: (d) => assert.equal(d.totalPaidToVendors, 20000),
  },
  {
    q: "What is the balance of invoice INV-101?",
    tool: "get_invoice_details",
    args: { invoiceNumber: "INV-101" },
    buildReply: (d) => `Invoice **${d.invoiceNumber}** has Grand Total ₹${d.grandTotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}, Paid ₹${d.amountPaid.toLocaleString("en-IN", { minimumFractionDigits: 2 })}, Balance Due **₹${d.balanceDue.toLocaleString("en-IN", { minimumFractionDigits: 2 })}**.`,
    verify: (d) => assert.equal(d.balanceDue, 68000),
  },
  {
    q: "What is my current inventory valuation?",
    tool: "get_inventory_valuation",
    args: {},
    buildReply: (d) => `Your inventory valuation is **₹${d.totalValuation.toLocaleString("en-IN", { minimumFractionDigits: 2 })}** across ${d.totalSkuCount} SKUs (${d.lowStockCount} low-stock alert).`,
    verify: (d) => assert.equal(d.totalValuation, 820000), // 4*30k + 25*28k = 120k + 700k = 820k
  },
  {
    q: "Show my payroll summary.",
    tool: "get_payroll_summary",
    args: {},
    buildReply: (d) => `Payroll summary: ${d.employeeCount} employee, Gross Salary ₹${d.totalGrossSalary.toLocaleString("en-IN", { minimumFractionDigits: 2 })}, Net Payable **₹${d.totalNetSalary.toLocaleString("en-IN", { minimumFractionDigits: 2 })}**.`,
    verify: (d) => assert.equal(d.totalNetSalary, 52800),
  },
  {
    q: "List my recent bookkeeping transactions.",
    tool: "get_transaction_history",
    args: { period: "this-month" },
    buildReply: (d) => `Found **${d.count}** verified bookkeeping transactions this month.`,
    verify: (d) => assert.equal(d.count, 5),
  },
  {
    q: "Show my Chart of Accounts.",
    tool: "get_chart_of_accounts",
    args: {},
    buildReply: (d) => `Your Chart of Accounts contains **${d.accountCount}** ledger accounts (Cash/Bank ₹${d.accounts[0].balance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}).`,
    verify: (d) => assert.equal(d.accountCount, 4),
  },
];

test("D1-D26. All 26 CFO scenarios match deterministic backend calculations end-to-end", async () => {
  const exec = createCfoToolExecutor({ userId: companyAId, userRole: "admin" });

  for (const scenario of CFO_SCENARIOS) {
    const toolRes = await exec(scenario.tool, scenario.args);
    assert.equal(toolRes.success, true, `Tool ${scenario.tool} failed for "${scenario.q}": ${toolRes.message}`);
    scenario.verify(toolRes.data);

    let turn = 0;
    setGeminiClientOverride({
      interactions: {
        create: async ({ input }) => {
          turn += 1;
          if (turn === 1) {
            return {
              status: "requires_action",
              steps: [{ type: "function_call", id: `fc_${scenario.tool}`, name: scenario.tool, arguments: scenario.args }],
            };
          }
          const fnResultStep = input.find((s) => s.type === "function_result");
          const payload = JSON.parse(fnResultStep.result);
          const reply = scenario.buildReply(payload.data);
          return {
            status: "completed",
            output_text: reply,
            steps: [{ type: "model_output", content: [{ type: "text", text: reply }] }],
          };
        },
      },
    });

    const res = await fetch(`http://127.0.0.1:${port}/api/ai/cfo-chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ history: [{ role: "user", content: scenario.q }], period: "this-month" }),
    });
    assert.equal(res.status, 200, `Scenario "${scenario.q}" returned HTTP ${res.status}`);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(body.reply.length > 10);
    assert.ok(body.sourceBreakdown);
  }
});

test("D27. Answer Validation Layer REJECTS hallucinated/unsupported financial figures (422)", async () => {
  setGeminiClientOverride({
    interactions: {
      create: async () => ({
        status: "completed",
        output_text: "Your net profit this month is ₹99,99,999.00!",
        steps: [{ type: "model_output", content: [{ type: "text", text: "Your net profit this month is ₹99,99,999.00!" }] }],
      }),
    },
  });

  const res = await fetch(`http://127.0.0.1:${port}/api/ai/cfo-chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({ history: [{ role: "user", content: "What is my net profit this month?" }], period: "this-month" }),
  });

  assert.equal(res.status, 422);
  const body = await res.json();
  assert.equal(body.success, false);
  assert.equal(body.code, "UNSUPPORTED_NUMERICAL_CLAIM");
});

test("D28. Answer Validation Layer REJECTS currency mismatch and missing DB data", () => {
  const currencyCheck = validateCfoAnswer({
    question: "What is my net profit?",
    replyText: "Your net profit is $5,000.00",
    requiresLiveFinancialData: true,
    toolResults: [{ success: true, toolName: "get_net_profit", data: { netProfit: 183000, currency: "INR" } }],
    expectedCurrency: "INR",
  });
  assert.equal(currencyCheck.valid, false);
  assert.equal(currencyCheck.code, "CURRENCY_MISMATCH");

  const dbFailCheck = validateCfoAnswer({
    question: "What is my revenue?",
    replyText: "Your revenue is ₹1,00,000",
    requiresLiveFinancialData: true,
    toolResults: [{ success: false, error: true, toolName: "get_revenue", message: "DB error" }],
    summaryData: null,
  });
  assert.equal(dbFailCheck.valid, false);
  assert.equal(dbFailCheck.code, "FINANCIAL_DATA_NOT_RETRIEVED");
});

test("A1b. /api/ai/config-status returns safe diagnostics with default and ?verify=true", async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "AIzaSyConfigStatusTestSecretValue123456";
  try {
    setGeminiClientOverride({
      interactions: {
        create: async () => ({
          status: "completed",
          output_text: "OK",
          steps: [{ type: "model_output", content: [{ type: "text", text: "OK" }] }],
        }),
      },
    });

    const resDefault = await fetch(`http://127.0.0.1:${port}/api/ai/config-status`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(resDefault.status, 200);
    const bodyDefault = await resDefault.json();
    assert.equal(bodyDefault.success, true);
    assert.equal(bodyDefault.provider, "Gemini");
    assert.equal(bodyDefault.keyConfigured, true);
    assert.equal(bodyDefault.configured, true);
    assert.equal(typeof bodyDefault.environment, "string");
    assert.equal(bodyDefault.apiReachable, false);
    assert.equal(bodyDefault.backend?.reachable, true);
    assert.equal(bodyDefault.backend?.status, "healthy");
    assert.equal(bodyDefault.gemini?.configured, true);
    assert.equal(bodyDefault.gemini?.generationTest, "not_tested");
    assert.equal(JSON.stringify(bodyDefault).includes("AIzaSyConfigStatusTestSecretValue123456"), false);

    const resVerify = await fetch(`http://127.0.0.1:${port}/api/ai/config-status?verify=true`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(resVerify.status, 200);
    const bodyVerify = await resVerify.json();
    assert.equal(bodyVerify.success, true);
    assert.equal(bodyVerify.provider, "Gemini");
    assert.equal(bodyVerify.keyConfigured, true);
    assert.equal(bodyVerify.connected, true);
    assert.equal(bodyVerify.apiReachable, true);
    assert.equal(bodyVerify.backend?.reachable, true);
    assert.equal(bodyVerify.backend?.status, "healthy");
    assert.equal(bodyVerify.gemini?.configured, true);
    assert.equal(bodyVerify.gemini?.authenticated, true);
    assert.equal(bodyVerify.gemini?.generationTest, "passed");
    assert.equal(typeof bodyVerify.environment, "string");
    assert.equal(JSON.stringify(bodyVerify).includes("AIzaSyConfigStatusTestSecretValue123456"), false);
  } finally {
    setGeminiClientOverride(null);
    if (prevKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = prevKey;
    }
  }
});

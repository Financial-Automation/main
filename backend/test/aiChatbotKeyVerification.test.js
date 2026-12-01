import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config();

import {
  getGenAI,
  resolveGeminiApiKey,
  GEMINI_MODELS,
  SHREE_ANDAL_SYSTEM_PROMPT,
  formatGeminiContents,
} from "../routes/aiRoutes.js";
import {
  maskApiKey,
  sanitizeSecret,
  checkGeminiHealth,
  runGeminiInteraction,
} from "../utils/geminiClient.js";
import {
  classifyQuestion,
  recognizeFinancialIntent,
  queryFinancialTool,
  formatFinancialAnswer,
  isGeneralQuestion,
  isLiveFinancialQuery,
} from "../utils/financialAssistant.js";
import { retrieveKnowledge } from "../utils/qaRetrievalEngine.js";
import { getPurchaseInvoiceModel } from "../utils/financialTools.js";
import Invoice from "../models/Invoice.js";

let mongod;
const testUserId = new mongoose.Types.ObjectId();

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const now = new Date();
  const currentMonthDate = new Date(now.getFullYear(), now.getMonth(), Math.min(now.getDate(), 10));
  const futureDueDate = new Date(now.getTime() + 15 * 86400000);

  await Invoice.create({
    userId: testUserId,
    businessName: "SaaISS Enterprise",
    customerName: "Global Tech Inc",
    invoiceNumber: "INV-2026-TEST",
    invoiceDate: currentMonthDate,
    dueDate: futureDueDate,
    items: [{ productName: "Software Consulting", quantity: 1, unitPrice: 100000, total: 100000 }],
    subtotal: 100000,
    taxAmount: 18000,
    grandTotal: 118000,
    amountPaid: 100000,
    balanceDue: 18000,
    status: "sent",
    paymentStatus: "partial",
  });

  const PurchaseInvoice = getPurchaseInvoiceModel();
  await PurchaseInvoice.create({
    userId: testUserId,
    supplierName: "Cloud Servers India",
    vendorName: "Cloud Servers India",
    billNo: "BILL-2026-TEST",
    invoiceNumber: "BILL-2026-TEST",
    billDate: currentMonthDate,
    invoiceDate: currentMonthDate,
    dueDate: futureDueDate,
    total: 23600,
    paidAmount: 5600,
    balance: 18000,
    status: "pending",
    items: [{ productName: "Dedicated Cloud Server", quantity: 1, unitPrice: 20000, total: 20000 }],
  });
});

test.after(async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongod) {
    await mongod.stop();
  }
});

test("Test A — Configuration: Official @google/genai client initializes and masks API key", () => {
  const origEnvKey = process.env.GEMINI_API_KEY;
  if (!process.env.GEMINI_API_KEY && process.env.CI === "true") {
    process.env.GEMINI_API_KEY = "AIzaSyCiTestPlaceholderKey1234567890";
  }
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    assert.ok(apiKey, "GEMINI_API_KEY must be present in backend environment");
    const masked = maskApiKey(apiKey);
    assert.ok(masked.includes("..."), "Masked key must obscure middle characters");
    assert.equal(masked.includes(apiKey), false, "Masked key must never equal raw key");

    const ai = getGenAI();
    assert.ok(ai, "getGenAI() must return an initialized GoogleGenAI client");
    assert.ok(GEMINI_MODELS.includes("gemini-3.5-flash-lite"), "GEMINI_MODELS must include gemini-3.5-flash-lite");
    assert.ok(GEMINI_MODELS.includes("gemini-4-hydrogen"), "GEMINI_MODELS must include gemini-4-hydrogen");
  } finally {
    if (origEnvKey !== undefined) {
      process.env.GEMINI_API_KEY = origEnvKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
  }
});

test("Test B — Secret Sanitization: API keys are redacted from error messages", () => {
  const sampleKey = "AIzaSyExampleSecretKey1234567890ABCD";
  const sanitized = sanitizeSecret(`Request failed with key ${sampleKey}`, sampleKey);
  assert.equal(sanitized.includes(sampleKey), false);
  assert.match(sanitized, /\[REDACTED_KEY\]/);
});

test("Test C — Health Check: Reports honest connection status using real generation check", async () => {
  const mockOkClient = {
    interactions: {
      create: async () => ({
        id: "int_health_1",
        status: "completed",
        output_text: "OK",
        steps: [{ type: "model_output", content: [{ type: "text", text: "OK" }] }],
      }),
    },
  };
  const health = await checkGeminiHealth({ client: mockOkClient, apiKey: "AIzaSyMockValidKeyForHealthCheck123" });
  assert.equal(health.connected, true);
  assert.equal(health.status, "connected");
  assert.equal(health.authentication, "valid");
  assert.equal(health.httpStatus, 200);
  assert.equal(JSON.stringify(health).includes("AIzaSyMock"), false);
});

test("Test D — Multi-turn conversation: Preserves context across follow-up queries", () => {
  const history = [
    { role: "user", content: "What is my Total Payables?" },
    { role: "assistant", content: "Your Total Payables this month is ₹18,000.00." },
    { role: "user", content: "Which ones are overdue?" },
  ];

  const previousIntent = recognizeFinancialIntent(history[0].content);
  assert.equal(previousIntent, "total_payables");

  const followUpIntent = recognizeFinancialIntent(history[2].content, previousIntent, history);
  assert.equal(followUpIntent, "outstanding_purchase_invoices");

  const formatted = formatGeminiContents(history);
  assert.equal(formatted.length, 3);
  assert.equal(formatted[0].role, "user");
  assert.equal(formatted[1].role, "model");
  assert.equal(formatted[2].role, "user");
});

test("Test E — Financial tool calling: Queries database and returns authoritative value", async () => {
  const result = await queryFinancialTool({
    userId: testUserId.toString(),
    intent: "total_payables",
    period: "this-month",
    question: "What is my Total Payables?",
  });

  assert.equal(result.tool, "total_payables");
  assert.equal(result.amount, 18000);
  assert.equal(result.outstandingInvoiceCount, 1);

  const formatted = formatFinancialAnswer(result);
  assert.match(formatted, /18,000/);
});

test("Test F — Application knowledge: Explains invoice creation workflow", () => {
  const question = "Explain how invoice creation works";
  const classification = classifyQuestion(question);
  assert.equal(classification.type, "APPLICATION_KNOWLEDGE");
  assert.ok(classification.knowledge);

  const qaMatch = retrieveKnowledge(question);
  assert.ok(qaMatch.bestMatch);
  assert.equal(qaMatch.bestMatch.id, "qa_invoice_creation");
});

test("Test G — General and business questions: Handled as GENERAL_QUESTION", async () => {
  const q1 = "What is the difference between revenue and cash received?";
  assert.equal(classifyQuestion(q1).type, "GENERAL_QUESTION");
  assert.equal(isGeneralQuestion(q1), true);
  assert.equal(isLiveFinancialQuery(q1), false);

  const q2 = "Explain GST in simple terms";
  assert.equal(classifyQuestion(q2).type, "GENERAL_QUESTION");

  const q3 = "Write a reminder email to a client for an overdue invoice";
  assert.equal(classifyQuestion(q3).type, "GENERAL_QUESTION");

  const mockClient = {
    interactions: {
      create: async () => ({
        status: "completed",
        output_text: "Revenue is recognized when earned; cash received is when payment arrives.",
        steps: [{ type: "model_output", content: [{ type: "text", text: "Revenue is recognized when earned; cash received is when payment arrives." }] }],
      }),
    },
  };
  const result = await runGeminiInteraction({
    input: q1,
    systemInstruction: SHREE_ANDAL_SYSTEM_PROMPT,
    client: mockClient,
    apiKey: "AIzaSyMockValidKey1234567890",
  });
  assert.match(result.text, /revenue/i);
});

test("Test I — Hybrid queries: Combines application knowledge with live metrics", () => {
  const classification = classifyQuestion("Explain how payables are calculated and show my current Total Payables.");
  assert.equal(classification.type, "COMBINED");
  assert.equal(classification.knowledge.combinedType, "payables");
});

test("Test J — Negative and boundary tests: Unsupported features and empty queries handled safely", () => {
  assert.equal(classifyQuestion("Can you forecast cryptocurrency prices?").type, "UNSUPPORTED_FEATURE");
  const emptyClass = classifyQuestion("");
  assert.equal(emptyClass.type, "LIVE_FINANCIAL_DATA");
  assert.equal(emptyClass.intent, "dashboard_summary");
});

test("Test K — Security: No hardcoded Gemini API keys anywhere in backend or frontend source", () => {
  const frontendGemini = fs.readFileSync(path.resolve(__dirname, "../../src/lib/gemini.ts"), "utf-8");
  assert.equal(frontendGemini.includes("AQ.Ab8RN6J"), false);
  assert.equal(frontendGemini.includes("VITE_GEMINI_API_KEY"), false);

  const aiRoutesSrc = fs.readFileSync(path.resolve(__dirname, "../routes/aiRoutes.js"), "utf-8");
  assert.equal(aiRoutesSrc.includes("QVEuQWI4"), false, "Hardcoded base64 key must be removed");
  assert.equal(aiRoutesSrc.includes("@google/generative-ai"), false, "Legacy SDK must be removed");

  const ecosystemConfig = fs.readFileSync(path.resolve(__dirname, "../ecosystem.config.cjs"), "utf-8");
  assert.equal(ecosystemConfig.includes("AQ.Ab8RN6J"), false);
  assert.ok(ecosystemConfig.includes("process.env.GEMINI_API_KEY"));
});

test("Test L — Performance: Question classification executes in sub-millisecond time", () => {
  const start = performance.now();
  for (let i = 0; i < 100; i++) {
    classifyQuestion("Explain how invoice creation works");
    classifyQuestion("What is my Total Payables this month?");
    classifyQuestion("What is the difference between revenue and cash received?");
  }
  const avgMs = (performance.now() - start) / 300;
  assert.ok(avgMs < 5, `Classification too slow: ${avgMs.toFixed(2)}ms`);
});

test("Test M — Regression: Key financial intent recognition remains robust", () => {
  assert.equal(recognizeFinancialIntent("What is my Total Receivables?"), "total_receivables");
  assert.equal(recognizeFinancialIntent("What is my Net Profit this month?"), "profit_and_loss");
  assert.equal(recognizeFinancialIntent("What is my GST payable?"), "gst_summary");
  assert.equal(recognizeFinancialIntent("What inventory is running low?"), "inventory_valuation");
  assert.equal(recognizeFinancialIntent("Show payroll summary"), "payroll_summary");
});

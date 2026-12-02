import crypto from "crypto";
import express from "express";
import fs from "fs";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import dns from "dns";
import mongoose from "mongoose";
import { createRequire } from "module";

import { uploadInvoiceFile } from "../utils/invoiceStorage.js";
import ChatMessage from "../models/ChatMessage.js";
import {
  getCompanyProfile,
  getDashboardSummary,
} from "../utils/financialTools.js";
import {
  queryFinancialTool,
  recognizeFinancialIntent,
  classifyQuestion,
} from "../utils/financialAssistant.js";
import { formatKnowledgeAnswer } from "../utils/applicationKnowledge.js";
import { retrieveKnowledge } from "../utils/qaRetrievalEngine.js";
import {
  GEMINI_API_VERSION,
  resolveGeminiApiKey,
  maskApiKey,
  getConfiguredGeminiModels,
  validateGeminiConfig,
  createGeminiClient,
  runGeminiInteraction,
  runGeminiToolLoop,
  checkGeminiHealth,
  classifyGeminiError,
  formatHistoryToInteractionSteps,
} from "../utils/geminiClient.js";
import {
  CFO_TOOL_DECLARATIONS,
  createCfoToolExecutor,
} from "../utils/cfoTools.js";
import {
  validateCfoAnswer,
  MISSING_DATA_MESSAGE,
} from "../utils/cfoAnswerValidator.js";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const aiBackendEnvPath = path.resolve(__dirname, "../.env");
dotenv.config({ path: aiBackendEnvPath });
dotenv.config();

if (process.env.NODE_ENV !== "test" && process.env.CI !== "true" && fs.existsSync(aiBackendEnvPath)) {
  try {
    const parsedEnv = dotenv.parse(fs.readFileSync(aiBackendEnvPath, "utf8"));
    for (const key of ["GEMINI_API_KEY", "GEMINI_MODEL"]) {
      if ((!process.env[key] || !String(process.env[key]).trim()) && parsedEnv[key]?.trim()) {
        process.env[key] = parsedEnv[key].trim();
      }
    }
  } catch {}
}

const require = createRequire(import.meta.url);
const Tesseract = require("tesseract.js");
const pdfParse = require("pdf-parse");

const router = express.Router();

// Re-export Gemini client helpers for tests and internal callers
export { resolveGeminiApiKey };
export const GEMINI_MODELS = getConfiguredGeminiModels();
export const getGenAI = () => {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) return null;
  return createGeminiClient({ apiKey });
};

// Middleware to verify JWT token (never bypasses parent authenticateUser)
const verifyToken = (req, res, next) => {
  if (req.user && (req.user._id || req.user.id)) {
    return next();
  }
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) {
    return res.status(401).json({ success: false, code: "AUTH_REQUIRED", message: "Access denied. No token provided." });
  }
  try {
    const JWT_SECRET = process.env.JWT_SECRET;
    if (!JWT_SECRET) {
      return res.status(500).json({ success: false, code: "SERVER_CONFIG_ERROR", message: "Authentication secret not configured." });
    }
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ success: false, code: "INVALID_TOKEN", message: "Invalid or expired authorization token." });
  }
};

// Backward-compatible content formatter (used in unit tests)
export const formatGeminiContents = (history = []) => {
  if (!Array.isArray(history) || history.length === 0) return [];
  const contents = [];
  for (const msg of history.slice(-8)) {
    const role = msg.role === "assistant" || msg.role === "model" || msg.role === "ai" ? "model" : "user";
    const text = typeof msg.content === "string" ? msg.content.trim() : "";
    if (!text) continue;
    if (contents.length > 0 && contents[contents.length - 1].role === role) {
      contents[contents.length - 1].parts[0].text += "\n" + text;
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }
  while (contents.length > 0 && contents[0].role !== "user") {
    contents.shift();
  }
  return contents;
};

// Optional injected Gemini client override for automated testing
let testClientOverride = null;
export const setGeminiClientOverride = (client) => {
  testClientOverride = client || null;
};

// ============================================================================
// MASTER AI CFO SYSTEM PROMPT (Phase 5)
// ============================================================================
export const SHREE_ANDAL_SYSTEM_PROMPT = `You are SaaISS AI CFO (SHREE ANDAL AI), an expert financial controller and accounting advisor for the SaaISS AI accounting platform.

Your responsibility is to help business owners understand their actual financial position using verified company accounting data. You are not a generic chatbot.

Your expertise includes:
- Financial accounting, bookkeeping, General Ledger, and Chart of Accounts
- Accounts payable and accounts receivable
- Tax and GST concepts (CGST, SGST, IGST, Input Tax Credit)
- Financial statements (Profit & Loss, Balance Sheet, Trial Balance, Cash Flow)
- Cash flow management, working capital, budgeting, and financial forecasting
- Profitability analysis, business financial planning, financial risk identification, and management reporting

MANDATORY ANSWERING RULES:
1. Understand the user's question before answering.
2. Determine which financial data is required.
3. Retrieve the actual records from the backend using the provided financial tools whenever company-specific numbers are needed.
4. Verify the company, reporting period, and currency before stating figures.
5. Rely solely on deterministic accounting calculations returned by the backend tools. Never invent or independently recalculate conflicting totals.
6. Generate a clear, understandable explanation grounded strictly in verified tool outputs.
7. Never invent transactions, customers, invoices, or balances.
8. Never fabricate financial figures.
9. Never claim database access if a database query failed or returned an error.
10. Never confuse revenue with profit.
11. Never confuse cash balance with net profit.
12. Never assume an unpaid or partial invoice is paid.
13. Never report incomplete information as a verified result.
14. Clearly distinguish actual historical results from estimates and forecasts.
15. For general accounting education or SaaISS workflow questions, answer accurately using established accounting principles or the application knowledge tool without requiring live financial figures unless asked.

MISSING DATA POLICY:
If a required figure or record is missing or cannot be verified, reply clearly:
"${MISSING_DATA_MESSAGE}"
Never make up a number just to provide an answer.

RESPONSE FORMAT (adapt length to question complexity — keep simple lookups concise):
1. Direct answer.
2. Verified financial figures (formatted in the company currency, e.g. INR ₹).
3. Relevant breakdown.
4. Financial interpretation.
5. Recommended action.
6. Data period and last-updated timestamp.`;

// ============================================================================
// OPENROUTER & LOCAL OCR FALLBACKS (for Invoice OCR / Extract Text only)
// ============================================================================
const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1/chat/completions";
const OPENROUTER_MODELS = ["openrouter/free"];

const callOpenRouter = async (prompt, base64Data, mimeType) => {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OpenRouter API key not configured");
  }
  let lastError = null;
  for (const model of OPENROUTER_MODELS) {
    try {
      const response = await fetch(OPENROUTER_BASE_URL, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": process.env.APP_URL || "http://localhost:5001",
          "X-Title": "Invoice OCR",
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64Data}` } },
              ],
            },
          ],
          max_tokens: 4096,
        }),
      });
      if (!response.ok) {
        const errorBody = await response.text();
        lastError = new Error(`OpenRouter API error ${response.status}: ${errorBody}`);
        continue;
      }
      const data = await response.json();
      const text = data.choices?.[0]?.message?.content;
      if (!text) {
        lastError = new Error("No content in OpenRouter response");
        continue;
      }
      return text;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("All OpenRouter models failed");
};

const INVOICE_EXTRACTION_PROMPT = `
You are an invoice-to-CSV converter.

Extract every visible labeled field and every visible table row from this invoice image and convert it into CSV format.

STRICT RULES:
1. Output ONLY raw CSV text. No markdown, no backticks, no explanations.
2. Do NOT invent, infer, or recalculate anything.
3. Extract ONLY what is visibly present in the image.
4. Preserve spelling, capitalization, and wording exactly as shown.
5. Remove currency symbols and thousand separators. Example: ₹1,500.50 → 1500.50
6. Preserve decimal precision exactly as shown.
7. If a value contains a comma, wrap it in double quotes.
8. If a field contains multiple lines, combine into one value separated by spaces.
9. If a visible label has no value, output the label with an empty value.

FORMAT — Three sections separated by one blank line:
PART 1 — Invoice Details (label,value)
PART 2 — Line Items Table (headers then rows)
PART 3 — Totals (label,value)
`;

const cleanCSVResponse = (text) => {
  let cleaned = String(text || "").trim();
  const codeBlockMatch = cleaned.match(/```(?:csv)?\s*\n?([\s\S]*?)\n?\s*```/);
  if (codeBlockMatch) cleaned = codeBlockMatch[1].trim();
  return cleaned.replace(/^`+|`+$/g, "").trim();
};

const ALLOWED_OCR_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "application/pdf",
]);
const MAX_OCR_FILE_BYTES = 15 * 1024 * 1024; // 15 MB binary (~20 MB base64)

const validateOcrPayload = (image, mimeType) => {
  if (!image || typeof image !== "string") {
    return { ok: false, status: 400, code: "INVALID_DOCUMENT", message: "Document image or PDF data is required." };
  }
  const normalizedMime = String(mimeType || "image/jpeg").trim().toLowerCase();
  if (!ALLOWED_OCR_MIME_TYPES.has(normalizedMime)) {
    return {
      ok: false,
      status: 400,
      code: "UNSUPPORTED_FILE_TYPE",
      message: `Unsupported file type '${normalizedMime}'. Please upload a PDF, JPG, PNG, or WEBP document.`,
    };
  }
  const base64Data = image.includes("base64,") ? image.split("base64,")[1] : image;
  const cleanedB64 = String(base64Data || "").replace(/\s+/g, "");
  if (!cleanedB64 || cleanedB64.length < 16) {
    return { ok: false, status: 400, code: "INVALID_DOCUMENT", message: "Uploaded document appears empty or corrupted." };
  }
  const estimatedBytes = Math.floor((cleanedB64.length * 3) / 4);
  if (estimatedBytes > MAX_OCR_FILE_BYTES) {
    return {
      ok: false,
      status: 413,
      code: "FILE_TOO_LARGE",
      message: "Uploaded file exceeds the 15 MB limit. Please upload a smaller or compressed document.",
    };
  }
  return { ok: true, base64Data: cleanedB64, mimeType: normalizedMime, estimatedBytes };
};

const processWithGemini = async (base64Data, mimeType, promptText = INVOICE_EXTRACTION_PROMPT, requestId = null) => {
  const isImage = String(mimeType || "").startsWith("image/");
  const mediaStep = isImage
    ? { type: "image", data: base64Data, mime_type: mimeType }
    : { type: "document", data: base64Data, mime_type: mimeType || "application/pdf" };

  const res = await runGeminiInteraction({
    input: [
      { type: "text", text: promptText },
      mediaStep,
    ],
    apiVersion: "v1beta",
    timeoutMs: 25000,
    maxRetries: 1,
    allowFunctionCalls: false,
    client: testClientOverride || undefined,
    ...(requestId ? { requestId } : {}),
  });
  return res.text;
};

const parseInvoiceTextToCSV = (text) => {
  const lines = String(text || "").split("\n").map((l) => l.trim()).filter(Boolean);
  let invoiceNumber = "";
  let invoiceDate = "";
  let dueDate = "";
  let gstin = "";
  let email = "";
  let phone = "";
  let vendorName = "";
  let customerName = "";
  let subtotal = "";
  let tax = "";
  let grandTotal = "";
  const lineItems = [];

  const gstinRegex = /\b\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}\b/i;
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/;
  const phoneRegex = /(?:\+?\d{1,4}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!gstin && gstinRegex.test(line)) gstin = line.match(gstinRegex)[0];
    if (!email && emailRegex.test(line)) email = line.match(emailRegex)[0];
    if (!phone && phoneRegex.test(line)) phone = line.match(phoneRegex)[0];
    if (!invoiceNumber) {
      const m = line.match(/(?:invoice|inv|bill|doc|document)(?:\s*number|\s*no|\s*#)?[:.\s\-#]+([A-Z0-9\-]+)/i);
      if (m) invoiceNumber = m[1];
    }
    if (!invoiceDate) {
      const m = line.match(/(?:invoice\s*date|inv\s*date|date\s*of\s*issue|issue\s*date|date)[:.\s\-]+([0-9a-zA-Z\s\-\/\.,]+)/i);
      if (m && !line.toLowerCase().includes("due")) invoiceDate = m[1].trim();
    }
    if (!dueDate) {
      const m = line.match(/(?:due\s*date|payment\s*due)[:.\s\-]+([0-9a-zA-Z\s\-\/\.,]+)/i);
      if (m) dueDate = m[1].trim();
    }
    if (/bill to|invoice to|customer|client/i.test(line) && i + 1 < lines.length) {
      customerName = lines[i + 1].replace(/[:\-]/g, "").trim();
    }
    if (!subtotal) {
      const m = line.match(/(?:sub\s*total|subtotal|net\s*amount)[:.\s\-]+(?:rs\.?|inr|usd|[\$₹€£])?\s*([\d,]+\.?\d*)/i);
      if (m) subtotal = m[1].replace(/,/g, "");
    }
    if (!tax) {
      const m = line.match(/(?:gst|tax|vat|cgst|sgst|igst)(?:\s*\d+%)?\s*[:.\s\-#]+(?:rs\.?|inr|usd|[\$₹€£])?\s*([\d,]+\.?\d*)/i);
      if (m) tax = m[1].replace(/,/g, "");
    }
    if (!grandTotal) {
      const m = line.match(/(?:grand\s*total|total|amount\s*due|payable\s*amount)[:.\s\-]+(?:rs\.?|inr|usd|[\$₹€£])?\s*([\d,]+\.?\d*)/i);
      if (m && !line.toLowerCase().includes("sub")) grandTotal = m[1].replace(/,/g, "");
    }
  }

  for (let i = 0; i < Math.min(5, lines.length); i++) {
    const line = lines[i];
    if (!/invoice|bill to|date|tax|total/i.test(line) && !gstinRegex.test(line) && !emailRegex.test(line) && line.length > 3) {
      vendorName = line;
      break;
    }
  }

  for (const line of lines) {
    const lower = line.toLowerCase();
    if (/invoice|bill to|date|total|subtotal|gstin|tax|gst|vat|cgst|sgst|igst|page|phone|email|bank|payment terms|description|quantity|rate|price|amount/.test(lower)) {
      continue;
    }
    const m1 = line.match(/^(.+?)\s+(\d+)\s+([\d,]+\.?\d*)\s+([\d,]+\.?\d*)$/);
    if (m1) {
      lineItems.push({ description: m1[1].trim(), qty: m1[2], price: m1[3].replace(/,/g, ""), total: m1[4].replace(/,/g, "") });
      continue;
    }
    const m2 = line.match(/^(.+?)\s+([\d,]+\.?\d*)$/);
    if (m2) {
      const desc = m2[1].trim();
      const val = m2[2].replace(/,/g, "");
      if (desc.length > 2 && isNaN(desc)) {
        lineItems.push({ description: desc, qty: "1", price: val, total: val });
      }
    }
  }

  let csv = "PART 1 — Invoice Details\nlabel,value\n";
  csv += `Invoice Number,${invoiceNumber}\nInvoice Date,${invoiceDate}\nDue Date,${dueDate}\nVendor Name,${vendorName}\nCustomer Name,${customerName}\nGSTIN,${gstin}\nPhone,${phone}\nEmail,${email}\n`;
  csv += "\nPART 2 — Line Items Table\nDescription,Quantity,Price,Total\n";
  if (lineItems.length > 0) {
    lineItems.forEach((item) => {
      csv += `"${item.description}",${item.qty},${item.price},${item.total}\n`;
    });
  } else {
    csv += "No items found,1,0,0\n";
  }
  csv += "\nPART 3 — Totals\nlabel,value\n";
  csv += `Subtotal,${subtotal || grandTotal || "0"}\nTax,${tax || "0"}\nGrand Total,${grandTotal || subtotal || "0"}\n`;
  return csv;
};

const processWithLocalOCR = async (base64Data) => {
  const imageBuffer = Buffer.from(base64Data, "base64");
  const worker = await Tesseract.createWorker("eng", 1);
  try {
    const { data: { text } } = await worker.recognize(imageBuffer);
    return parseInvoiceTextToCSV(text);
  } finally {
    await worker.terminate();
  }
};

const processLocalPDF = async (base64Data) => {
  const pdfBuffer = Buffer.from(base64Data, "base64");
  const data = await pdfParse(pdfBuffer);
  return parseInvoiceTextToCSV(data.text || "");
};

// POST /api/ai/invoice-ocr
router.post("/invoice-ocr", verifyToken, async (req, res) => {
  const requestId = crypto.randomUUID();
  const userId = getAuthUserId(req);
  try {
    const { image, mimeType = "image/jpeg" } = req.body || {};
    const validated = validateOcrPayload(image, mimeType);
    if (!validated.ok) {
      return res.status(validated.status).json({
        success: false,
        code: validated.code,
        message: validated.message,
        requestId,
      });
    }

    const { base64Data, mimeType: cleanMimeType } = validated;
    const hasGemini = Boolean(resolveGeminiApiKey() || testClientOverride);
    const hasOpenRouter = Boolean(process.env.OPENROUTER_API_KEY?.trim());

    let text = null;
    let provider = null;
    let lastProviderError = null;

    if (hasGemini) {
      try {
        text = await processWithGemini(base64Data, cleanMimeType, INVOICE_EXTRACTION_PROMPT, requestId);
        provider = "gemini";
      } catch (geminiError) {
        lastProviderError = geminiError;
        console.warn(
          JSON.stringify({
            event: "ocr_provider_error",
            endpoint: "/api/ai/invoice-ocr",
            provider: "gemini",
            status: geminiError?.status || 500,
            code: geminiError?.code || "GEMINI_ERROR",
            requestId,
            userId,
            timestamp: new Date().toISOString(),
          })
        );
      }
    }

    if (!text && hasOpenRouter) {
      try {
        text = await callOpenRouter(INVOICE_EXTRACTION_PROMPT, base64Data, cleanMimeType);
        provider = "openrouter";
      } catch (orErr) {
        lastProviderError = lastProviderError || orErr;
        console.warn(
          JSON.stringify({
            event: "ocr_provider_error",
            endpoint: "/api/ai/invoice-ocr",
            provider: "openrouter",
            status: orErr?.status || 502,
            requestId,
            userId,
            timestamp: new Date().toISOString(),
          })
        );
      }
    }

    if (!text) {
      try {
        if (cleanMimeType === "application/pdf" || cleanMimeType.includes("pdf")) {
          text = await processLocalPDF(base64Data);
          provider = "local-pdf-parse";
        } else {
          text = await processWithLocalOCR(base64Data);
          provider = "local-tesseract";
        }
      } catch (localErr) {
        lastProviderError = lastProviderError || localErr;
      }
    }

    if (!text || !String(text).trim()) {
      const failStatus =
        lastProviderError?.status === 429
          ? 429
          : lastProviderError?.status === 502 || lastProviderError?.status === 503
            ? lastProviderError.status
            : 502;
      return res.status(failStatus).json({
        success: false,
        code: lastProviderError?.code || "OCR_EXTRACTION_FAILED",
        message: "Unable to extract text from this document. Please ensure the file is clear and try again.",
        requestId,
      });
    }

    const csvText = cleanCSVResponse(text);
    let storageInfo = null;
    try {
      storageInfo = await uploadInvoiceFile(image, cleanMimeType, `invoice_${userId || "tenant"}`);
    } catch {}

    console.info(
      JSON.stringify({
        event: "ocr_completed",
        endpoint: "/api/ai/invoice-ocr",
        provider,
        mimeType: cleanMimeType,
        status: 200,
        requestId,
        userId,
        timestamp: new Date().toISOString(),
      })
    );

    return res.json({
      success: true,
      csv: csvText,
      message: `Invoice CSV extracted successfully via ${provider}`,
      provider,
      storage: storageInfo,
      requestId,
    });
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "ocr_failed",
        endpoint: "/api/ai/invoice-ocr",
        status: error.status || 500,
        code: error.code || "OCR_INTERNAL_ERROR",
        requestId,
        userId,
        timestamp: new Date().toISOString(),
      })
    );
    return res.status(error.status || 500).json({
      success: false,
      code: error.code || "OCR_INTERNAL_ERROR",
      message: "Failed to process invoice with AI",
      requestId,
    });
  }
});

// POST /api/ai/extract-text
router.post("/extract-text", verifyToken, async (req, res) => {
  const requestId = crypto.randomUUID();
  const userId = getAuthUserId(req);
  try {
    const { image, mimeType = "image/jpeg" } = req.body || {};
    const validated = validateOcrPayload(image, mimeType);
    if (!validated.ok) {
      return res.status(validated.status).json({
        success: false,
        code: validated.code,
        message: validated.message,
        requestId,
      });
    }

    const { base64Data: base64Image, mimeType: cleanMimeType } = validated;
    const extractPrompt = "Extract all text from this image. Return only the text content, preserving the layout as much as possible.";
    let text = null;
    let provider = null;
    let lastProviderError = null;

    if (resolveGeminiApiKey() || testClientOverride) {
      try {
        text = await processWithGemini(base64Image, cleanMimeType, extractPrompt, requestId);
        provider = "gemini";
      } catch (err) {
        lastProviderError = err;
        console.warn(
          JSON.stringify({
            event: "ocr_provider_error",
            endpoint: "/api/ai/extract-text",
            provider: "gemini",
            status: err?.status || 500,
            code: err?.code || "GEMINI_ERROR",
            requestId,
            userId,
            timestamp: new Date().toISOString(),
          })
        );
      }
    }

    if (!text && process.env.OPENROUTER_API_KEY?.trim()) {
      try {
        text = await callOpenRouter(extractPrompt, base64Image, cleanMimeType);
        provider = "openrouter";
      } catch (orErr) {
        lastProviderError = lastProviderError || orErr;
      }
    }

    if (!text) {
      if (cleanMimeType === "application/pdf" || cleanMimeType.includes("pdf")) {
        const pdfData = await pdfParse(Buffer.from(base64Image, "base64"));
        text = pdfData.text;
        provider = "local-pdf-parse";
      } else {
        const worker = await Tesseract.createWorker("eng", 1);
        try {
          const { data: { text: localText } } = await worker.recognize(Buffer.from(base64Image, "base64"));
          text = localText;
          provider = "local-tesseract";
        } finally {
          await worker.terminate();
        }
      }
    }

    if (!text || !String(text).trim()) {
      const failStatus =
        lastProviderError?.status === 429
          ? 429
          : lastProviderError?.status === 502 || lastProviderError?.status === 503
            ? lastProviderError.status
            : 502;
      return res.status(failStatus).json({
        success: false,
        code: lastProviderError?.code || "OCR_EXTRACTION_FAILED",
        message: "Failed to extract text from document.",
        requestId,
      });
    }

    return res.json({ success: true, text, provider, message: "Text extracted successfully", requestId });
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "ocr_failed",
        endpoint: "/api/ai/extract-text",
        status: error.status || 500,
        code: error.code || "OCR_INTERNAL_ERROR",
        requestId,
        userId,
        timestamp: new Date().toISOString(),
      })
    );
    return res.status(error.status || 500).json({
      success: false,
      code: error.code || "OCR_INTERNAL_ERROR",
      message: "Failed to extract text",
      requestId,
    });
  }
});

// ============================================================================
// CHAT HISTORY ENDPOINTS (Authenticated User-Scoped)
// ============================================================================
const getAuthUserId = (req) => (req.user?._id ? req.user._id.toString() : req.user?.id);

router.get("/chat-history", verifyToken, async (req, res) => {
  try {
    const userId = getAuthUserId(req);
    const history = await ChatMessage.find({ userId }).sort({ timestamp: 1 });
    return res.json({
      success: true,
      history: history.map((msg) => ({
        id: msg._id,
        role: msg.role,
        content: msg.content,
        timestamp: msg.timestamp,
      })),
    });
  } catch (error) {
    console.error("Error fetching chat history:", error);
    return res.status(500).json({ success: false, message: "Failed to load chat history" });
  }
});

router.post("/chat-message", verifyToken, async (req, res) => {
  try {
    const userId = getAuthUserId(req);
    const { role, content } = req.body;
    if (!role || !content) {
      return res.status(400).json({ success: false, message: "Role and content are required" });
    }
    const newMessage = new ChatMessage({ userId, role, content });
    await newMessage.save();
    return res.status(201).json({
      success: true,
      message: {
        id: newMessage._id,
        role: newMessage.role,
        content: newMessage.content,
        timestamp: newMessage.timestamp,
      },
    });
  } catch (error) {
    console.error("Error saving chat message:", error);
    return res.status(500).json({ success: false, message: "Failed to save chat message" });
  }
});

router.delete("/chat-history", verifyToken, async (req, res) => {
  try {
    const userId = getAuthUserId(req);
    await ChatMessage.deleteMany({ userId });
    return res.json({ success: true, message: "Chat history cleared successfully" });
  } catch (error) {
    console.error("Error clearing chat history:", error);
    return res.status(500).json({ success: false, message: "Failed to clear chat history" });
  }
});

// ============================================================================
// SECURE BACKEND GEMINI HEALTH-CHECK ENDPOINTS (Phase 2)
// ============================================================================
// Simple sliding-window rate limiter on /api/ai/health to protect against abuse
const healthCheckHits = new Map();
const HEALTH_RATE_WINDOW_MS = 60_000;
const HEALTH_RATE_MAX = 30;

// GET /api/ai/health - Tests real Gemini generation + model discovery; never exposes API key
router.get("/health", verifyToken, async (req, res) => {
  const userId = getAuthUserId(req) || req.ip || "anon";
  const now = Date.now();
  const timestamps = (healthCheckHits.get(userId) || []).filter((t) => now - t < HEALTH_RATE_WINDOW_MS);
  if (timestamps.length >= HEALTH_RATE_MAX) {
    return res.status(429).json({
      success: false,
      provider: "gemini",
      errorCode: "RATE_LIMIT_EXCEEDED",
      code: "RATE_LIMIT_EXCEEDED",
      message: "Too many AI health checks. Please wait a minute before retrying.",
      requestId: crypto.randomUUID(),
    });
  }
  timestamps.push(now);
  healthCheckHits.set(userId, timestamps);

  const requestId = crypto.randomUUID();
  const health = await checkGeminiHealth({
    timeoutMs: 8000,
    client: testClientOverride || undefined,
    includeModelDiscovery: !testClientOverride,
    requestId,
  });

  return res.status(health.connected ? 200 : health.httpStatus || 503).json({
    success: health.connected,
    ...health,
  });
});

// GET /api/ai/config-status - Safe configuration inspection (supports ?verify=true)
router.get("/config-status", verifyToken, async (req, res) => {
  const cfg = validateGeminiConfig();
  const environment = process.env.NODE_ENV || "production";
  const dbHealthy = mongoose.connection.readyState === 1;
  const backendDiag = {
    reachable: true,
    status: dbHealthy ? "healthy" : "degraded",
  };

  if (String(req.query.verify || "").toLowerCase() === "true") {
    const health = await checkGeminiHealth({
      timeoutMs: 8000,
      client: testClientOverride || undefined,
      includeModelDiscovery: !testClientOverride,
    });
    return res.status(health.connected ? 200 : health.httpStatus || 503).json({
      ...health,
      success: health.connected,
      provider: cfg.configured ? "Gemini" : "none",
      keyConfigured: cfg.configured,
      configured: cfg.configured,
      keyPreview: cfg.keyPreview,
      environment,
      apiReachable: Boolean(health.apiReachable),
      warnings: cfg.warnings,
      backend: backendDiag,
      gemini: {
        configured: cfg.configured,
        authenticated: Boolean(health.connected && health.authenticationValid),
        model: health.model || cfg.configuredModel,
        generationTest: health.connected ? "passed" : "failed",
      },
    });
  }

  return res.json({
    success: true,
    provider: cfg.configured ? "Gemini" : "none",
    keyConfigured: cfg.configured,
    configured: cfg.configured,
    keyPreview: cfg.keyPreview,
    model: cfg.configuredModel,
    models: cfg.fallbackModels,
    apiVersion: cfg.apiVersion,
    environment,
    apiReachable: false,
    warnings: cfg.warnings,
    backend: backendDiag,
    gemini: {
      configured: cfg.configured,
      authenticated: null,
      model: cfg.configuredModel,
      generationTest: "not_tested",
    },
  });
});

// ============================================================================
// AUTHORITATIVE SAAS AI CFO CHAT ENDPOINT (Phases 3, 4, 5, 6, 7, 8)
// ============================================================================
const ALLOWED_PERIODS = new Set([
  "today",
  "yesterday",
  "this-week",
  "last-week",
  "this-month",
  "last-month",
  "this-quarter",
  "last-quarter",
  "this-year",
  "last-year",
  "all-time",
]);

const inferPeriodFromQuestion = (question, defaultPeriod = "this-month") => {
  const q = String(question || "").toLowerCase();
  if (/\blast month\b|\bprevious month\b/.test(q)) return "last-month";
  if (/\blast quarter\b|\bprevious quarter\b/.test(q)) return "last-quarter";
  if (/\bthis quarter\b|\bcurrent quarter\b/.test(q)) return "this-quarter";
  if (/\blast year\b|\bprevious year\b/.test(q)) return "last-year";
  if (/\bthis (year|financial year)\b/.test(q)) return "this-year";
  if (/\byesterday\b/.test(q)) return "yesterday";
  if (/\blast week\b/.test(q)) return "last-week";
  if (/\bthis week\b/.test(q)) return "this-week";
  if (/\btoday\b/.test(q)) return "today";
  if (/\ball[- ]time\b/.test(q)) return "all-time";
  return defaultPeriod;
};

router.post("/cfo-chat", verifyToken, async (req, res) => {
  const requestId = crypto.randomUUID();
  const startedAt = Date.now();

  try {
    const userId = getAuthUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        code: "AUTH_REQUIRED",
        message: "Authentication required.",
        requestId,
      });
    }

    const { period: rawPeriod = "this-month", startDate = null, endDate = null } = req.body || {};
    if (rawPeriod && !ALLOWED_PERIODS.has(String(rawPeriod))) {
      return res.status(400).json({
        success: false,
        code: "INVALID_PERIOD",
        message: `Unsupported reporting period '${rawPeriod}'.`,
        requestId,
      });
    }

    let history = Array.isArray(req.body?.history) ? [...req.body.history] : [];
    if (history.length === 0 && typeof req.body?.message === "string" && req.body.message.trim()) {
      history = [{ role: "user", content: req.body.message.trim() }];
    }
    history = history.map((entry) => ({
      ...entry,
      content: typeof entry?.content === "string" ? entry.content : (typeof entry?.text === "string" ? entry.text : ""),
    }));

    if (history.length === 0) {
      return res.status(400).json({
        success: false,
        code: "INVALID_REQUEST",
        message: "A non-empty chat history or message is required.",
        requestId,
      });
    }

    const latest = history[history.length - 1];
    if (!latest || latest.role !== "user" || typeof latest.content !== "string" || !latest.content.trim()) {
      return res.status(400).json({
        success: false,
        code: "INVALID_REQUEST",
        message: "The latest chat message must be a user question.",
        requestId,
      });
    }

    const question = latest.content.trim();
    const userRole = req.user?.role || "admin";

    // Role-based module restriction
    if (userRole === "instore" && /\b(payroll|salary|salaries|employee compensation|hire|new employee)\b/i.test(question)) {
      return res.status(403).json({
        success: false,
        code: "UNAUTHORIZED_FINANCIAL_MODULE",
        message: "Access to payroll and employee compensation records is restricted to administrators.",
        requestId,
      });
    }

    // 1. Classify question & resolve reporting period
    const inferredPeriod = inferPeriodFromQuestion(question, String(rawPeriod || "this-month"));
    const previousIntent = history
      .slice(0, -1)
      .reverse()
      .map((msg) => (msg.role === "user" ? recognizeFinancialIntent(msg.content) : null))
      .find(Boolean);

    const classification = classifyQuestion(question, previousIntent, history);
    const intent = classification.intent || recognizeFinancialIntent(question, previousIntent, history);
    const isGreeting = /^(hello|hi|hey|good\s+(morning|afternoon|evening)|greetings|who are you|what can you do)[\s!.]*$/i.test(question);

    const requiresLiveData =
      !isGreeting &&
      (classification.type === "LIVE_FINANCIAL_DATA" ||
        classification.type === "COMBINED" ||
        (/\b(my|our|current|actual|show|list|how much|balance|overdue|outstanding|afford|hire|top .*customers?|top .*suppliers?|compare this month)\b/i.test(question) &&
          classification.type !== "APPLICATION_KNOWLEDGE" &&
          classification.type !== "UNSUPPORTED_FEATURE"));

    // 2. Fetch company profile & baseline verified summary from MongoDB (tenant-scoped)
    let companyProfile = { companyName: "Your Business", gstin: "N/A", currency: "INR" };
    let summaryData = null;
    let baselineToolResult = null;
    let dbError = null;

    try {
      companyProfile = await getCompanyProfile({ userId });
      summaryData = await getDashboardSummary({ userId, period: inferredPeriod, startDate, endDate });

      if (requiresLiveData) {
        baselineToolResult = await queryFinancialTool({
          userId,
          intent,
          period: inferredPeriod,
          question,
        });
      }
    } catch (err) {
      dbError = err;
      console.error(JSON.stringify({ event: "cfo_db_retrieval_error", requestId, userId, error: err.message }));
      if (err.status === 400) {
        return res.status(400).json({
          success: false,
          code: "INVALID_DATE_RANGE",
          message: err.message,
          requestId,
        });
      }
      if (requiresLiveData) {
        return res.status(503).json({
          success: false,
          code: "FINANCIAL_DATA_UNAVAILABLE",
          message: "I could not retrieve your company's live accounting records right now. Please try again.",
          requestId,
        });
      }
    }

    // 3. Retrieve verified application knowledge if relevant
    let appKnowledgeSnippet = "";
    if (classification.knowledge) {
      appKnowledgeSnippet = formatKnowledgeAnswer(classification.knowledge);
    } else {
      const qaMatch = retrieveKnowledge(question);
      if (qaMatch?.bestMatch && qaMatch.score > 0.35) {
        appKnowledgeSnippet = `Workflow Topic: ${qaMatch.bestMatch.title || qaMatch.bestMatch.topic}\nVerified Steps:\n${qaMatch.bestMatch.answer}`;
      }
    }

    // 4. Construct authoritative CFO system instruction
    const businessName = companyProfile.companyName || "Your Business";
    const systemInstruction = `${SHREE_ANDAL_SYSTEM_PROMPT}

### AUTHENTICATED COMPANY CONTEXT:
- Company Name: ${businessName}
- GSTIN: ${companyProfile.gstin || "N/A"}
- Currency: ${companyProfile.currency || "INR"} (₹)
- Active Reporting Period: ${summaryData?.reportingDate || inferredPeriod} (${summaryData?.period || inferredPeriod})
- Last Updated: ${summaryData?.lastUpdated || new Date().toISOString()}

### BASELINE VERIFIED FINANCIAL METRICS (Authoritative from SaaISS Database):
${summaryData ? `- Total Revenue: ₹${(summaryData.totalRevenue || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
- Total Expenses: ₹${(summaryData.totalExpenses || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
- Gross Profit: ₹${(summaryData.grossProfit || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Gross Margin: ${summaryData.grossProfitMargin || 0}%)
- Net Profit: ₹${(summaryData.netProfit || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Net Margin: ${summaryData.netProfitMargin || 0}%, ${summaryData.isProfitable ? "Profitable" : "Operating at Loss"})
- Total Receivables (AR): ₹${(summaryData.totalReceivables || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
- Total Payables (AP): ₹${(summaryData.totalPayables || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
- Net GST Payable: ₹${(summaryData.gstPayable || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
- Open Sales Invoices: ${summaryData.metrics?.openSalesInvoicesCount || 0}
- Open Purchase Bills: ${summaryData.metrics?.openPurchaseInvoicesCount || 0}` : "- Live database metrics unavailable for this request."}

${baselineToolResult ? `### PRE-FETCHED PRIMARY TOOL RESULT (${baselineToolResult.tool || intent}):\n${JSON.stringify(baselineToolResult, null, 2)}\n` : ""}
${appKnowledgeSnippet ? `### VERIFIED SAAS APPLICATION WORKFLOW KNOWLEDGE:\n${appKnowledgeSnippet}\n` : ""}
Use the provided function tools whenever you need additional granular data (such as overdue invoices, top customers, vendor breakdown, trial balance, payment history, balance sheet, cash flow, or period comparisons). Never invent or guess any amount.`;

    // 5. Execute Gemini Interactions API with controlled function calling
    const steps = formatHistoryToInteractionSteps(history);
    const executeTool = createCfoToolExecutor({
      userId,
      userRole,
      defaultPeriod: inferredPeriod,
      requestId,
    });

    const geminiResult = await runGeminiToolLoop({
      input: steps.length > 0 ? steps : question,
      systemInstruction,
      tools: CFO_TOOL_DECLARATIONS,
      executeTool,
      generationConfig: {
        temperature: 0.2,
        max_output_tokens: 2048,
      },
      maxToolRounds: 5,
      timeoutMs: 15000,
      maxRetries: 2,
      client: testClientOverride || undefined,
      requestId,
    });

    // 6. Combine pre-fetched baseline tool + any dynamic Gemini function calls for validation
    const allToolResults = [
      ...(baselineToolResult ? [{ success: true, toolName: baselineToolResult.tool || intent, data: baselineToolResult }] : []),
      ...(geminiResult.toolCallsExecuted || []).map((t) => ({
        success: !t.isError && t.result?.success !== false,
        error: Boolean(t.isError || t.result?.error),
        toolName: t.name,
        message: t.result?.message,
        data: t.result?.data || t.result,
      })),
    ];

    // 7. Run Answer-Validation Layer (Phase 7)
    const validation = validateCfoAnswer({
      question,
      replyText: geminiResult.text,
      requiresLiveFinancialData: requiresLiveData,
      toolResults: allToolResults,
      summaryData: dbError ? null : summaryData,
      expectedPeriod: inferredPeriod,
      expectedCurrency: "INR",
    });

    if (!validation.valid) {
      console.warn(
        JSON.stringify({
          event: "cfo_answer_validation_failed",
          requestId,
          userId,
          code: validation.code,
          reason: validation.reason,
        })
      );
      return res.status(422).json({
        success: false,
        code: validation.code,
        message: validation.fallbackMessage,
        reason: validation.reason,
        sourceBreakdown: {
          companyName: businessName,
          period: summaryData?.period || inferredPeriod,
          reportingDate: summaryData?.reportingDate || null,
          currency: "INR",
          lastUpdated: summaryData?.lastUpdated || new Date().toISOString(),
        },
        requestId,
      });
    }

    const toolUsed =
      geminiResult.toolCallsExecuted?.[0]?.name ||
      baselineToolResult?.tool ||
      (requiresLiveData ? intent : null);

    return res.json({
      success: true,
      reply: geminiResult.text,
      model: geminiResult.model,
      requestId,
      durationMs: Date.now() - startedAt,
      tool: toolUsed,
      toolsExecuted: (geminiResult.toolCallsExecuted || []).map((t) => ({
        name: t.name,
        arguments: t.arguments,
        ok: !t.isError,
      })),
      result: baselineToolResult || geminiResult.toolCallsExecuted?.[0]?.result?.data || null,
      sourceBreakdown: {
        ...validation.sourceBreakdown,
        companyName: businessName,
      },
    });
  } catch (error) {
    const classified = classifyGeminiError(error, resolveGeminiApiKey(), requestId);
    const configuredModel = getConfiguredGeminiModels()[0];
    console.error(
      JSON.stringify({
        event: "cfo_chat_failed",
        requestId,
        userId: getAuthUserId(req),
        provider: "gemini",
        model: configuredModel,
        apiVersion: GEMINI_API_VERSION,
        httpStatus: classified.status,
        errorCode: classified.code,
        reason: classified.reason || null,
        message: classified.message,
      })
    );

    return res.status(classified.status || 500).json({
      success: false,
      provider: "gemini",
      errorCode: classified.code,
      code: classified.code,
      message: classified.message,
      model: configuredModel,
      apiVersion: GEMINI_API_VERSION,
      httpStatus: classified.status || 500,
      retryable: Boolean(classified.retryable),
      requestId,
    });
  }
});

// Legacy path delegates cleanly to the repaired controller
router.post("/cfo-chat-legacy", verifyToken, (req, res, next) => {
  req.url = "/cfo-chat";
  router.handle(req, res, next);
});

export default router;

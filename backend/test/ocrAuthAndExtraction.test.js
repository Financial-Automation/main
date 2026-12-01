import test from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import express from "express";
import { authenticateUser } from "../utils/authMiddleware.js";
import aiRoutes, { setGeminiClientOverride } from "../routes/aiRoutes.js";
import scannedDocRoutes from "../routes/scannedDocRoutes.js";
import User from "../models/User.js";

let mongod;
let app;
let server;
let serverPort;
let tokenCompanyA;
let tokenCompanyB;
let expiredToken;

const userAId = new mongoose.Types.ObjectId();
const userBId = new mongoose.Types.ObjectId();
const PNG_1X1_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";
const MINIMAL_PDF_B64 = Buffer.from(
  "%PDF-1.1\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
).toString("base64");

test.before(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || "ocr_test_jwt_secret_123456";
  process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || "AIzaSyOcrTestMockKey1234567890";

  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  await User.create([
    {
      _id: userAId,
      email: "ocr_company_a@saaiss.in",
      password: "Password123!",
      name: "Owner A",
      sellerName: "Alpha Logistics Pvt Ltd",
      role: "admin",
      subscriptionStatus: "active",
    },
    {
      _id: userBId,
      email: "ocr_company_b@saaiss.in",
      password: "Password123!",
      name: "Owner B",
      sellerName: "Beta Retail Pvt Ltd",
      role: "admin",
      subscriptionStatus: "active",
    },
  ]);

  tokenCompanyA = jwt.sign(
    { id: userAId.toString(), _id: userAId.toString(), email: "ocr_company_a@saaiss.in", role: "admin" },
    process.env.JWT_SECRET,
    { expiresIn: "1h" }
  );
  tokenCompanyB = jwt.sign(
    { id: userBId.toString(), _id: userBId.toString(), email: "ocr_company_b@saaiss.in", role: "admin" },
    process.env.JWT_SECRET,
    { expiresIn: "1h" }
  );
  expiredToken = jwt.sign(
    { id: userAId.toString(), _id: userAId.toString(), email: "ocr_company_a@saaiss.in", role: "admin" },
    process.env.JWT_SECRET,
    { expiresIn: -10 }
  );

  app = express();
  app.use(express.json({ limit: "30mb" }));
  app.use("/api/ai", authenticateUser, aiRoutes);
  app.use("/api/scanned-docs", authenticateUser, scannedDocRoutes);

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

test("OCR Auth 1: Logged-out request (no token) returns 401 Access denied. No token provided.", async () => {
  const res = await fetch(`http://127.0.0.1:${serverPort}/api/ai/invoice-ocr`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image: `data:image/png;base64,${PNG_1X1_B64}`, mimeType: "image/png" }),
  });
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.match(body.message, /Access denied\. No token provided\./i);
});

test("OCR Auth 2: Expired or invalid JWT token is rejected with 401", async () => {
  const resExp = await fetch(`http://127.0.0.1:${serverPort}/api/ai/invoice-ocr`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${expiredToken}`,
    },
    body: JSON.stringify({ image: `data:image/png;base64,${PNG_1X1_B64}`, mimeType: "image/png" }),
  });
  assert.equal(resExp.status, 401);

  const resBad = await fetch(`http://127.0.0.1:${serverPort}/api/ai/extract-text`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer invalid.jwt.token",
    },
    body: JSON.stringify({ image: `data:image/png;base64,${PNG_1X1_B64}`, mimeType: "image/png" }),
  });
  assert.equal(resBad.status, 401);
});

test("OCR Validation 3: Rejects unsupported file types (400), empty files (400), and >15MB payloads (413)", async () => {
  const badMime = await fetch(`http://127.0.0.1:${serverPort}/api/ai/invoice-ocr`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenCompanyA}`,
    },
    body: JSON.stringify({ image: PNG_1X1_B64, mimeType: "application/x-msdownload" }),
  });
  assert.equal(badMime.status, 400);

  const emptyImg = await fetch(`http://127.0.0.1:${serverPort}/api/ai/invoice-ocr`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenCompanyA}`,
    },
    body: JSON.stringify({ image: "", mimeType: "image/png" }),
  });
  assert.equal(emptyImg.status, 400);

  const largePayload = "A".repeat(21 * 1024 * 1024);
  const tooLarge = await fetch(`http://127.0.0.1:${serverPort}/api/ai/invoice-ocr`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenCompanyA}`,
    },
    body: JSON.stringify({ image: largePayload, mimeType: "application/pdf" }),
  });
  assert.equal(tooLarge.status, 413);
});

test("OCR Extraction 4: Authenticated PDF, PNG, and JPG uploads extract structured invoice CSV cleanly", async () => {
  const seenInputs = [];
  setGeminiClientOverride({
    interactions: {
      create: async (params) => {
        seenInputs.push(params.input);
        const media = params.input?.[1];
        const csv =
          "PART 1 — Invoice Details\nlabel,value\nInvoice Number,INV-OCR-2026\nInvoice Date,2026-12-01\nGSTIN,33AAAAA0000A1Z5\n\nPART 2 — Line Items Table\nDescription,Quantity,Price,Total\nCloud Audit Service,1,1000.00,1000.00\n\nPART 3 — Totals\nlabel,value\nSubtotal,1000.00\nCGST,90.00\nSGST,90.00\nGrand Total,1180.00";
        return {
          status: "completed",
          output_text: csv,
          steps: [{ type: "model_output", content: [{ type: "text", text: `${csv}\n<!-- mime:${media?.mime_type} -->` }] }],
        };
      },
    },
  });

  // 1. PDF upload
  const pdfRes = await fetch(`http://127.0.0.1:${serverPort}/api/ai/invoice-ocr`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenCompanyA}`,
    },
    body: JSON.stringify({
      image: `data:application/pdf;base64,${MINIMAL_PDF_B64}`,
      mimeType: "application/pdf",
    }),
  });
  assert.equal(pdfRes.status, 200);
  const pdfBody = await pdfRes.json();
  assert.equal(pdfBody.success, true);
  assert.equal(pdfBody.provider, "gemini");
  assert.match(pdfBody.csv, /INV-OCR-2026/);
  assert.equal(seenInputs[0][1].type, "document");
  assert.equal(seenInputs[0][1].mime_type, "application/pdf");

  // 2. PNG upload
  const pngRes = await fetch(`http://127.0.0.1:${serverPort}/api/ai/invoice-ocr`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenCompanyA}`,
    },
    body: JSON.stringify({
      image: `data:image/png;base64,${PNG_1X1_B64}`,
      mimeType: "image/png",
    }),
  });
  assert.equal(pngRes.status, 200);
  assert.equal(seenInputs[1][1].type, "image");
  assert.equal(seenInputs[1][1].mime_type, "image/png");

  // 3. JPG upload + extract-text
  const jpgRes = await fetch(`http://127.0.0.1:${serverPort}/api/ai/extract-text`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenCompanyA}`,
    },
    body: JSON.stringify({
      image: `data:image/jpeg;base64,${PNG_1X1_B64}`,
      mimeType: "image/jpeg",
    }),
  });
  assert.equal(jpgRes.status, 200);
  const jpgBody = await jpgRes.json();
  assert.equal(jpgBody.success, true);
  assert.equal(seenInputs[2][1].type, "image");
  assert.equal(seenInputs[2][1].mime_type, "image/jpeg");
});

test("OCR Tenant Isolation 5: Scanned docs saved by Company A are isolated from Company B", async () => {
  const csvB64 = Buffer.from("Invoice Number,INV-A1\nTotal,500").toString("base64");

  const saveRes = await fetch(`http://127.0.0.1:${serverPort}/api/scanned-docs/save`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenCompanyA}`,
    },
    body: JSON.stringify({ fileData: csvB64, fileName: "companyA_inv.csv", mimeType: "text/csv" }),
  });
  assert.equal(saveRes.status, 201);
  const saved = await saveRes.json();
  assert.ok(saved.docId);

  const listBRes = await fetch(`http://127.0.0.1:${serverPort}/api/scanned-docs/all`, {
    headers: { Authorization: `Bearer ${tokenCompanyB}` },
  });
  assert.equal(listBRes.status, 200);
  const listB = await listBRes.json();
  assert.equal(listB.documents.length, 0);

  const delBRes = await fetch(`http://127.0.0.1:${serverPort}/api/scanned-docs/${saved.docId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${tokenCompanyB}` },
  });
  assert.equal(delBRes.status, 404);
});

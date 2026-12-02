import { request, ensureServerReady, assert } from "./test_helper.js";

export async function runFinancialRegression() {
  console.log("\n==========================================");
  console.log("📊 PART 10: FINANCIAL REGRESSION TEST SUITE");
  console.log("==========================================");

  await ensureServerReady();
  const timestamp = Date.now();
  const testEmail = `financial_test_${timestamp}@example.com`;

  // Step 1: Create user account
  const signupRes = await request("/signup-trial", { method: "POST" }, {
    email: testEmail,
    password: "Password123!",
    storePassword: "StorePassword123!",
    name: "Financial Test Business",
    role: "admin"
  });
  assert.strictEqual(signupRes.status, 201, "Account creation failed");
  const token = signupRes.body.token;

  // Step 2: Create known Sales Invoice (Income = ₹100,000)
  console.log("\n1. Seeding controlled financial transactions (Income: ₹100,000)...");
  const invRes = await request("/invoice/create", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` }
  }, {
    invoiceNumber: `INV-FIN-${timestamp}`,
    invoiceDate: new Date().toISOString(),
    dueDate: new Date().toISOString(),
    businessName: "Financial Test Business",
    customerName: "Enterprise Client",
    items: [{ productName: "License Fee", quantity: 1, unitPrice: 100000, total: 100000 }],
    subtotal: 100000,
    taxAmount: 0,
    grandTotal: 100000,
    amountPaid: 100000,
    balanceDue: 0
  });
  assert.strictEqual(invRes.status, 201, "Invoice creation failed");
  console.log("   ✓ Income transaction recorded (₹100,000)");

  // Step 3: Test Profit & Loss Statement Endpoint
  console.log("\n2. Testing Profit & Loss Statement generation (/api/profitloss/generate)...");
  const plRes = await request("/profitloss/generate?period=this-month", {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.strictEqual(plRes.status, 200, "P&L generation must return 200");
  assert.ok(plRes.body.totalRevenue >= 100000, "P&L Total Revenue must include income transaction");
  console.log(`   ✓ P&L Revenue verified: ₹${plRes.body.totalRevenue.toLocaleString()} | Net Profit: ₹${plRes.body.netProfit.toLocaleString()}`);

  // Step 4: Test Balance Sheet Endpoint
  console.log("\n3. Testing Balance Sheet generation (/api/balance/generate)...");
  const bsRes = await request("/balance/generate?period=this-month", {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.strictEqual(bsRes.status, 200, "Balance Sheet generation must return 200");
  assert.ok(bsRes.body.assets || bsRes.body.equity, "Balance Sheet should return financial components");
  console.log("   ✓ Balance Sheet components generated successfully");

  // Step 5: Test Cash Flow Statement Endpoint
  console.log("\n4. Testing Cash Flow Statement generation (/api/cashflow-statement/generate)...");
  const cfRes = await request("/cashflow-statement/generate?period=this-month", {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.strictEqual(cfRes.status, 200, "Cash Flow Statement generation must return 200");
  console.log("   ✓ Cash Flow Statement generated successfully");

  // Step 6: Test Financial Ratios Endpoint
  console.log("\n5. Testing Financial Ratios calculation (/api/financial-ratios/generate)...");
  const ratioRes = await request("/financial-ratios/generate?period=this-month", {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.strictEqual(ratioRes.status, 200, "Financial Ratios generation must return 200");
  assert.ok(ratioRes.body.ratios, "Financial Ratios payload must be present");
  console.log("   ✓ Financial Ratios computed successfully");

  // Step 7: Test Tax & GST Analytics Endpoint
  console.log("\n6. Testing Tax & GST Analytics (/api/tax/analytics)...");
  const gstRes = await request("/tax/analytics?period=this-month", {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.strictEqual(gstRes.status, 200, "GST Analytics must return 200");
  console.log("   ✓ Tax & GST Analytics generated successfully");

  // Step 8: Test Credit Sales Recognition in Profit & Loss (Accrual Sales vs Cash Bookkeeping)
  console.log("\n7. Testing Credit Sales Recognition in Profit & Loss...");
  const draftCreditRes = await request("/invoice/create", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` }
  }, {
    invoiceNumber: `INV-DRAFT-CR-${timestamp}`,
    invoiceDate: new Date().toISOString(),
    dueDate: new Date(Date.now() + 15 * 86400000).toISOString(),
    businessName: "Financial Test Business",
    customerName: "Draft Credit Client",
    items: [{ productName: "Draft Credit Item", quantity: 1, unitPrice: 15000, total: 15000 }],
    subtotal: 15000,
    taxAmount: 0,
    grandTotal: 15000,
    amountPaid: 0,
    balanceDue: 15000,
    paymentMethod: "credit",
    status: "draft"
  });
  assert.strictEqual(draftCreditRes.status, 201, "Draft credit invoice creation failed");

  const plAfterDraftRes = await request("/profitloss/generate?period=this-month", {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.strictEqual(plAfterDraftRes.status, 200);
  assert.strictEqual(plAfterDraftRes.body.sales, 100000, "Draft credit invoice must NOT be included in P&L sales");
  assert.strictEqual(plAfterDraftRes.body.totalRevenue, 100000, "Draft credit invoice must NOT be included in P&L revenue");

  const creditInvRes = await request("/invoice/create", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` }
  }, {
    invoiceNumber: `INV-CREDIT-${timestamp}`,
    invoiceDate: new Date().toISOString(),
    dueDate: new Date(Date.now() + 15 * 86400000).toISOString(),
    businessName: "Financial Test Business",
    customerName: "Credit Buyer",
    items: [{ productName: "Sold Credit Product", quantity: 1, unitPrice: 25000, total: 25000 }],
    subtotal: 25000,
    taxAmount: 0,
    grandTotal: 25000,
    amountPaid: 0,
    balanceDue: 25000,
    paymentMethod: "credit",
    status: "sent"
  });
  assert.strictEqual(creditInvRes.status, 201, "Credit invoice creation failed");
  const creditInvoiceId = creditInvRes.body.invoiceId || creditInvRes.body.invoice._id;

  const bkRes = await request("/bookkeeping/all", {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.strictEqual(bkRes.status, 200);
  const creditBkEntry = (bkRes.body.entries || []).find(e => e.referenceId === `invoice_${creditInvoiceId}`);
  assert.strictEqual(creditBkEntry, undefined, "Unpaid credit invoice must remain absent from Bookkeeping cash income");

  const plAfterCreditRes = await request("/profitloss/generate?period=this-month", {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.strictEqual(plAfterCreditRes.status, 200);
  assert.strictEqual(plAfterCreditRes.body.sales, 125000, "P&L Sales MUST recognize finalized ₹25,000 credit invoice");
  assert.strictEqual(plAfterCreditRes.body.totalRevenue, 125000, "P&L Total Revenue MUST recognize finalized ₹25,000 credit invoice");
  assert.ok(plAfterCreditRes.body.netProfit >= 125000, "P&L Net Profit MUST include finalized credit sale");
  assert.strictEqual(plAfterCreditRes.body.cashNetProfit, 100000, "Dashboard Top cashNetProfit MUST remain unchanged by unpaid credit sales");

  const partialCreditRes = await request("/invoice/create", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` }
  }, {
    invoiceNumber: `INV-PARTIAL-CR-${timestamp}`,
    invoiceDate: new Date().toISOString(),
    dueDate: new Date(Date.now() + 15 * 86400000).toISOString(),
    businessName: "Financial Test Business",
    customerName: "Partial Credit Buyer",
    items: [{ productName: "Partial Credit Product", quantity: 1, unitPrice: 10000, total: 10000 }],
    subtotal: 10000,
    taxAmount: 0,
    grandTotal: 10000,
    amountPaid: 4000,
    balanceDue: 6000,
    paymentMethod: "credit",
    status: "partial"
  });
  assert.strictEqual(partialCreditRes.status, 201, "Partial credit invoice creation failed");

  const plAfterPartialRes = await request("/profitloss/generate?period=this-month", {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.strictEqual(plAfterPartialRes.status, 200);
  assert.strictEqual(plAfterPartialRes.body.sales, 135000, "P&L Sales MUST count partial-paid credit invoice once at full ₹10,000 without double counting");
  assert.strictEqual(plAfterPartialRes.body.totalRevenue, 135000, "P&L Total Revenue MUST equal ₹1,35,000");

  // Verify Cash Flow Statement reports actual collected cash (100,000 + 4,000 = 104,000) and Month-Year period resolution
  const cfAfterPartialRes = await request("/cashflow-statement/generate?period=this-month", {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.strictEqual(cfAfterPartialRes.status, 200);
  assert.strictEqual(cfAfterPartialRes.body.totalInflow, 104000, "Cash Flow inflow MUST equal strictly collected cash (₹1,04,000)");
  assert.strictEqual(cfAfterPartialRes.body.cashFlow.receivables, 31000, "Cumulative open receivables MUST include credit + partial unpaid balances (excluding drafts)");

  console.log("   ✓ P&L recognized full credit & partial-paid sales without double counting, Dashboard top cashNetProfit & Cash Flow stayed accurate");

  console.log("\n✅ FINANCIAL REGRESSION TEST SUITE PASSED 100%");
}

if (process.argv[1].endsWith("07_financial.test.js")) {
  runFinancialRegression().catch(err => {
    console.error("❌ Financial Regression Failed:", err);
    process.exit(1);
  });
}

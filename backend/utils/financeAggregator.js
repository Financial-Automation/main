import mongoose from "mongoose";
import BookkeepingEntry from "../models/BookkeepingEntry.js";
import Sale from "../models/Sale.js";

// Safe 15-second max TTL tenant-isolated in-memory cache for read-only financial summaries
const financeCache = new Map();
const FINANCE_CACHE_TTL_MS = 15000;

export function invalidateFinanceCache(userId) {
    if (!userId) return;
    const userIdStr = userId.toString();
    for (const key of financeCache.keys()) {
        if (key.startsWith(userIdStr + ":")) {
            financeCache.delete(key);
        }
    }
}

const getCachedOrFetch = async (cacheKey, fetchFn) => {
    const cached = financeCache.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp < FINANCE_CACHE_TTL_MS)) {
        return cached.data;
    }
    const data = await fetchFn();
    financeCache.set(cacheKey, { data, timestamp: Date.now() });
    return data;
};

// Helper to get models registered inline in routes
const getInvoiceModel = () => {
    try {
        return mongoose.model("Invoice");
    } catch (e) {
        return mongoose.model("Invoice", new mongoose.Schema({}, { strict: false }));
    }
};

const getPurchaseInvoiceModel = () => {
    try {
        return mongoose.model("PurchaseInvoice");
    } catch (e) {
        return mongoose.model("PurchaseInvoice", new mongoose.Schema({}, { strict: false }));
    }
};

const getInventoryItemModel = () => {
    try {
        return mongoose.model("InventoryItem");
    } catch (e) {
        return mongoose.model("InventoryItem", new mongoose.Schema({}, { strict: false }));
    }
};

const roundDec = (val) => Math.round((Number(val) || 0) * 100) / 100;

const buildUserFilter = (userId) => {
    const idStr = String(userId || "");
    if (!idStr) throw new Error("Missing authenticated user context");
    if (mongoose.Types.ObjectId.isValid(idStr)) {
        const userObjectId = new mongoose.Types.ObjectId(idStr);
        return {
            $or: [
                { userId: userObjectId },
                { userId: idStr },
                { createdBy: idStr }
            ]
        };
    }
    return {
        $or: [
            { userId: idStr },
            { createdBy: idStr }
        ]
    };
};

const isCancelledRecord = (doc) => {
    if (!doc || doc.isDeleted) return true;
    const st = String(doc.status || "").toLowerCase();
    const pst = String(doc.paymentStatus || "").toLowerCase();
    return ["cancelled", "void", "voided"].includes(st) || ["cancelled", "void", "voided"].includes(pst);
};

// Resolve selected period to start and end Dates
export function resolvePeriod(period) {
    const now = new Date();
    let startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    let endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    if (period === "this-month") {
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    } else if (period === "last-month") {
        startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        endDate = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    } else if (period === "this-quarter") {
        const currentQuarter = Math.floor(now.getMonth() / 3);
        startDate = new Date(now.getFullYear(), currentQuarter * 3, 1);
        endDate = new Date(now.getFullYear(), (currentQuarter + 1) * 3, 0, 23, 59, 59, 999);
    } else if (period === "last-quarter") {
        const currentQuarter = Math.floor(now.getMonth() / 3);
        startDate = new Date(now.getFullYear(), (currentQuarter - 1) * 3, 1);
        endDate = new Date(now.getFullYear(), currentQuarter * 3, 0, 23, 59, 59, 999);
    } else if (period === "this-year") {
        startDate = new Date(now.getFullYear(), 0, 1);
        endDate = new Date(now.getFullYear(), 12, 0, 23, 59, 59, 999);
    } else if (period === "last-year") {
        startDate = new Date(now.getFullYear() - 1, 0, 1);
        endDate = new Date(now.getFullYear() - 1, 12, 0, 23, 59, 59, 999);
    } else if (period === "all-time") {
        startDate = new Date(2000, 0, 1);
        endDate = new Date(2100, 11, 31, 23, 59, 59, 999);
    } else if (typeof period === "string" && period.trim()) {
        const cleaned = period.trim();
        const quarterMatch = cleaned.match(/^Q([1-4])\s+(\d{4})$/i);
        const yearMatch = cleaned.match(/^(\d{4})$/);
        const monthYearMatch = cleaned.match(/^([a-zA-Z]+)\s+(\d{4})$/);

        if (quarterMatch) {
            const qIdx = Number(quarterMatch[1]) - 1;
            const yr = Number(quarterMatch[2]);
            startDate = new Date(yr, qIdx * 3, 1);
            endDate = new Date(yr, (qIdx + 1) * 3, 0, 23, 59, 59, 999);
        } else if (yearMatch) {
            const yr = Number(yearMatch[1]);
            startDate = new Date(yr, 0, 1);
            endDate = new Date(yr, 12, 0, 23, 59, 59, 999);
        } else if (monthYearMatch) {
            const parsed = new Date(`${monthYearMatch[1]} 1, ${monthYearMatch[2]}`);
            if (!isNaN(parsed.getTime())) {
                startDate = new Date(parsed.getFullYear(), parsed.getMonth(), 1);
                endDate = new Date(parsed.getFullYear(), parsed.getMonth() + 1, 0, 23, 59, 59, 999);
            }
        }
    }

    return { startDate, endDate };
}

/**
 * Calculates central financial metrics using BookkeepingEntry as the primary ledger,
 * with safe fallback to non-cancelled Sales/Purchase invoices when ledger entries are absent.
 */
export async function getFinanceMetrics(userId, start, end) {
    const cacheKey = `${userId}:metrics:${start}:${end}`;
    return getCachedOrFetch(cacheKey, async () => {
    const startDate = new Date(start);
    const endDate = new Date(end);
    const userFilter = buildUserFilter(userId);

    const Invoice = getInvoiceModel();
    const PurchaseInvoice = getPurchaseInvoiceModel();

    // Parallelize independent database queries with selective field projections and .lean()
    const [bookkeepingEntries, salesInvoices, purchaseInvoices] = await Promise.all([
        BookkeepingEntry.find({
            ...userFilter,
            isDeleted: { $ne: true },
            date: { $gte: startDate, $lte: endDate }
        }).select("type amount category date referenceId").lean(),
        Invoice ? Invoice.find({
            ...userFilter,
            isDeleted: { $ne: true },
            sourceInvoiceType: { $ne: "purchase" },
            invoiceDate: { $lte: endDate }
        }).select("paymentStatus status isDeleted balanceDue balance grandTotal total amountPaid paid paymentMethod saleType isCredit taxAmount totalTax refundAmount invoiceDate createdAt invoiceNumber").lean() : Promise.resolve([]),
        PurchaseInvoice ? PurchaseInvoice.find({
            ...userFilter,
            isDeleted: { $ne: true },
            createdAt: { $lte: endDate }
        }).select("status paymentStatus isDeleted balance total grandTotal paid amountPaid totalTax taxAmount billDate createdAt paymentMethod").lean() : Promise.resolve([])
    ]);

    const bkIncomeEntries = bookkeepingEntries.filter(e => e.type === "income" || e.type === "Income");
    const bkExpenseEntries = bookkeepingEntries.filter(e => e.type === "expense" || e.type === "Expense");

    const bkTotalRevenue = roundDec(bkIncomeEntries.reduce((sum, e) => sum + (Number(e.amount) || 0), 0));
    const bkTotalExpenses = roundDec(bkExpenseEntries.reduce((sum, e) => sum + (Number(e.amount) || 0), 0));

    const bkIncomeByRef = new Map();
    bkIncomeEntries.forEach(e => {
        if (e.referenceId) {
            bkIncomeByRef.set(e.referenceId, (bkIncomeByRef.get(e.referenceId) || 0) + (Number(e.amount) || 0));
        }
    });

    const isInMetricsPeriod = (rawDate) => {
        if (!rawDate) return false;
        const d = new Date(rawDate);
        return !isNaN(d.getTime()) && d >= startDate && d <= endDate;
    };

    const isDraftStatus = (inv) => String(inv?.status || "").trim().toLowerCase() === "draft";

    const activeSales = salesInvoices.filter(inv => !isCancelledRecord(inv) && !isDraftStatus(inv));
    const unbookedCreditSales = roundDec(activeSales.reduce((sum, inv) => {
        if (!isInMetricsPeriod(inv.invoiceDate || inv.createdAt)) return sum;
        const invTotal = Math.max(0, (Number(inv.grandTotal ?? inv.total ?? inv.subtotal) || 0) - (Number(inv.refundAmount) || 0));
        if (invTotal <= 0) return sum;

        const refById = bkIncomeByRef.get(`invoice_${inv._id}`) || 0;
        const refByNo = inv.invoiceNumber ? (bkIncomeByRef.get(`invoice_${inv.invoiceNumber}`) || 0) : 0;
        const alreadyInBookkeeping = refById + refByNo;

        const method = String(inv.paymentMethod || inv.saleType || "").trim().toLowerCase();
        const isCreditSale = method === "credit" || Boolean(inv.isCredit);
        const hasInvoiceBkEntry =
            bkIncomeByRef.has(`invoice_${inv._id}`) ||
            Boolean(inv.invoiceNumber && bkIncomeByRef.has(`invoice_${inv.invoiceNumber}`));
        if (!isCreditSale && !hasInvoiceBkEntry) {
            return sum;
        }

        return sum + Math.max(0, invTotal - alreadyInBookkeeping);
    }, 0));

    // Group bookkeeping expenses by category
    const bkCategoryExpenses = {};
    bkExpenseEntries.forEach(e => {
        const cat = e.category || "General";
        bkCategoryExpenses[cat] = roundDec((bkCategoryExpenses[cat] || 0) + (Number(e.amount) || 0));
    });

    const cogs = roundDec((bkCategoryExpenses["Inventory Stock"] || 0) + (bkCategoryExpenses["Cost of Goods Sold"] || 0) + (bkCategoryExpenses["COGS"] || 0));
    const salaries = roundDec(bkCategoryExpenses["Salaries"] || bkCategoryExpenses["salaries"] || 0);
    const rent = roundDec(bkCategoryExpenses["Rent"] || bkCategoryExpenses["rent"] || 0);
    const utilities = roundDec(bkCategoryExpenses["Utilities"] || bkCategoryExpenses["utilities"] || 0);
    const costOfMaterials = roundDec(bkCategoryExpenses["Materials"] || bkCategoryExpenses["materials"] || 0);
    const financeCost = roundDec(bkCategoryExpenses["Finance"] || bkCategoryExpenses["finance"] || 0);
    const depreciation = roundDec(bkCategoryExpenses["Depreciation"] || bkCategoryExpenses["depreciation"] || 0);
    const amortization = roundDec(bkCategoryExpenses["Amortization"] || bkCategoryExpenses["amortization"] || 0);

    // Accounts Receivable and Accounts Payable (always excluding cancelled/void/deleted/draft)
    const getSalesInvOutstanding = (inv) => {
        if (isCancelledRecord(inv) || isDraftStatus(inv)) return 0;
        const method = String(inv.paymentMethod || inv.saleType || "").trim().toLowerCase();
        const isCredit = method === "credit" || Boolean(inv.isCredit);
        if (!isCredit && inv.paymentStatus === "paid" && inv.status === "paid") return 0;

        const tot = Number(inv.grandTotal ?? inv.total) || 0;
        const pd = Number(inv.amountPaid ?? inv.paid) || 0;
        let bal = (inv.balanceDue !== undefined && inv.balanceDue !== null && !isNaN(Number(inv.balanceDue)))
            ? Number(inv.balanceDue)
            : ((inv.balance !== undefined && inv.balance !== null && !isNaN(Number(inv.balance)))
                ? Number(inv.balance)
                : Math.max(0, tot - pd));
        if (isCredit && pd === 0 && bal === 0 && tot > 0) {
            bal = tot;
        }
        if (pd > 0) {
            bal = Math.max(0, tot - pd);
        }
        return Math.max(0, bal);
    };

    const salesInvoiceOutstanding = roundDec(activeSales.reduce((sum, inv) => sum + getSalesInvOutstanding(inv), 0));
    const periodSales = activeSales.filter(inv => isInMetricsPeriod(inv.invoiceDate || inv.createdAt));
    const periodSalesInvoiceOutstanding = roundDec(periodSales.reduce((sum, inv) => sum + getSalesInvOutstanding(inv), 0));
    const periodSalesTotal = roundDec(periodSales.reduce((sum, inv) => sum + Math.max(0, (Number(inv.grandTotal ?? inv.total) || 0) - (Number(inv.refundAmount) || 0)), 0));
    const periodSalesTax = roundDec(periodSales.reduce((sum, inv) => sum + (Number(inv.taxAmount ?? inv.totalTax) || 0), 0));

    const activePurchases = purchaseInvoices.filter(inv => !isCancelledRecord(inv) && !isDraftStatus(inv));
    const getPurchaseInvOutstanding = (inv) => {
        if (isCancelledRecord(inv) || isDraftStatus(inv) || inv.status === "paid") return 0;
        const tot = Number(inv.total ?? inv.grandTotal) || 0;
        const pd = Number(inv.paid ?? inv.amountPaid) || 0;
        const bal = (inv.balance !== undefined && inv.balance !== null && !isNaN(Number(inv.balance)))
            ? Number(inv.balance)
            : Math.max(0, tot - pd);
        return Math.max(0, bal);
    };

    const purchaseInvoiceOutstanding = roundDec(activePurchases.reduce((sum, inv) => sum + getPurchaseInvOutstanding(inv), 0));
    const periodPurchases = activePurchases.filter(inv => isInMetricsPeriod(inv.createdAt || inv.billDate));
    const periodPurchaseInvoiceOutstanding = roundDec(periodPurchases.reduce((sum, inv) => sum + getPurchaseInvOutstanding(inv), 0));
    const periodPurchaseTotal = roundDec(periodPurchases.reduce((sum, inv) => sum + (Number(inv.total ?? inv.grandTotal) || 0), 0));
    const periodPurchaseTax = roundDec(periodPurchases.reduce((sum, inv) => sum + (Number(inv.totalTax ?? inv.taxAmount) || 0), 0));

    // Use BookkeepingEntry when present + accrued credit sales; fall back to Sales/Purchase invoices when ledger entries are absent
    const totalRevenue = bkIncomeEntries.length > 0 ? roundDec(bkTotalRevenue + unbookedCreditSales) : periodSalesTotal;
    const totalExpenses = bkExpenseEntries.length > 0 ? bkTotalExpenses : periodPurchaseTotal;

    const grossProfit = roundDec(totalRevenue - cogs);
    const netProfit = roundDec(totalRevenue - totalExpenses);
    const profitMargin = totalRevenue > 0 ? roundDec((netProfit / totalRevenue) * 100) : 0;
    const grossProfitMargin = totalRevenue > 0 ? roundDec((grossProfit / totalRevenue) * 100) : 0;

    const totalCashInflow = roundDec(Math.max(0, totalRevenue - periodSalesInvoiceOutstanding));
    const totalCashOutflow = roundDec(Math.max(0, totalExpenses - periodPurchaseInvoiceOutstanding));
    const netCashFlow = roundDec(totalCashInflow - totalCashOutflow);

    const bkSalesRevenue = roundDec(bkIncomeEntries.filter(e => e.category === "Sales").reduce((sum, e) => sum + (Number(e.amount) || 0), 0));
    const salesRevenue = bkIncomeEntries.length > 0 ? roundDec(bkSalesRevenue + unbookedCreditSales) : periodSalesTotal;
    const inventorySalesRevenue = roundDec(bkIncomeEntries.filter(e => e.category === "Inventory Sales").reduce((sum, e) => sum + (Number(e.amount) || 0), 0));

    return {
        period: { start: startDate, end: endDate },
        revenue: {
            sales: salesRevenue,
            bookkeepingIncome: bkTotalRevenue,
            inventorySales: inventorySalesRevenue,
            invoicedSales: periodSalesTotal,
            total: totalRevenue
        },
        expense: {
            cogs,
            salaries,
            rent,
            utilities,
            costOfMaterials,
            financeCost,
            depreciation,
            amortization,
            otherExpenses: roundDec(Math.max(0, totalExpenses - (cogs + salaries + rent + utilities + financeCost + depreciation + amortization))),
            total: totalExpenses
        },
        grossProfit,
        grossProfitMargin,
        netProfit,
        profitMargin,
        cashFlow: {
            inflow: totalCashInflow,
            outflow: totalCashOutflow,
            net: netCashFlow,
            receivables: salesInvoiceOutstanding,
            payables: purchaseInvoiceOutstanding,
            gstPayable: roundDec(Math.max(0, periodSalesTax - periodPurchaseTax))
        }
    };
});
}

/**
 * Calculates live Balance Sheet using BookkeepingEntry as the central transaction ledger.
 */
export async function getLiveBalanceSheet(userId, period = "this-month") {
    const cacheKey = `${userId}:bs:${period}`;
    return getCachedOrFetch(cacheKey, async () => {
    const { endDate } = resolvePeriod(period);
    const userFilter = buildUserFilter(userId);

    const Invoice = getInvoiceModel();
    const PurchaseInvoice = getPurchaseInvoiceModel();
    const InventoryItem = getInventoryItemModel();

    // Parallelize independent database queries with selective field projections and .lean()
    const [cumulativeEntries, salesInvoices, purchaseInvoices, inventoryItems] = await Promise.all([
        BookkeepingEntry.find({
            ...userFilter,
            isDeleted: { $ne: true },
            date: { $lte: endDate }
        }).select("type amount category date").lean(),
        Invoice ? Invoice.find({
            ...userFilter,
            isDeleted: { $ne: true },
            sourceInvoiceType: { $ne: "purchase" },
            invoiceDate: { $lte: endDate }
        }).select("paymentStatus status isDeleted balanceDue balance grandTotal total amountPaid paid paymentMethod saleType").lean() : Promise.resolve([]),
        PurchaseInvoice ? PurchaseInvoice.find({
            ...userFilter,
            isDeleted: { $ne: true },
            createdAt: { $lte: endDate }
        }).select("status paymentStatus isDeleted balance total grandTotal paid amountPaid").lean() : Promise.resolve([]),
        InventoryItem ? InventoryItem.find({
            ...userFilter,
            isDeleted: { $ne: true }
        }).select("quantity price costPrice").lean() : Promise.resolve([])
    ]);

    const cumulativeIncome = roundDec(cumulativeEntries
        .filter(e => e.type === "income" || e.type === "Income")
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0));

    const cumulativeExpense = roundDec(cumulativeEntries
        .filter(e => e.type === "expense" || e.type === "Expense")
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0));

    // Accounts Receivable & Accounts Payable (excluding cancelled/void/deleted)
    const accountsReceivable = roundDec(salesInvoices
        .filter(inv => {
            if (isCancelledRecord(inv)) return false;
            const method = String(inv.paymentMethod || inv.saleType || "").trim().toLowerCase();
            const isCredit = method === "credit";
            if (isCredit) return true;
            return inv.paymentStatus !== "paid" && inv.status !== "paid";
        })
        .reduce((sum, inv) => {
            const method = String(inv.paymentMethod || inv.saleType || "").trim().toLowerCase();
            const isCredit = method === "credit";
            const tot = Number(inv.grandTotal ?? inv.total) || 0;
            const pd = Number(inv.amountPaid ?? inv.paid) || 0;
            let bal = (inv.balanceDue !== undefined && inv.balanceDue !== null && !isNaN(Number(inv.balanceDue)))
                ? Number(inv.balanceDue)
                : ((inv.balance !== undefined && inv.balance !== null && !isNaN(Number(inv.balance)))
                    ? Number(inv.balance)
                    : Math.max(0, tot - pd));
            if (isCredit && pd === 0 && bal === 0 && tot > 0) {
                bal = tot;
            }
            if (pd > 0) {
                bal = Math.max(0, tot - pd);
            }
            return sum + Math.max(0, bal);
        }, 0));

    const accountsPayable = roundDec(purchaseInvoices.reduce((sum, inv) => {
        if (isCancelledRecord(inv) || inv.status === "paid" || inv.status === "draft") return sum;
        const tot = Number(inv.total ?? inv.grandTotal) || 0;
        const pd = Number(inv.paid ?? inv.amountPaid) || 0;
        const bal = (inv.balance !== undefined && inv.balance !== null && !isNaN(Number(inv.balance)))
            ? Number(inv.balance)
            : Math.max(0, tot - pd);
        return sum + Math.max(0, bal);
    }, 0));

    const currentInventoryValuation = roundDec(inventoryItems.reduce((sum, item) => sum + ((item.quantity || 0) * (item.costPrice || item.price || 0)), 0));

    // Cash and Bank Balance: Actual Cash Collected - Actual Cash Disbursed
    const actualCashCollected = Math.max(0, cumulativeIncome - accountsReceivable);
    const actualCashDisbursed = Math.max(0, cumulativeExpense - accountsPayable);
    const cashAndBank = roundDec(actualCashCollected - actualCashDisbursed);

    const fixedAssets = 0;
    const currentAssets = roundDec(cashAndBank + accountsReceivable + currentInventoryValuation);
    const totalAssets = roundDec(currentAssets + fixedAssets);

    const currentLiabilities = accountsPayable;
    const nonCurrentLiabilities = 0;
    const totalLiabilities = roundDec(currentLiabilities + nonCurrentLiabilities);

    // Retained Earnings = Cumulative Net Income
    const retainedEarnings = roundDec(cumulativeIncome - cumulativeExpense);
    const totalEquity = roundDec(totalAssets - totalLiabilities);
    const balanced = Math.abs(totalAssets - (totalLiabilities + totalEquity)) < 1.0;

    return {
        companyName: "Your Company",
        financialYear: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
        period,
        assets: {
            cashAndBank,
            accountsReceivable,
            inventory: currentInventoryValuation,
            currentAssets,
            fixedAssets,
            totalAssets
        },
        liabilities: {
            accountsPayable,
            currentLiabilities,
            nonCurrentLiabilities,
            totalLiabilities
        },
        equity: {
            ownerEquity: 0,
            retainedEarnings,
            totalEquity
        },
        totalLiabilitiesEquity: totalLiabilities + totalEquity,
        balanced,
        breakdown: {
            assets: {
                currentAssets: [
                    { label: "Cash & Bank Balances", value: cashAndBank },
                    { label: "Accounts Receivable (Trade)", value: accountsReceivable },
                    { label: "Inventory Stock Valuation", value: currentInventoryValuation }
                ],
                nonCurrentAssets: [
                    { label: "Fixed Assets & Equipment", value: fixedAssets }
                ]
            },
            liabilities: {
                currentLiabilities: [
                    { label: "Accounts Payable (Trade)", value: accountsPayable }
                ],
                nonCurrentLiabilities: [
                    { label: "Long Term Debt / Loans", value: nonCurrentLiabilities }
                ]
            },
            equity: [
                { label: "Owner Capital", value: 0 },
                { label: "Retained Earnings / Accumulated Profit", value: retainedEarnings }
            ]
        }
    };
});
}

export async function getGstAnalytics(userId, period = "this-month") {
    const cacheKey = `${userId}:gst:${period}`;
    return getCachedOrFetch(cacheKey, async () => {
    const { startDate, endDate } = resolvePeriod(period);
    const userFilter = buildUserFilter(userId);

    // 1. Fetch Sales Invoices (exclude drafts and cancelled)
    const Invoice = getInvoiceModel();
    let salesInvoices = [];
    if (Invoice) {
        const rawSales = await Invoice.find({
            ...userFilter,
            isDeleted: { $ne: true },
            sourceInvoiceType: { $ne: "purchase" },
            status: { $nin: ["draft", "cancelled"] },
            paymentStatus: { $ne: "cancelled" },
            invoiceDate: { $gte: startDate, $lte: endDate }
        }).select("subtotal items cgst sgst igst taxAmount totalTax status paymentStatus isDeleted").lean();
        salesInvoices = rawSales.filter(inv => !isCancelledRecord(inv));
    }

    // 2. Fetch POS / Inventory Sales
    const inventorySales = await Sale.find({
        ...userFilter,
        isDeleted: { $ne: true },
        saleDate: { $gte: startDate, $lte: endDate }
    }).select("subtotal cgstAmount sgstAmount igstAmount cgst sgst igst gstAmount taxAmount").lean();

    // 3. Fetch Purchase Invoices (exclude drafts and cancelled)
    const PurchaseInvoice = getPurchaseInvoiceModel();
    let purchaseInvoices = [];
    if (PurchaseInvoice) {
        const rawPurchases = await PurchaseInvoice.find({
            ...userFilter,
            isDeleted: { $ne: true },
            status: { $nin: ["draft", "cancelled"] },
            createdAt: { $gte: startDate, $lte: endDate }
        }).select("subtotal totalCgst totalSgst totalIgst cgst sgst igst totalTax taxAmount items status paymentStatus isDeleted").lean();
        purchaseInvoices = rawPurchases.filter(inv => !isCancelledRecord(inv));
    }

    // Calculate Sales-side Taxable & GST Amounts
    let salesTaxable = 0;
    let outputCgst = 0;
    let outputSgst = 0;
    let outputIgst = 0;
    let outputGst = 0;

    salesInvoices.forEach(inv => {
        salesTaxable += (Number(inv.subtotal) || 0);
        const hasItems = Array.isArray(inv.items);
        const cgst = Number(inv.cgst) || (hasItems ? inv.items.reduce((s, i) => s + (Number(i.cgstAmount) || 0), 0) : 0);
        const sgst = Number(inv.sgst) || (hasItems ? inv.items.reduce((s, i) => s + (Number(i.sgstAmount) || 0), 0) : 0);
        const igst = Number(inv.igst) || (hasItems ? inv.items.reduce((s, i) => s + (Number(i.igstAmount) || 0), 0) : 0);
        const tax = Number(inv.taxAmount || inv.totalTax) || (cgst + sgst + igst);

        outputCgst += cgst;
        outputSgst += sgst;
        outputIgst += igst;
        outputGst += tax;
    });

    inventorySales.forEach(sale => {
        salesTaxable += (Number(sale.subtotal) || 0);
        const cgst = Number(sale.cgstAmount || sale.cgst) || 0;
        const sgst = Number(sale.sgstAmount || sale.sgst) || 0;
        const igst = Number(sale.igstAmount || sale.igst) || 0;
        const tax = Number(sale.gstAmount || sale.taxAmount) || (cgst + sgst + igst);

        outputCgst += cgst;
        outputSgst += sgst;
        outputIgst += igst;
        outputGst += tax;
    });

    // Calculate Purchase-side Taxable & GST Amounts
    let purchaseTaxable = 0;
    let inputCgst = 0;
    let inputSgst = 0;
    let inputIgst = 0;
    let inputGst = 0;

    purchaseInvoices.forEach(inv => {
        purchaseTaxable += (Number(inv.subtotal) || 0);
        const hasItems = Array.isArray(inv.items);
        const cgst = Number(inv.totalCgst || inv.cgst) || (hasItems ? inv.items.reduce((s, i) => s + (Number(i.cgstAmount) || 0), 0) : 0);
        const sgst = Number(inv.totalSgst || inv.sgst) || (hasItems ? inv.items.reduce((s, i) => s + (Number(i.sgstAmount) || 0), 0) : 0);
        const igst = Number(inv.totalIgst || inv.igst) || (hasItems ? inv.items.reduce((s, i) => s + (Number(i.igstAmount) || 0), 0) : 0);
        const tax = Number(inv.totalTax || inv.taxAmount) || (cgst + sgst + igst);

        inputCgst += cgst;
        inputSgst += sgst;
        inputIgst += igst;
        inputGst += tax;
    });

    outputGst = roundDec(outputGst);
    inputGst = roundDec(inputGst);
    outputCgst = roundDec(outputCgst);
    outputSgst = roundDec(outputSgst);
    outputIgst = roundDec(outputIgst);
    inputCgst = roundDec(inputCgst);
    inputSgst = roundDec(inputSgst);
    inputIgst = roundDec(inputIgst);
    salesTaxable = roundDec(salesTaxable);
    purchaseTaxable = roundDec(purchaseTaxable);

    // Net GST Calculation
    let gstPayable = 0;
    let gstReceivable = 0;

    if (outputGst >= inputGst) {
        gstPayable = roundDec(outputGst - inputGst);
        gstReceivable = 0;
    } else {
        gstPayable = 0;
        gstReceivable = roundDec(inputGst - outputGst);
    }

    return {
        period,
        gstSummary: {
            outputGst,
            inputGst,
            gstPayable,
            gstReceivable
        },
        taxBreakdown: {
            cgst: {
                output: outputCgst,
                input: inputCgst,
                net: roundDec(Math.max(0, outputCgst - inputCgst))
            },
            sgst: {
                output: outputSgst,
                input: inputSgst,
                net: roundDec(Math.max(0, outputSgst - inputSgst))
            },
            igst: {
                output: outputIgst,
                input: inputIgst,
                net: roundDec(Math.max(0, outputIgst - inputIgst))
            }
        },
        transactionSummary: {
            taxableSales: salesTaxable,
            taxablePurchases: purchaseTaxable,
            salesGst: outputGst,
            purchaseGst: inputGst
        }
    };
});
}

import mongoose from "mongoose";
import BookkeepingEntry from "../models/BookkeepingEntry.js";
import Sale from "../models/Sale.js";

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
    }

    return { startDate, endDate };
}

/**
 * Calculates central financial metrics using BookkeepingEntry as the primary ledger,
 * with safe fallback to non-cancelled Sales/Purchase invoices when ledger entries are absent.
 */
export async function getFinanceMetrics(userId, start, end) {
    const startDate = new Date(start);
    const endDate = new Date(end);
    const userFilter = buildUserFilter(userId);

    // 1. Fetch Bookkeeping Entries for the period
    const bookkeepingEntries = await BookkeepingEntry.find({
        ...userFilter,
        isDeleted: { $ne: true },
        date: { $gte: startDate, $lte: endDate }
    });

    const bkIncomeEntries = bookkeepingEntries.filter(e => e.type === "income" || e.type === "Income");
    const bkExpenseEntries = bookkeepingEntries.filter(e => e.type === "expense" || e.type === "Expense");

    const bkTotalRevenue = roundDec(bkIncomeEntries.reduce((sum, e) => sum + (Number(e.amount) || 0), 0));
    const bkTotalExpenses = roundDec(bkExpenseEntries.reduce((sum, e) => sum + (Number(e.amount) || 0), 0));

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

    // Accounts Receivable and Accounts Payable (always excluding cancelled/void/deleted)
    const Invoice = getInvoiceModel();
    let salesInvoiceOutstanding = 0;
    let periodSalesTotal = 0;
    let periodSalesTax = 0;
    let salesInvoices = [];
    if (Invoice) {
        const rawSales = await Invoice.find({
            ...userFilter,
            isDeleted: { $ne: true },
            sourceInvoiceType: { $ne: "purchase" },
            invoiceDate: { $lte: endDate }
        });
        salesInvoices = rawSales.filter(inv => !isCancelledRecord(inv));
        salesInvoiceOutstanding = roundDec(salesInvoices
            .filter(inv => inv.paymentStatus !== "paid" && inv.status !== "paid")
            .reduce((sum, inv) => {
                const total = Number(inv.grandTotal ?? inv.total) || 0;
                const paid = Number(inv.amountPaid ?? inv.paid) || 0;
                const bal = inv.balanceDue !== undefined && inv.balanceDue !== null
                    ? Number(inv.balanceDue)
                    : Math.max(0, total - paid);
                return sum + Math.max(0, bal);
            }, 0));

        const periodSales = salesInvoices.filter(inv => {
            const d = new Date(inv.invoiceDate || inv.createdAt);
            return d >= startDate && d <= endDate;
        });
        periodSalesTotal = roundDec(periodSales.reduce((sum, inv) => sum + Math.max(0, (Number(inv.grandTotal ?? inv.total) || 0) - (Number(inv.refundAmount) || 0)), 0));
        periodSalesTax = roundDec(periodSales.reduce((sum, inv) => sum + (Number(inv.taxAmount ?? inv.totalTax) || 0), 0));
    }

    const PurchaseInvoice = getPurchaseInvoiceModel();
    let purchaseInvoiceOutstanding = 0;
    let periodPurchaseTotal = 0;
    let periodPurchaseTax = 0;
    let purchaseInvoices = [];
    if (PurchaseInvoice) {
        const rawPurchases = await PurchaseInvoice.find({
            ...userFilter,
            isDeleted: { $ne: true },
            createdAt: { $lte: endDate }
        });
        purchaseInvoices = rawPurchases.filter(inv => !isCancelledRecord(inv));
        purchaseInvoiceOutstanding = roundDec(purchaseInvoices.reduce((sum, inv) => {
            if (inv.status === "paid") return sum;
            const total = Number(inv.total ?? inv.grandTotal) || 0;
            const paid = Number(inv.paid ?? inv.amountPaid) || 0;
            const bal = inv.balance !== undefined && inv.balance !== null
                ? Number(inv.balance)
                : Math.max(0, total - paid);
            return sum + Math.max(0, bal);
        }, 0));

        const periodPurchases = purchaseInvoices.filter(inv => {
            const d = new Date(inv.billDate || inv.createdAt);
            return d >= startDate && d <= endDate;
        });
        periodPurchaseTotal = roundDec(periodPurchases.reduce((sum, inv) => sum + (Number(inv.total ?? inv.grandTotal) || 0), 0));
        periodPurchaseTax = roundDec(periodPurchases.reduce((sum, inv) => sum + (Number(inv.totalTax ?? inv.taxAmount) || 0), 0));
    }

    // Use BookkeepingEntry when present; fall back to Sales/Purchase invoices only when ledger entries are absent
    const totalRevenue = bkIncomeEntries.length > 0 ? bkTotalRevenue : periodSalesTotal;
    const totalExpenses = bkExpenseEntries.length > 0 ? bkTotalExpenses : periodPurchaseTotal;

    const grossProfit = roundDec(totalRevenue - cogs);
    const netProfit = roundDec(totalRevenue - totalExpenses);
    const profitMargin = totalRevenue > 0 ? roundDec((netProfit / totalRevenue) * 100) : 0;
    const grossProfitMargin = totalRevenue > 0 ? roundDec((grossProfit / totalRevenue) * 100) : 0;

    const totalCashInflow = roundDec(Math.max(0, totalRevenue - salesInvoiceOutstanding));
    const totalCashOutflow = roundDec(Math.max(0, totalExpenses - purchaseInvoiceOutstanding));
    const netCashFlow = roundDec(totalCashInflow - totalCashOutflow);

    const salesRevenue = roundDec(bkIncomeEntries.filter(e => e.category === "Sales").reduce((sum, e) => sum + (Number(e.amount) || 0), 0));
    const inventorySalesRevenue = roundDec(bkIncomeEntries.filter(e => e.category === "Inventory Sales").reduce((sum, e) => sum + (Number(e.amount) || 0), 0));

    return {
        period: { start: startDate, end: endDate },
        revenue: {
            sales: bkIncomeEntries.length > 0 ? salesRevenue : periodSalesTotal,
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
}

/**
 * Calculates live Balance Sheet using BookkeepingEntry as the central transaction ledger.
 */
export async function getLiveBalanceSheet(userId, period = "this-month") {
    const { endDate } = resolvePeriod(period);
    const userFilter = buildUserFilter(userId);

    // Cumulative Bookkeeping Entries up to period end
    const cumulativeEntries = await BookkeepingEntry.find({
        ...userFilter,
        isDeleted: { $ne: true },
        date: { $lte: endDate }
    });

    const cumulativeIncome = roundDec(cumulativeEntries
        .filter(e => e.type === "income" || e.type === "Income")
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0));

    const cumulativeExpense = roundDec(cumulativeEntries
        .filter(e => e.type === "expense" || e.type === "Expense")
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0));

    // Accounts Receivable & Accounts Payable (excluding cancelled/void/deleted)
    const Invoice = getInvoiceModel();
    let accountsReceivable = 0;
    if (Invoice) {
        const rawSales = await Invoice.find({
            ...userFilter,
            isDeleted: { $ne: true },
            sourceInvoiceType: { $ne: "purchase" },
            invoiceDate: { $lte: endDate }
        });
        accountsReceivable = roundDec(rawSales
            .filter(inv => !isCancelledRecord(inv) && inv.paymentStatus !== "paid" && inv.status !== "paid")
            .reduce((sum, inv) => {
                const total = Number(inv.grandTotal ?? inv.total) || 0;
                const paid = Number(inv.amountPaid ?? inv.paid) || 0;
                const bal = inv.balanceDue !== undefined && inv.balanceDue !== null
                    ? Number(inv.balanceDue)
                    : Math.max(0, total - paid);
                return sum + Math.max(0, bal);
            }, 0));
    }

    const PurchaseInvoice = getPurchaseInvoiceModel();
    let accountsPayable = 0;
    if (PurchaseInvoice) {
        const rawPurchases = await PurchaseInvoice.find({
            ...userFilter,
            isDeleted: { $ne: true },
            createdAt: { $lte: endDate }
        });
        accountsPayable = roundDec(rawPurchases
            .filter(inv => !isCancelledRecord(inv) && inv.status !== "paid")
            .reduce((sum, inv) => {
                const total = Number(inv.total ?? inv.grandTotal) || 0;
                const paid = Number(inv.paid ?? inv.amountPaid) || 0;
                const bal = inv.balance !== undefined && inv.balance !== null
                    ? Number(inv.balance)
                    : Math.max(0, total - paid);
                return sum + Math.max(0, bal);
            }, 0));
    }

    // Current Inventory Stock Valuation
    const InventoryItem = getInventoryItemModel();
    let currentInventoryValuation = 0;
    if (InventoryItem) {
        const inventoryItems = await InventoryItem.find({
            ...userFilter,
            isDeleted: { $ne: true }
        });
        currentInventoryValuation = roundDec(inventoryItems.reduce((sum, item) => sum + ((item.quantity || 0) * (item.costPrice || item.price || 0)), 0));
    }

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
}

export async function getGstAnalytics(userId, period = "this-month") {
    const { startDate, endDate } = resolvePeriod(period);
    const userFilter = buildUserFilter(userId);

    // 1. Fetch Sales Invoices (excluding cancelled/void/deleted)
    const Invoice = getInvoiceModel();
    let salesInvoices = [];
    if (Invoice) {
        const rawSales = await Invoice.find({
            ...userFilter,
            isDeleted: { $ne: true },
            sourceInvoiceType: { $ne: "purchase" },
            invoiceDate: { $gte: startDate, $lte: endDate }
        });
        salesInvoices = rawSales.filter(inv => !isCancelledRecord(inv));
    }

    // 2. Fetch POS / Inventory Sales
    const inventorySales = await Sale.find({
        ...userFilter,
        isDeleted: { $ne: true },
        saleDate: { $gte: startDate, $lte: endDate }
    });

    // 3. Fetch Purchase Invoices (excluding cancelled/void/deleted)
    const PurchaseInvoice = getPurchaseInvoiceModel();
    let purchaseInvoices = [];
    if (PurchaseInvoice) {
        const rawPurchases = await PurchaseInvoice.find({
            ...userFilter,
            isDeleted: { $ne: true },
            createdAt: { $gte: startDate, $lte: endDate }
        });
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
}

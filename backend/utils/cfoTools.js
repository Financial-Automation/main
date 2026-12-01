import {
  resolveDateRange,
  getCompanyProfile,
  getDashboardSummary,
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
  getProfitAndLoss,
  getBalanceSheetData,
  getCashFlowData,
  getCashFlowForecastData,
  getFinancialRatiosData,
  getInvoiceDetails,
  getInventoryValuationData,
  getGstManagementData,
  getPayrollData,
  getBankReconciliationData,
  getFraudDetectionData,
  getChartOfAccountsData,
  getCustomerDetails,
  getVendorDetails,
  getTransactionHistory,
  compareFinancialPeriods,
  getExpenseBreakdown,
} from "./financialTools.js";
import { searchApplicationKnowledge, formatKnowledgeAnswer } from "./applicationKnowledge.js";
import { retrieveKnowledge } from "./qaRetrievalEngine.js";

const PERIOD_ENUM = [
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
];

const periodProp = {
  type: "string",
  enum: PERIOD_ENUM,
  description: "Reporting period to query. Defaults to this-month.",
};

const dateProps = {
  period: periodProp,
  startDate: { type: "string", description: "Optional ISO start date (YYYY-MM-DD) for custom date range." },
  endDate: { type: "string", description: "Optional ISO end date (YYYY-MM-DD) for custom date range." },
};

// Controlled Function Declarations for Gemini Interactions API
export const CFO_TOOL_DECLARATIONS = [
  {
    type: "function",
    name: "get_financial_summary",
    description: "Get the authenticated company's overall financial summary: revenue, expenses, gross profit, net profit, margins, accounts receivable, accounts payable, GST payable, and open invoice counts.",
    parameters: { type: "object", properties: { ...dateProps } },
  },
  {
    type: "function",
    name: "get_revenue",
    description: "Get total revenue (both accrual invoiced/ledger revenue and cash-basis collected revenue) for a reporting period.",
    parameters: {
      type: "object",
      properties: {
        ...dateProps,
        basis: { type: "string", enum: ["accrual", "cash"], description: "Accounting basis." },
      },
    },
  },
  {
    type: "function",
    name: "get_expenses",
    description: "Get total expenses (accrual and cash basis) with COGS, payroll, rent, utilities, and category breakdown.",
    parameters: {
      type: "object",
      properties: {
        ...dateProps,
        basis: { type: "string", enum: ["accrual", "cash"] },
      },
    },
  },
  {
    type: "function",
    name: "get_profit_and_loss",
    description: "Get the full Profit and Loss (P&L) statement including revenue, COGS, gross profit, gross profit margin, operating expenses, net profit, and net profit margin.",
    parameters: { type: "object", properties: { ...dateProps } },
  },
  {
    type: "function",
    name: "get_balance_sheet",
    description: "Get the live Balance Sheet: cash and bank, accounts receivable, inventory, fixed assets, accounts payable, liabilities, equity, and working capital.",
    parameters: { type: "object", properties: { period: periodProp } },
  },
  {
    type: "function",
    name: "get_cash_flow",
    description: "Get cash flow statement (cash inflows, cash outflows, net cash flow, and current cash & bank balance).",
    parameters: { type: "object", properties: { period: periodProp } },
  },
  {
    type: "function",
    name: "get_accounts_receivable",
    description: "Get Accounts Receivable (money owed by customers), unpaid sales invoices, overdue receivables, and customer-wise breakdown.",
    parameters: { type: "object", properties: { period: periodProp } },
  },
  {
    type: "function",
    name: "get_accounts_payable",
    description: "Get Accounts Payable (money owed to vendors/suppliers), unpaid purchase bills, overdue payables, and supplier-wise breakdown.",
    parameters: { type: "object", properties: { period: periodProp } },
  },
  {
    type: "function",
    name: "get_overdue_invoices",
    description: "List overdue sales and/or purchase invoices with due dates, days overdue, and outstanding balances.",
    parameters: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["all", "sales", "purchase"] },
        period: periodProp,
      },
    },
  },
  {
    type: "function",
    name: "get_customer_details",
    description: "Get customer directory, top customers by revenue, invoiced totals, amounts paid, and outstanding balances.",
    parameters: {
      type: "object",
      properties: {
        customerName: { type: "string", description: "Optional customer name filter." },
        period: periodProp,
        limit: { type: "number", description: "Max customers to return (default 10)." },
      },
    },
  },
  {
    type: "function",
    name: "get_vendor_details",
    description: "Get vendor/supplier directory, total billed, amounts paid, and outstanding payables.",
    parameters: {
      type: "object",
      properties: {
        supplierName: { type: "string", description: "Optional supplier name filter." },
        period: periodProp,
        limit: { type: "number", description: "Max vendors to return (default 10)." },
      },
    },
  },
  {
    type: "function",
    name: "get_transaction_history",
    description: "Get bookkeeping income/expense transaction history filtered by period, type, or category.",
    parameters: {
      type: "object",
      properties: {
        ...dateProps,
        type: { type: "string", enum: ["all", "income", "expense"] },
        category: { type: "string" },
        limit: { type: "number" },
      },
    },
  },
  {
    type: "function",
    name: "compare_financial_periods",
    description: "Compare revenue, expenses, net profit, receivables, payables, and expense drivers between two periods (e.g. this-month vs last-month).",
    parameters: {
      type: "object",
      properties: {
        currentPeriod: periodProp,
        comparePeriod: periodProp,
      },
    },
  },
  {
    type: "function",
    name: "get_expense_breakdown",
    description: "Get detailed expense breakdown by category and identify the highest expense categories.",
    parameters: { type: "object", properties: { ...dateProps } },
  },
  {
    type: "function",
    name: "get_gst_summary",
    description: "Get Tax and GST summary: output GST, input tax credit (ITC), CGST, SGST, IGST, and net GST payable or carry-forward.",
    parameters: { type: "object", properties: { period: periodProp } },
  },
  {
    type: "function",
    name: "get_trial_balance",
    description: "Get the General Ledger Trial Balance verifying total debits and total credits across accounts.",
    parameters: { type: "object", properties: { period: periodProp } },
  },
  {
    type: "function",
    name: "get_customer_payment_history",
    description: "Get customer payment receipts history (partial and full payments) with dates and methods.",
    parameters: {
      type: "object",
      properties: {
        customerName: { type: "string" },
        period: periodProp,
      },
    },
  },
  {
    type: "function",
    name: "get_vendor_payment_history",
    description: "Get vendor/supplier payment history against purchase bills.",
    parameters: {
      type: "object",
      properties: {
        supplierName: { type: "string" },
        period: periodProp,
      },
    },
  },
  {
    type: "function",
    name: "get_invoice_details",
    description: "Look up a specific sales or purchase invoice by invoiceNumber (e.g. INV-001 or BILL-001).",
    parameters: {
      type: "object",
      properties: {
        invoiceNumber: { type: "string" },
      },
      required: ["invoiceNumber"],
    },
  },
  {
    type: "function",
    name: "get_inventory_valuation",
    description: "Get current inventory stock valuation, SKU count, top items, and low-stock reorder alerts.",
    parameters: { type: "object", properties: {} },
  },
  {
    type: "function",
    name: "get_payroll_summary",
    description: "Get employee payroll summary (gross salary, net salary, deductions). Admin only.",
    parameters: { type: "object", properties: {} },
  },
  {
    type: "function",
    name: "get_financial_ratios",
    description: "Get financial health ratios: current ratio, quick ratio, debt-to-equity, gross margin, net margin, ROE, ROA.",
    parameters: { type: "object", properties: { period: periodProp } },
  },
  {
    type: "function",
    name: "get_chart_of_accounts",
    description: "Get the company's Chart of Accounts and current ledger account balances.",
    parameters: { type: "object", properties: {} },
  },
  {
    type: "function",
    name: "get_cash_flow_forecast",
    description: "Get a 6-month projected cash flow estimate based on historical transaction trends.",
    parameters: {
      type: "object",
      properties: {
        months: { type: "number", description: "Number of months to project (1-12, default 6)." },
      },
    },
  },
  {
    type: "function",
    name: "get_application_knowledge",
    description: "Look up verified SaaISS application workflows (how to create invoices, apply payments, print PDFs, manage inventory, bookkeeping, reports).",
    parameters: {
      type: "object",
      properties: {
        question: { type: "string" },
      },
      required: ["question"],
    },
  },
];

const validatePeriodAndDates = (args = {}) => {
  const period = args.period && PERIOD_ENUM.includes(args.period) ? args.period : "this-month";
  const startDate = args.startDate || null;
  const endDate = args.endDate || null;
  // Validates custom date bounds; throws 400 on invalid dates
  resolveDateRange(period, new Date(), startDate, endDate);
  return { period, startDate, endDate };
};

export const createCfoToolExecutor = ({ userId, userRole = "admin", defaultPeriod = "this-month", requestId = "unknown" }) => {
  if (!userId) {
    throw new Error("Authenticated userId is required for CFO tool execution.");
  }

  return async (toolName, rawArgs = {}) => {
    const startedAt = Date.now();
    const args = rawArgs && typeof rawArgs === "object" ? rawArgs : {};

    try {
      let data = null;

      switch (toolName) {
        case "get_financial_summary": {
          const { period, startDate, endDate } = validatePeriodAndDates({ period: defaultPeriod, ...args });
          const [summary, profile, cashBalances] = await Promise.all([
            getDashboardSummary({ userId, period, startDate, endDate }),
            getCompanyProfile({ userId }),
            getCashAndBankBalances({ userId, period }),
          ]);
          data = { ...summary, companyName: profile.companyName, gstin: profile.gstin, currentCashBalance: cashBalances.currentCashBalance };
          break;
        }
        case "get_revenue": {
          const { period, startDate, endDate } = validatePeriodAndDates({ period: defaultPeriod, ...args });
          data = await getTotalRevenue({ userId, period, startDate, endDate, basis: args.basis || "accrual" });
          break;
        }
        case "get_expenses": {
          const { period, startDate, endDate } = validatePeriodAndDates({ period: defaultPeriod, ...args });
          data = await getTotalExpenses({ userId, period, startDate, endDate, basis: args.basis || "accrual" });
          break;
        }
        case "get_profit_and_loss": {
          const { period, startDate, endDate } = validatePeriodAndDates({ period: defaultPeriod, ...args });
          data = await getProfitAndLoss({ userId, period, startDate, endDate });
          break;
        }
        case "get_gross_profit": {
          const { period, startDate, endDate } = validatePeriodAndDates({ period: defaultPeriod, ...args });
          data = await getGrossProfit({ userId, period, startDate, endDate });
          break;
        }
        case "get_net_profit": {
          const { period, startDate, endDate } = validatePeriodAndDates({ period: defaultPeriod, ...args });
          data = await getNetProfit({ userId, period, startDate, endDate });
          break;
        }
        case "get_profit_margin": {
          const { period, startDate, endDate } = validatePeriodAndDates({ period: defaultPeriod, ...args });
          data = await getProfitMargin({ userId, period, startDate, endDate });
          break;
        }
        case "get_balance_sheet": {
          const { period } = validatePeriodAndDates({ period: defaultPeriod, ...args });
          data = await getBalanceSheetData({ userId, period });
          break;
        }
        case "get_cash_flow": {
          const { period } = validatePeriodAndDates({ period: defaultPeriod, ...args });
          const [cf, cash] = await Promise.all([
            getCashFlowData({ userId, period }),
            getCashAndBankBalances({ userId, period }),
          ]);
          data = { ...cf, currentCashBalance: cash.currentCashBalance };
          break;
        }
        case "get_cash_and_bank_balances": {
          const { period } = validatePeriodAndDates({ period: defaultPeriod, ...args });
          data = await getCashAndBankBalances({ userId, period });
          break;
        }
        case "get_accounts_receivable": {
          const { period } = validatePeriodAndDates({ period: defaultPeriod, ...args });
          data = await getTotalReceivables({ userId, period });
          break;
        }
        case "get_accounts_payable": {
          const { period } = validatePeriodAndDates({ period: defaultPeriod, ...args });
          data = await getTotalPayables({ userId, period });
          break;
        }
        case "get_outstanding_invoices": {
          const { period, startDate, endDate } = validatePeriodAndDates({ period: args.period || "all-time", ...args });
          data = await getOutstandingInvoices({ userId, type: args.type || "all", period, startDate, endDate });
          break;
        }
        case "get_overdue_invoices": {
          const { period, startDate, endDate } = validatePeriodAndDates({ period: args.period || "all-time", ...args });
          data = await getOverdueInvoices({ userId, type: args.type || "all", period, startDate, endDate });
          break;
        }
        case "get_customer_details": {
          const { period } = validatePeriodAndDates({ period: args.period || "this-year", ...args });
          data = await getCustomerDetails({ userId, customerName: args.customerName || null, period, limit: args.limit || 10 });
          break;
        }
        case "get_vendor_details": {
          const { period } = validatePeriodAndDates({ period: args.period || "this-year", ...args });
          data = await getVendorDetails({ userId, supplierName: args.supplierName || null, period, limit: args.limit || 10 });
          break;
        }
        case "get_transaction_history": {
          const { period, startDate, endDate } = validatePeriodAndDates({ period: defaultPeriod, ...args });
          data = await getTransactionHistory({
            userId,
            period,
            startDate,
            endDate,
            type: args.type || "all",
            category: args.category || null,
            limit: args.limit || 30,
          });
          break;
        }
        case "compare_financial_periods": {
          const curr = args.currentPeriod && PERIOD_ENUM.includes(args.currentPeriod) ? args.currentPeriod : defaultPeriod;
          const comp = args.comparePeriod && PERIOD_ENUM.includes(args.comparePeriod) ? args.comparePeriod : "last-month";
          data = await compareFinancialPeriods({ userId, currentPeriod: curr, comparePeriod: comp });
          break;
        }
        case "get_expense_breakdown": {
          const { period, startDate, endDate } = validatePeriodAndDates({ period: defaultPeriod, ...args });
          data = await getExpenseBreakdown({ userId, period, startDate, endDate });
          break;
        }
        case "get_gst_summary": {
          const { period } = validatePeriodAndDates({ period: defaultPeriod, ...args });
          data = await getGstManagementData({ userId, period });
          break;
        }
        case "get_trial_balance": {
          const { period } = validatePeriodAndDates({ period: args.period || "all-time", ...args });
          data = await getTrialBalance({ userId, period });
          break;
        }
        case "get_customer_payment_history": {
          const { period, startDate, endDate } = validatePeriodAndDates({ period: args.period || "all-time", ...args });
          data = await getCustomerPaymentHistory({ userId, customerName: args.customerName || null, period, startDate, endDate });
          break;
        }
        case "get_vendor_payment_history": {
          const { period, startDate, endDate } = validatePeriodAndDates({ period: args.period || "all-time", ...args });
          data = await getVendorPaymentHistory({ userId, supplierName: args.supplierName || null, period, startDate, endDate });
          break;
        }
        case "get_invoice_details": {
          if (!args.invoiceNumber) {
            return { success: false, error: true, message: "invoiceNumber is required." };
          }
          data = await getInvoiceDetails({ userId, invoiceNumber: args.invoiceNumber });
          break;
        }
        case "get_inventory_valuation": {
          data = await getInventoryValuationData({ userId });
          break;
        }
        case "get_payroll_summary": {
          if (userRole === "instore") {
            return {
              success: false,
              error: true,
              code: "UNAUTHORIZED_MODULE",
              message: "Access to payroll and employee compensation records is restricted to administrators.",
            };
          }
          data = await getPayrollData({ userId });
          break;
        }
        case "get_financial_ratios": {
          const { period } = validatePeriodAndDates({ period: defaultPeriod, ...args });
          data = await getFinancialRatiosData({ userId, period });
          break;
        }
        case "get_chart_of_accounts": {
          data = await getChartOfAccountsData({ userId });
          break;
        }
        case "get_cash_flow_forecast": {
          const months = Math.min(12, Math.max(1, Number(args.months) || 6));
          data = await getCashFlowForecastData({ userId, months });
          break;
        }
        case "get_bank_reconciliation": {
          data = await getBankReconciliationData({ userId });
          break;
        }
        case "get_fraud_detection": {
          data = await getFraudDetectionData({ userId });
          break;
        }
        case "get_application_knowledge": {
          const q = String(args.question || "");
          const appCheck = searchApplicationKnowledge(q);
          if (appCheck) {
            data = { found: true, topic: appCheck.topic, content: formatKnowledgeAnswer(appCheck) };
          } else {
            const qa = retrieveKnowledge(q);
            data = qa?.bestMatch
              ? { found: true, topic: qa.bestMatch.canonicalQuestion, content: qa.bestMatch.answer }
              : { found: false, message: "No specific SaaISS workflow guide matched this query." };
          }
          break;
        }
        default:
          return {
            success: false,
            error: true,
            code: "UNKNOWN_TOOL",
            message: `Tool '${toolName}' is not permitted.`,
          };
      }

      console.info(
        JSON.stringify({
          event: "cfo_tool_executed",
          requestId,
          userId: String(userId),
          toolName,
          durationMs: Date.now() - startedAt,
          success: true,
        })
      );

      return {
        success: true,
        toolName,
        data,
      };
    } catch (err) {
      console.error(
        JSON.stringify({
          event: "cfo_tool_failed",
          requestId,
          userId: String(userId),
          toolName,
          durationMs: Date.now() - startedAt,
          error: err.message,
        })
      );

      return {
        success: false,
        error: true,
        code: err.status === 400 ? "INVALID_TOOL_ARGUMENTS" : "DATABASE_QUERY_FAILED",
        message: err.message || "Failed to retrieve financial records.",
      };
    }
  };
};

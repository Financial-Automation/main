export const MISSING_DATA_MESSAGE =
  "I couldn't verify this figure from your current accounting records. Please check the relevant transactions or reporting period.";

/**
 * Recursively collects all numeric values (and rounded INR formatted variants) from tool results.
 */
export const collectVerifiedNumbers = (obj, out = new Set()) => {
  if (obj === null || obj === undefined) return out;
  if (typeof obj === "number" && Number.isFinite(obj)) {
    const abs = Math.abs(obj);
    out.add(Math.round(abs * 100) / 100);
    out.add(Math.round(abs));
    out.add(Math.floor(abs));
    out.add(Math.ceil(abs));
    return out;
  }
  if (typeof obj === "string") {
    const matches = obj.match(/-?\d[\d,]*(?:\.\d+)?/g);
    if (matches) {
      for (const m of matches) {
        const n = Number(m.replace(/,/g, ""));
        if (Number.isFinite(n)) {
          const abs = Math.abs(n);
          out.add(Math.round(abs * 100) / 100);
          out.add(Math.round(abs));
        }
      }
    }
    return out;
  }
  if (Array.isArray(obj)) {
    for (const item of obj) collectVerifiedNumbers(item, out);
    return out;
  }
  if (typeof obj === "object") {
    for (const val of Object.values(obj)) {
      collectVerifiedNumbers(val, out);
    }
  }
  return out;
};

/**
 * Extracts explicit currency amounts mentioned in the assistant's reply (e.g., ₹1,50,000.00, INR 25000, Rs. 5000).
 */
export const extractCurrencyAmountsFromText = (text = "") => {
  const results = [];
  const regex = /(?:₹|INR\s*|Rs\.?\s*)([\d,]+(?:\.\d+)?)/gi;
  let match;
  while ((match = regex.exec(String(text || ""))) !== null) {
    const raw = match[0];
    const num = Number(match[1].replace(/,/g, ""));
    if (Number.isFinite(num)) {
      results.push({ raw, value: Math.round(num * 100) / 100 });
    }
  }
  return results;
};

const extractQuestionNumbers = (question = "") => {
  const nums = new Set();
  const matches = String(question || "").match(/\d[\d,]*(?:\.\d+)?/g) || [];
  for (const m of matches) {
    const n = Number(m.replace(/,/g, ""));
    if (Number.isFinite(n)) {
      nums.add(Math.round(n * 100) / 100);
      nums.add(Math.round(n));
    }
  }
  return nums;
};

const isSupportedNumber = (value, verifiedSet, questionNumbers) => {
  if (value === 0) return true;
  if (questionNumbers.has(value) || questionNumbers.has(Math.round(value))) return true;
  if (verifiedSet.has(value) || verifiedSet.has(Math.round(value))) return true;

  for (const v of verifiedSet) {
    if (v === 0) continue;
    const diff = Math.abs(value - v);
    if (diff <= 1 || diff / Math.max(1, v) <= 0.01) {
      return true;
    }
  }
  return false;
};

export const buildSourceBreakdown = ({ toolResults = [], summaryData = null, period = "this-month", companyName = "Your Business" }) => {
  const sources = [];
  for (const t of toolResults) {
    if (!t || t.error || !t.data) continue;
    sources.push({
      tool: t.toolName,
      metric: t.data.metric || t.toolName,
      period: t.data.period || period,
      reportingDate: t.data.reportingDate || null,
      currency: t.data.currency || "INR",
      lastUpdated: t.data.lastUpdated || new Date().toISOString(),
    });
  }
  if (sources.length === 0 && summaryData) {
    sources.push({
      tool: "get_financial_summary",
      metric: "dashboard_summary",
      period: summaryData.period || period,
      reportingDate: summaryData.reportingDate || null,
      currency: summaryData.currency || "INR",
      lastUpdated: summaryData.lastUpdated || new Date().toISOString(),
    });
  }
  return {
    companyName,
    period: summaryData?.period || period,
    reportingDate: summaryData?.reportingDate || null,
    currency: summaryData?.currency || "INR",
    lastUpdated: summaryData?.lastUpdated || new Date().toISOString(),
    sources,
  };
};

/**
 * Validates Gemini CFO responses before surfacing to the user.
 */
export const validateCfoAnswer = ({
  question = "",
  replyText = "",
  requiresLiveFinancialData = false,
  toolResults = [],
  summaryData = null,
  expectedPeriod = "this-month",
  expectedCurrency = "INR",
}) => {
  const text = String(replyText || "").trim();
  if (!text) {
    return {
      valid: false,
      code: "EMPTY_CFO_RESPONSE",
      reason: "Response text is empty.",
      fallbackMessage: MISSING_DATA_MESSAGE,
    };
  }

  const failedTools = toolResults.filter((t) => t?.error || t?.success === false);
  const successfulTools = toolResults.filter((t) => t?.success && t?.data && !t?.error);

  // 1. Ensure DB retrieval succeeded when live financial data is required
  if (requiresLiveFinancialData && successfulTools.length === 0 && !summaryData) {
    return {
      valid: false,
      code: "FINANCIAL_DATA_NOT_RETRIEVED",
      reason: failedTools[0]?.message || "Required live financial records could not be retrieved.",
      fallbackMessage: MISSING_DATA_MESSAGE,
    };
  }

  // 2. If all executed tools failed due to database error, do not let model pretend DB succeeded
  if (toolResults.length > 0 && successfulTools.length === 0 && failedTools.length > 0 && !summaryData) {
    return {
      valid: false,
      code: "TOOL_EXECUTION_FAILED",
      reason: failedTools.map((f) => f.message).join("; "),
      fallbackMessage: MISSING_DATA_MESSAGE,
    };
  }

  // 3. Currency consistency check (when live data is INR and user didn't ask for another currency)
  const userAskedForeignCurrency = /\b(usd|dollar|eur|euro|gbp|pound|\$|€|£)\b/i.test(question);
  if (requiresLiveFinancialData && expectedCurrency === "INR" && !userAskedForeignCurrency) {
    const foreignCurrencyMatch = text.match(/(\$\s*\d[\d,]*(?:\.\d+)?|€\s*\d[\d,]*(?:\.\d+)?)/);
    if (foreignCurrencyMatch) {
      return {
        valid: false,
        code: "CURRENCY_MISMATCH",
        reason: `Answer cited non-INR currency '${foreignCurrencyMatch[0]}' when company currency is ${expectedCurrency}.`,
        fallbackMessage: MISSING_DATA_MESSAGE,
      };
    }
  }

  // 4. Supported numerical claims check for live financial answers
  if (requiresLiveFinancialData) {
    const verifiedSet = new Set();
    for (const t of successfulTools) {
      collectVerifiedNumbers(t.data, verifiedSet);
    }
    if (summaryData) {
      collectVerifiedNumbers(summaryData, verifiedSet);
    }
    // Also permit sums/differences of key dashboard metrics (e.g. AR + Cash, etc.)
    if (summaryData) {
      const { totalRevenue = 0, totalExpenses = 0, totalReceivables = 0, totalPayables = 0, netProfit = 0, grossProfit = 0 } = summaryData;
      collectVerifiedNumbers([
        totalRevenue - totalExpenses,
        totalReceivables - totalPayables,
        totalReceivables + totalPayables,
        netProfit,
        grossProfit,
      ], verifiedSet);
    }

    const questionNumbers = extractQuestionNumbers(question);
    const mentionedAmounts = extractCurrencyAmountsFromText(text);

    // Skip strict number check if answer is explicitly stating estimates/hypotheticals (e.g. hiring affordability scenario)
    const isForecastOrScenario = /\b(afford|forecast|estimate|projection|hypothetical|assuming|scenario|what if)\b/i.test(question);

    if (!isForecastOrScenario && mentionedAmounts.length > 0) {
      const unsupported = mentionedAmounts.filter(
        (m) => !isSupportedNumber(m.value, verifiedSet, questionNumbers)
      );
      if (unsupported.length > 0) {
        return {
          valid: false,
          code: "UNSUPPORTED_NUMERICAL_CLAIM",
          reason: `Answer cited unverified monetary amount(s): ${unsupported.map((u) => u.raw).join(", ")}.`,
          unsupportedAmounts: unsupported,
          fallbackMessage: MISSING_DATA_MESSAGE,
        };
      }
    }
  }

  // 5. Period mismatch check: if user asked about "last month", warn/reject if only "this month" tool was returned without last-month data
  const userAskedLastMonth = /\blast month\b|\bprevious month\b/i.test(question);
  if (requiresLiveFinancialData && userAskedLastMonth && successfulTools.length > 0) {
    const hasLastMonthData = successfulTools.some((t) => {
      const p = String(t.data?.period || t.data?.comparePeriod || "").toLowerCase();
      return p.includes("last") || p.includes("all");
    });
    if (!hasLastMonthData && !String(expectedPeriod).includes("last")) {
      return {
        valid: false,
        code: "PERIOD_MISMATCH",
        reason: "User requested last month data, but retrieved tool outputs did not cover last month.",
        fallbackMessage: MISSING_DATA_MESSAGE,
      };
    }
  }

  const sourceBreakdown = buildSourceBreakdown({
    toolResults: successfulTools,
    summaryData,
    period: expectedPeriod,
  });

  return {
    valid: true,
    code: "VERIFIED",
    sourceBreakdown,
  };
};

import { API_BASE_URL, API_ENDPOINTS, apiRequest } from "./api";

export interface SourceBreakdownEntry {
  tool: string;
  metric: string;
  period: string;
  reportingDate: string | null;
  currency: string;
  lastUpdated: string;
}

export interface SourceBreakdown {
  companyName?: string;
  period?: string;
  reportingDate?: string | null;
  currency?: string;
  lastUpdated?: string;
  sources?: SourceBreakdownEntry[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "ai";
  content: string;
  timestamp: Date;
  isError?: boolean;
  retryable?: boolean;
  retryPrompt?: string;
  errorCode?: string;
  requestId?: string;
  sourceBreakdown?: SourceBreakdown | null;
  model?: string;
}

export interface AiHealthStatus {
  connected: boolean;
  status: "connected" | "disconnected" | "checking";
  authentication?: "valid" | "invalid" | "unknown";
  model: string | null;
  durationMs: number | null;
  httpStatus: number | null;
  code: string | null;
  error: string | null;
  timestamp: string | null;
}

export interface CfoChatResult {
  reply: string;
  model?: string;
  requestId?: string;
  tool?: string | null;
  sourceBreakdown?: SourceBreakdown | null;
}

export class CfoApiError extends Error {
  status: number;
  code: string;
  retryable: boolean;
  requestId?: string;

  constructor({
    message,
    status = 500,
    code = "AI_ERROR",
    retryable = false,
    requestId,
  }: {
    message: string;
    status?: number;
    code?: string;
    retryable?: boolean;
    requestId?: string;
  }) {
    super(message);
    this.name = "CfoApiError";
    this.status = status;
    this.code = code;
    this.retryable = retryable;
    this.requestId = requestId;
  }
}

export const SUGGESTED_PROMPTS = [
  "What is my total revenue this month?",
  "What is my Total Payables?",
  "What is my Total Receivables?",
  "What is my net profit this month?",
  "Which invoices are overdue?",
  "What is my current cash balance?",
  "What is my GST payable?",
  "Which expense category costs me the most?",
  "Compare this month with last month",
];

const sanitizeUserFacingError = (status: number, code?: string, serverMessage?: string): string => {
  const safeServerMsg =
    typeof serverMessage === "string" &&
    serverMessage.trim().length > 0 &&
    serverMessage.length < 300 &&
    !/\b(AIza|AQ\.|sk-)[0-9A-Za-z_-]{10,}\b/.test(serverMessage) &&
    !/\bat\s+\S+\s+\(/.test(serverMessage)
      ? serverMessage.trim()
      : "";

  if (code === "NETWORK_ERROR") {
    return safeServerMsg || "Network error reaching the AI service. Please check backend internet/DNS connectivity.";
  }
  if (code === "GEMINI_TIMEOUT" || status === 408) {
    return safeServerMsg || "The AI CFO request timed out while waiting for a response. Please retry.";
  }
  if (code === "GEMINI_EMPTY_RESPONSE" || code === "EMPTY_RESPONSE") {
    return "Gemini returned an empty response. Please retry your question.";
  }
  if (status === 400 || code === "GEMINI_BAD_REQUEST" || code === "INVALID_REQUEST") {
    return safeServerMsg || "Invalid request parameters. Please rephrase your question or select a valid reporting period.";
  }
  if (status === 401 || code === "GEMINI_AUTH_ERROR" || code === "GEMINI_API_KEY_MISSING") {
    return safeServerMsg || "AI CFO authentication failed (401). Please configure an active Gemini API key on the backend.";
  }
  if (status === 403 || code === "GEMINI_PERMISSION_DENIED") {
    return safeServerMsg || "API permission or module access denied (403).";
  }
  if (status === 404) {
    if (code === "MODEL_NOT_FOUND" || code === "GEMINI_MODEL_NOT_FOUND") {
      return safeServerMsg || "The configured Gemini model is unavailable or unsupported (404).";
    }
    if (safeServerMsg && /API endpoint .* not found/i.test(safeServerMsg)) {
      return "Backend AI route was not found (404). Please restart or redeploy the backend server with the latest AI routes.";
    }
    return safeServerMsg || "Requested AI resource was not found (404).";
  }
  if (status === 422) {
    return safeServerMsg || "I couldn't verify this figure from your current accounting records. Please check the relevant transactions or reporting period.";
  }
  if (status === 429 || code === "GEMINI_RATE_LIMIT" || code === "RATE_LIMIT_EXCEEDED") {
    return safeServerMsg || "AI service quota or rate limit was reached (429). Please wait a few moments and retry.";
  }
  if (status === 503 || code === "GEMINI_UNAVAILABLE") {
    return safeServerMsg || "The AI CFO service is temporarily unavailable (503). Please try again shortly.";
  }
  return safeServerMsg || "An unexpected server error occurred while generating your CFO response. Please retry.";
};

export const checkAiHealth = async (): Promise<AiHealthStatus> => {
  try {
    const res = await apiRequest(API_ENDPOINTS.AI_HEALTH, { method: "GET" });
    const data = await res.json().catch(() => null);
    if (!data) {
      return {
        connected: false,
        status: "disconnected",
        authentication: res.status === 401 || res.status === 403 ? "invalid" : "unknown",
        model: null,
        durationMs: null,
        httpStatus: res.status,
        code: "HEALTH_CHECK_FAILED",
        error: "Unable to parse AI health check response.",
        timestamp: new Date().toISOString(),
      };
    }

    const errCode = data.errorCode || data.code || (res.status === 404 ? "ENDPOINT_NOT_FOUND" : null);
    const isConnected = Boolean(res.ok && (data.connected || data.status === "connected" || data.status === "healthy"));
    return {
      connected: isConnected,
      status: isConnected ? "connected" : "disconnected",
      authentication: data.authentication || (isConnected ? "valid" : res.status === 401 || res.status === 403 ? "invalid" : "unknown"),
      model: data.model || null,
      durationMs: typeof data.durationMs === "number" ? data.durationMs : null,
      httpStatus: data.httpStatus ?? res.status,
      code: errCode,
      error: isConnected ? null : sanitizeUserFacingError(data.httpStatus ?? res.status, errCode || undefined, data.error || data.message),
      timestamp: data.timestamp || new Date().toISOString(),
    };
  } catch {
    return {
      connected: false,
      status: "disconnected",
      authentication: "unknown",
      model: null,
      durationMs: null,
      httpStatus: 503,
      code: "NETWORK_ERROR",
      error: "Backend AI service is unreachable.",
      timestamp: new Date().toISOString(),
    };
  }
};

export const callGeminiDetailed = async (
  chatMessages: ChatMessage[],
  period = "this-month"
): Promise<CfoChatResult> => {
  const cleanHistory = chatMessages
    .filter((m) => !m.isError && typeof m.content === "string" && m.content.trim().length > 0 && m.content !== "Thinking...")
    .map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content.trim(),
      timestamp: m.timestamp,
    }));

  const res = await apiRequest(`${API_BASE_URL}/ai/cfo-chat`, {
    method: "POST",
    body: JSON.stringify({ history: cleanHistory, period }),
  });

  const data = await res.json().catch(() => null);
  if (res.ok && data?.success && typeof data?.reply === "string" && data.reply.trim().length > 0) {
    return {
      reply: data.reply.trim(),
      model: data.model,
      requestId: data.requestId,
      tool: data.tool || null,
      sourceBreakdown: data.sourceBreakdown || null,
    };
  }

  const status = res.status || 500;
  const code = data?.errorCode || data?.code || "AI_CHAT_FAILED";
  const friendlyMessage = sanitizeUserFacingError(status, code, data?.message);

  throw new CfoApiError({
    message: friendlyMessage,
    status,
    code,
    retryable: Boolean(data?.retryable ?? [408, 429, 500, 502, 503].includes(status)),
    requestId: data?.requestId,
  });
};

export const callGemini = async (
  chatMessages: ChatMessage[],
  period = "this-month"
): Promise<string> => {
  const result = await callGeminiDetailed(chatMessages, period);
  return result.reply;
};

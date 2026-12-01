import crypto from "crypto";
import { GoogleGenAI } from "@google/genai";

export const GEMINI_API_VERSION = "v1";
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const FALLBACK_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-4-hydrogen",
  "gemini-4-argon",
];

const DEPRECATED_MODEL_PATTERN = /^gemini-(1\.0|1\.5|2\.0|2\.5)/i;
let lastSuccessfulTestAt = null;

export const resolveGeminiApiKey = () => {
  const key = process.env.GEMINI_API_KEY;
  return typeof key === "string" ? key.trim() : "";
};

export const validateGeminiConfig = () => {
  const apiKey = resolveGeminiApiKey();
  const rawModel = typeof process.env.GEMINI_MODEL === "string" ? process.env.GEMINI_MODEL.trim() : "";
  const models = getConfiguredGeminiModels();
  const warnings = [];

  if (!apiKey) {
    warnings.push("GEMINI_API_KEY is missing from backend environment.");
  } else if (apiKey.startsWith("AQ.")) {
    warnings.push("Configured GEMINI_API_KEY uses an AQ.* token format (often tied to a service account); verify active Google AI Studio / service-account state.");
  }

  if (rawModel && DEPRECATED_MODEL_PATTERN.test(rawModel)) {
    warnings.push(`Configured GEMINI_MODEL '${rawModel}' is deprecated and automatically substituted with '${DEFAULT_GEMINI_MODEL}'.`);
  }

  return {
    configured: Boolean(apiKey),
    keyPreview: maskApiKey(apiKey),
    configuredModel: models[0],
    fallbackModels: models,
    apiVersion: GEMINI_API_VERSION,
    warnings,
  };
};

export const maskApiKey = (key = "") => {
  const trimmed = String(key || "").trim();
  if (!trimmed) return "not-configured";
  if (trimmed.length <= 8) return "****";
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
};

export const sanitizeSecret = (text, apiKey = "") => {
  let out = String(text || "");
  if (apiKey && apiKey.length >= 6) {
    out = out.split(apiKey).join("[REDACTED_KEY]");
  }
  out = out.replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, "[REDACTED_KEY]");
  out = out.replace(/\bAQ\.[0-9A-Za-z_-]{15,}\b/g, "[REDACTED_KEY]");
  out = out.replace(/\bsk-[0-9A-Za-z_-]{15,}\b/g, "[REDACTED_KEY]");
  return out;
};

export const getConfiguredGeminiModels = (preferredModel = null) => {
  const envModelRaw = typeof process.env.GEMINI_MODEL === "string" ? process.env.GEMINI_MODEL.trim() : "";
  let envModel = envModelRaw;
  if (envModel && DEPRECATED_MODEL_PATTERN.test(envModel)) {
    console.warn(`[gemini] Configured GEMINI_MODEL '${envModel}' is deprecated; substituting '${DEFAULT_GEMINI_MODEL}'.`);
    envModel = DEFAULT_GEMINI_MODEL;
  }

  const candidates = [
    preferredModel,
    envModel,
    ...FALLBACK_GEMINI_MODELS,
  ].filter((m) => typeof m === "string" && m.trim().length > 0 && !DEPRECATED_MODEL_PATTERN.test(m));

  return [...new Set(candidates)];
};

export const createGeminiClient = ({ apiKey, apiVersion = GEMINI_API_VERSION, clientFactory } = {}) => {
  const resolvedKey = typeof apiKey === "string" ? apiKey.trim() : resolveGeminiApiKey();
  if (!resolvedKey) {
    const err = new Error("GEMINI_API_KEY is not configured in the backend environment.");
    err.status = 401;
    err.code = "GEMINI_API_KEY_MISSING";
    throw err;
  }
  if (typeof clientFactory === "function") {
    return clientFactory(resolvedKey, { apiVersion });
  }
  return new GoogleGenAI({ apiKey: resolvedKey, ...(apiVersion ? { apiVersion } : {}) });
};

const parseBodyJson = (body) => {
  if (!body) return null;
  if (typeof body === "object") return body;
  if (typeof body !== "string") return null;
  try {
    const parsed = JSON.parse(body);
    return Array.isArray(parsed) ? parsed[0] : parsed;
  } catch {
    return null;
  }
};

export class GeminiClientError extends Error {
  constructor({ status = 500, code = "GEMINI_ERROR", message, retryable = false, reason = null, requestId = null }) {
    super(message);
    this.name = "GeminiClientError";
    this.status = status;
    this.code = code;
    this.retryable = retryable;
    this.reason = reason;
    this.requestId = requestId;
  }
}

export const classifyGeminiError = (err, apiKey = "", requestId = null) => {
  if (err instanceof GeminiClientError) {
    return err;
  }

  const parsedBody = parseBodyJson(err?.body);
  const bodyError = parsedBody?.error || parsedBody;
  const rawMessage = sanitizeSecret(
    bodyError?.message || err?.message || "Unknown Gemini API error",
    apiKey
  );
  const reason =
    bodyError?.details?.find?.((d) => d?.reason)?.reason ||
    err?.reason ||
    err?.code ||
    null;

  let status = Number(err?.status || err?.statusCode || bodyError?.code || 0);
  let isNetworkFailure = false;

  if (!status) {
    const name = String(err?.name || "");
    const msgLower = rawMessage.toLowerCase();
    if (name === "AbortError" || msgLower.includes("timeout") || msgLower.includes("timed out")) {
      status = 408;
    } else if (
      err?.code === "ECONNREFUSED" ||
      err?.code === "ECONNRESET" ||
      err?.code === "ENOTFOUND" ||
      err?.code === "ETIMEDOUT" ||
      err?.code === "EAI_AGAIN" ||
      msgLower.includes("fetch failed") ||
      msgLower.includes("network")
    ) {
      status = 503;
      isNetworkFailure = true;
    } else if (msgLower.includes("api_key") || msgLower.includes("unauthenticated") || msgLower.includes("unauthorized")) {
      status = 401;
    } else if (msgLower.includes("permission") || msgLower.includes("forbidden")) {
      status = 403;
    } else if (msgLower.includes("not found")) {
      status = 404;
    } else if (msgLower.includes("quota") || msgLower.includes("rate limit") || msgLower.includes("resource_exhausted")) {
      status = 429;
    } else {
      status = 500;
    }
  }

  switch (status) {
    case 400:
      return new GeminiClientError({
        status: 400,
        code: "GEMINI_BAD_REQUEST",
        message: `Invalid Gemini API request parameters: ${rawMessage}`,
        retryable: false,
        reason,
        requestId,
      });
    case 401:
      return new GeminiClientError({
        status: 401,
        code: err?.code === "GEMINI_API_KEY_MISSING" ? "GEMINI_API_KEY_MISSING" : "GEMINI_AUTH_ERROR",
        message:
          reason === "ACCOUNT_STATE_INVALID"
            ? "Gemini API authentication failed (401): The API key's bound Google service account is disabled or deleted. Configure an active Gemini Developer API key in GEMINI_API_KEY."
            : `Gemini API authentication failed (401): ${rawMessage}`,
        retryable: false,
        reason,
        requestId,
      });
    case 403:
      return new GeminiClientError({
        status: 403,
        code: "GEMINI_PERMISSION_DENIED",
        message:
          reason === "CONSUMER_SUSPENDED"
            ? "Gemini API permission denied (403): The Google project associated with this API key has been suspended (CONSUMER_SUSPENDED). Create a new API key under an active, unsuspended Google project in Google AI Studio."
            : `Gemini API permission denied (403): ${rawMessage}`,
        retryable: false,
        reason,
        requestId,
      });
    case 404:
      return new GeminiClientError({
        status: 404,
        code: "MODEL_NOT_FOUND",
        message: `Configured Gemini model or endpoint was not found (404): ${rawMessage}`,
        retryable: false,
        reason,
        requestId,
      });
    case 408:
      return new GeminiClientError({
        status: 408,
        code: "GEMINI_TIMEOUT",
        message: `Gemini API request timed out: ${rawMessage}`,
        retryable: true,
        reason,
        requestId,
      });
    case 429:
      return new GeminiClientError({
        status: 429,
        code: "GEMINI_RATE_LIMIT",
        message: `Gemini API rate limit or quota exceeded (429): ${rawMessage}`,
        retryable: true,
        reason,
        requestId,
      });
    case 502:
      return new GeminiClientError({
        status: 502,
        code: err?.code || "GEMINI_MALFORMED_RESPONSE",
        message: rawMessage,
        retryable: false,
        reason,
        requestId,
      });
    case 503:
      return new GeminiClientError({
        status: 503,
        code: isNetworkFailure ? "NETWORK_ERROR" : "GEMINI_UNAVAILABLE",
        message: isNetworkFailure
          ? `Network error reaching Google Gemini API: ${rawMessage}`
          : `Gemini AI service temporarily unavailable (503): ${rawMessage}`,
        retryable: true,
        reason,
        requestId,
      });
    default:
      return new GeminiClientError({
        status: status >= 500 ? 500 : status,
        code: "GEMINI_INTERNAL_ERROR",
        message: `Gemini API error (${status}): ${rawMessage}`,
        retryable: status >= 500,
        reason,
        requestId,
      });
  }
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const invokeWithTimeout = async (promiseFactory, timeoutMs) => {
  const controller = new AbortController();
  let timer = null;
  try {
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        const err = new Error(`Gemini API request exceeded timeout of ${timeoutMs}ms`);
        err.status = 408;
        err.name = "AbortError";
        reject(err);
      }, timeoutMs);
    });
    return await Promise.race([promiseFactory(controller.signal), timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};

export const extractInteractionText = (interaction) => {
  if (!interaction || typeof interaction !== "object") {
    return "";
  }
  if (typeof interaction.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  if (Array.isArray(interaction.steps)) {
    const chunks = [];
    for (const step of interaction.steps) {
      if (step?.type === "model_output" && Array.isArray(step.content)) {
        for (const item of step.content) {
          if (item?.type === "text" && typeof item.text === "string" && item.text.trim()) {
            chunks.push(item.text);
          }
        }
      }
    }
    if (chunks.length > 0) {
      return chunks.join("").trim();
    }
  }
  return "";
};

export const extractFunctionCalls = (interaction) => {
  if (!interaction || !Array.isArray(interaction.steps)) return [];
  return interaction.steps.filter((s) => s?.type === "function_call" && typeof s.name === "string");
};

export const validateInteractionPayload = (interaction, { allowFunctionCalls = true, requestId = null } = {}) => {
  if (!interaction || typeof interaction !== "object") {
    throw new GeminiClientError({
      status: 502,
      code: "GEMINI_MALFORMED_RESPONSE",
      message: "Gemini returned an invalid or malformed response payload.",
      retryable: false,
      requestId,
    });
  }

  if (interaction.status === "failed") {
    const errDetail = interaction.error?.message || "Interaction reported status=failed";
    throw new GeminiClientError({
      status: 502,
      code: "GEMINI_INTERACTION_FAILED",
      message: `Gemini interaction failed: ${errDetail}`,
      retryable: false,
      requestId,
    });
  }

  const hasSteps = Array.isArray(interaction.steps);
  const hasOutputTextProp = typeof interaction.output_text === "string";
  if (!hasSteps && !hasOutputTextProp) {
    throw new GeminiClientError({
      status: 502,
      code: "GEMINI_MALFORMED_RESPONSE",
      message: "Gemini response is missing both steps and output_text.",
      retryable: false,
      requestId,
    });
  }

  const functionCalls = extractFunctionCalls(interaction);
  const text = extractInteractionText(interaction);

  if ((!allowFunctionCalls || functionCalls.length === 0) && !text) {
    throw new GeminiClientError({
      status: 502,
      code: "GEMINI_EMPTY_RESPONSE",
      message: "Gemini returned an empty response with no generated text.",
      retryable: true,
      requestId,
    });
  }

  return { text, functionCalls };
};

export const formatHistoryToInteractionSteps = (history = []) => {
  if (!Array.isArray(history)) return [];
  const steps = [];
  for (const msg of history.slice(-10)) {
    const text = typeof msg?.content === "string"
      ? msg.content.trim()
      : (typeof msg?.text === "string" ? msg.text.trim() : "");
    if (!text) continue;
    const isModel = msg.role === "assistant" || msg.role === "model" || msg.role === "ai";
    const stepType = isModel ? "model_output" : "user_input";
    const prev = steps[steps.length - 1];
    if (prev && prev.type === stepType) {
      prev.content[0].text += `\n${text}`;
    } else {
      steps.push({
        type: stepType,
        content: [{ type: "text", text }],
      });
    }
  }
  while (steps.length > 0 && steps[0].type !== "user_input") {
    steps.shift();
  }
  return steps;
};

export const runGeminiInteraction = async ({
  input,
  systemInstruction,
  tools,
  generationConfig,
  model,
  store = false,
  timeoutMs = 15000,
  maxRetries = 2,
  baseDelayMs = 300,
  allowFunctionCalls = true,
  apiKey,
  apiVersion = GEMINI_API_VERSION,
  client,
  clientFactory,
  requestId = crypto.randomUUID(),
}) => {
  const resolvedKey = typeof apiKey === "string" ? apiKey.trim() : resolveGeminiApiKey();
  const aiClient = client || createGeminiClient({ apiKey: resolvedKey, apiVersion, clientFactory });
  const modelsToTry = model ? [model] : getConfiguredGeminiModels();

  let lastError = null;

  for (let mIdx = 0; mIdx < modelsToTry.length; mIdx += 1) {
    const currentModel = modelsToTry[mIdx];

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const params = {
          model: currentModel,
          input,
          store,
          ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
          ...(Array.isArray(tools) && tools.length > 0 ? { tools } : {}),
          ...(generationConfig ? { generation_config: generationConfig } : {}),
        };

        const interaction = await invokeWithTimeout(
          () => aiClient.interactions.create(params),
          timeoutMs
        );
        const parsed = validateInteractionPayload(interaction, { allowFunctionCalls, requestId });
        return {
          interaction,
          model: currentModel,
          text: parsed.text,
          functionCalls: parsed.functionCalls,
          requestId,
        };
      } catch (err) {
        const classified = classifyGeminiError(err, resolvedKey, requestId);
        lastError = classified;

        // If 404, 408 timeout, or 503 unavailable and fallback models remain, fail over immediately
        if (
          (classified.status === 404 || classified.status === 408 || classified.status === 503) &&
          mIdx < modelsToTry.length - 1
        ) {
          console.warn(
            `[gemini][${requestId}] Model '${currentModel}' failed (${classified.status} ${classified.code}); trying fallback model.`
          );
          break;
        }

        // Never retry non-retryable errors (400, 401, 403, 404, 502 malformed)
        if (!classified.retryable) {
          throw classified;
        }

        if (attempt < maxRetries) {
          const jitter = Math.floor(Math.random() * 150);
          const delay = baseDelayMs * (2 ** attempt) + jitter;
          console.warn(
            `[gemini][${requestId}] Transient error (${classified.status} ${classified.code}) on '${currentModel}', retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`
          );
          await sleep(delay);
        } else {
          // Exhausted bounded retries for this transient error; fail cleanly without multiplying calls across models
          throw classified;
        }
      }
    }
  }

  throw lastError || new GeminiClientError({
    status: 500,
    code: "GEMINI_FAILED",
    message: "Gemini API call failed across all candidate models.",
    requestId,
  });
};

export const runGeminiToolLoop = async ({
  input,
  systemInstruction,
  tools = [],
  executeTool,
  generationConfig,
  model,
  maxToolRounds = 5,
  timeoutMs = 15000,
  maxRetries = 2,
  baseDelayMs = 300,
  apiKey,
  client,
  clientFactory,
  requestId = crypto.randomUUID(),
}) => {
  const startedAt = Date.now();
  const steps = Array.isArray(input)
    ? input.map((s) => ({ ...s }))
    : [{ type: "user_input", content: [{ type: "text", text: String(input || "") }] }];

  const toolCallsExecuted = [];
  let activeModel = model;
  let lastResult = null;

  for (let round = 0; round <= maxToolRounds; round += 1) {
    const res = await runGeminiInteraction({
      input: steps,
      systemInstruction,
      tools,
      generationConfig,
      model: activeModel,
      store: false,
      timeoutMs,
      maxRetries,
      baseDelayMs,
      allowFunctionCalls: round < maxToolRounds && typeof executeTool === "function",
      apiKey,
      client,
      clientFactory,
      requestId,
    });

    activeModel = res.model;
    lastResult = res;

    if (!res.functionCalls.length || typeof executeTool !== "function" || round >= maxToolRounds) {
      return {
        text: res.text,
        model: res.model,
        requestId,
        durationMs: Date.now() - startedAt,
        toolCallsExecuted,
        interaction: res.interaction,
      };
    }

    if (Array.isArray(res.interaction?.steps)) {
      steps.push(...res.interaction.steps);
    }

    for (const fc of res.functionCalls) {
      let toolOutput;
      let isError = false;
      try {
        toolOutput = await executeTool(fc.name, fc.arguments || {});
      } catch (toolErr) {
        isError = true;
        toolOutput = {
          success: false,
          error: toolErr?.message || "Tool execution failed",
        };
      }

      toolCallsExecuted.push({
        id: fc.id,
        name: fc.name,
        arguments: fc.arguments || {},
        isError,
        result: toolOutput,
      });

      steps.push({
        type: "function_result",
        call_id: fc.id || `call_${round}_${fc.name}`,
        name: fc.name,
        is_error: isError,
        result: typeof toolOutput === "string" ? toolOutput : JSON.stringify(toolOutput),
      });
    }
  }

  return {
    text: lastResult?.text || "",
    model: activeModel || DEFAULT_GEMINI_MODEL,
    requestId,
    durationMs: Date.now() - startedAt,
    toolCallsExecuted,
    interaction: lastResult?.interaction || null,
  };
};

export const discoverGeminiModels = async ({
  apiKey,
  apiVersion = GEMINI_API_VERSION,
  timeoutMs = 6000,
} = {}) => {
  const resolvedKey = typeof apiKey === "string" ? apiKey.trim() : resolveGeminiApiKey();
  if (!resolvedKey) {
    return { checked: false, httpStatus: 401, models: [], error: "GEMINI_API_KEY is not configured." };
  }
  try {
    const response = await invokeWithTimeout(
      (signal) =>
        fetch(`https://generativelanguage.googleapis.com/${apiVersion}/models`, {
          method: "GET",
          headers: { "x-goog-api-key": resolvedKey },
          signal,
        }),
      timeoutMs
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const classified = classifyGeminiError({ status: response.status, body: data }, resolvedKey);
      return {
        checked: true,
        httpStatus: response.status,
        models: [],
        error: classified.message,
        errorCode: classified.code,
      };
    }
    const models = Array.isArray(data.models)
      ? data.models.map((m) => ({
          name: String(m.name || "").replace(/^models\//, ""),
          displayName: m.displayName || m.name,
          supportedGenerationMethods: m.supportedGenerationMethods || [],
        }))
      : [];
    return { checked: true, httpStatus: 200, models, error: null, errorCode: null };
  } catch (err) {
    const classified = classifyGeminiError(err, resolvedKey);
    return {
      checked: true,
      httpStatus: classified.status,
      models: [],
      error: classified.message,
      errorCode: classified.code,
    };
  }
};

export const checkGeminiHealth = async ({
  timeoutMs = 8000,
  model,
  apiKey,
  client,
  clientFactory,
  includeModelDiscovery = true,
  requestId = crypto.randomUUID(),
} = {}) => {
  const startedAt = Date.now();
  const timestamp = new Date().toISOString();
  const resolvedKey = typeof apiKey === "string" ? apiKey.trim() : resolveGeminiApiKey();
  const targetModel = model || getConfiguredGeminiModels()[0] || DEFAULT_GEMINI_MODEL;

  if (!resolvedKey && !client) {
    const missingMsg = "GEMINI_API_KEY is not configured in the backend environment.";
    return {
      status: "disconnected",
      connected: false,
      authentication: "invalid",
      authenticationValid: false,
      configured: false,
      keyPresent: false,
      keyMasked: "not-configured",
      apiReachable: false,
      projectStatus: "not_verified",
      provider: "gemini",
      model: targetModel,
      apiVersion: GEMINI_API_VERSION,
      durationMs: Date.now() - startedAt,
      httpStatus: 401,
      code: "GEMINI_API_KEY_MISSING",
      errorCode: "AUTHENTICATION_FAILED",
      error: missingMsg,
      message: missingMsg,
      lastSuccessfulTestAt,
      lastTest: timestamp,
      modelDiscovery: { checked: false, availableModelsCount: 0, configuredModelAvailable: false },
      timestamp,
      requestId,
    };
  }

  let modelDiscovery = { checked: false, availableModelsCount: 0, configuredModelAvailable: null };
  if (includeModelDiscovery && !client && resolvedKey) {
    const disc = await discoverGeminiModels({ apiKey: resolvedKey, timeoutMs: Math.min(timeoutMs, 5000) });
    modelDiscovery = {
      checked: disc.checked,
      httpStatus: disc.httpStatus,
      availableModelsCount: disc.models.length,
      configuredModelAvailable: disc.models.length > 0
        ? disc.models.some((m) => m.name === targetModel)
        : null,
      error: disc.error,
    };
  }

  try {
    const res = await runGeminiInteraction({
      input: "Respond with exactly: OK",
      model: model || undefined,
      store: false,
      generationConfig: { max_output_tokens: 16, temperature: 0 },
      timeoutMs: Math.min(timeoutMs, 5000),
      maxRetries: 0,
      allowFunctionCalls: false,
      apiKey: resolvedKey,
      client,
      clientFactory,
      requestId,
    });

    lastSuccessfulTestAt = new Date().toISOString();

    return {
      status: "connected",
      connected: true,
      authentication: "valid",
      authenticationValid: true,
      configured: Boolean(resolvedKey || client),
      keyPresent: Boolean(resolvedKey),
      keyMasked: maskApiKey(resolvedKey),
      apiReachable: true,
      projectStatus: modelDiscovery.httpStatus === 200 ? "active" : "active_verified_by_generation",
      provider: "gemini",
      model: res.model,
      apiVersion: GEMINI_API_VERSION,
      durationMs: Date.now() - startedAt,
      httpStatus: 200,
      code: "OK",
      errorCode: "OK",
      error: null,
      message: "Gemini API connection verified.",
      lastSuccessfulTestAt,
      lastTest: timestamp,
      modelDiscovery,
      timestamp,
      requestId,
    };
  } catch (err) {
    const classified = classifyGeminiError(err, resolvedKey, requestId);
    const isAuthFailure = classified.status === 401 || classified.status === 403;
    const isReachable = classified.code !== "NETWORK_ERROR" && classified.code !== "GEMINI_API_KEY_MISSING";
    const derivedProjectStatus =
      classified.reason === "CONSUMER_SUSPENDED"
        ? "suspended"
        : classified.reason === "ACCOUNT_STATE_INVALID"
          ? "invalid_or_disabled"
          : modelDiscovery.httpStatus === 200
            ? "active"
            : "not_verified";
    return {
      status: "disconnected",
      connected: false,
      authentication: isAuthFailure ? "invalid" : "unknown",
      authenticationValid: isAuthFailure ? false : null,
      configured: Boolean(resolvedKey || client),
      keyPresent: Boolean(resolvedKey),
      keyMasked: maskApiKey(resolvedKey),
      apiReachable: isReachable,
      projectStatus: derivedProjectStatus,
      provider: "gemini",
      model: targetModel,
      apiVersion: GEMINI_API_VERSION,
      durationMs: Date.now() - startedAt,
      httpStatus: classified.status,
      code: classified.code,
      errorCode: classified.status === 401 ? "AUTHENTICATION_FAILED" : classified.code,
      error: classified.message,
      message: classified.message,
      reason: classified.reason || null,
      lastSuccessfulTestAt,
      lastTest: timestamp,
      modelDiscovery,
      timestamp,
      requestId,
    };
  }
};

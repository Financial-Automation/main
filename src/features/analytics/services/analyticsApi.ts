import {
  AnalyticsDashboardResponse,
  DateRangePreset,
} from "../types/analytics.types";

const RAW_API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const ANALYTICS_BASE = RAW_API_BASE.endsWith("/api")
  ? `${RAW_API_BASE}/analytics`
  : `${RAW_API_BASE}/api/analytics`;

const getAuthHeaders = (): HeadersInit => {
  const token = localStorage.getItem("token");
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export interface AnalyticsUser {
  email: string;
  name: string;
  role: string;
}

export const checkAnalyticsSession = async (): Promise<{
  authenticated: boolean;
  user?: AnalyticsUser;
}> => {
  const res = await fetch(`${ANALYTICS_BASE}/me`, {
    method: "GET",
    credentials: "include",
  });
  if (!res.ok) {
    return { authenticated: false };
  }
  return res.json();
};

export const loginAnalytics = async (
  identifier: string,
  password: string
): Promise<{ authenticated: boolean; user: AnalyticsUser }> => {
  const res = await fetch(`${ANALYTICS_BASE}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ identifier, password }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Login failed (${res.status})`);
  }
  return data;
};

export const logoutAnalytics = async (): Promise<void> => {
  await fetch(`${ANALYTICS_BASE}/logout`, {
    method: "POST",
    credentials: "include",
  }).catch(() => {});
};

export const fetchAnalyticsDashboard = async (
  range: DateRangePreset,
  customStart?: string,
  customEnd?: string
): Promise<AnalyticsDashboardResponse> => {
  const params = new URLSearchParams({ range });
  if (range === "custom" && customStart && customEnd) {
    params.set("startDate", customStart);
    params.set("endDate", customEnd);
  }

  const res = await fetch(`${ANALYTICS_BASE}/dashboard?${params.toString()}`, {
    method: "GET",
    credentials: "include",
  });

  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    throw new Error(`Unexpected response format (${res.status}). Ensure backend API is reachable.`);
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || errBody.message || `Request failed with status ${res.status}`);
  }

  return res.json();
};

export const trackEvent = async (payload: {
  eventType: "login" | "logout" | "page_view" | "feature_use" | "feedback";
  module?: string;
  sessionId?: string;
  metadata?: { liked?: boolean; comment?: string; path?: string };
}): Promise<void> => {
  try {
    const token = localStorage.getItem("token");
    if (!token) return;

    await fetch(`${ANALYTICS_BASE}/track`, {
      method: "POST",
      headers: getAuthHeaders(),
      credentials: "include",
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking: analytics tracking should never break user flows
  }
};

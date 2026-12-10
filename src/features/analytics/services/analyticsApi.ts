import {
  AnalyticsDashboardResponse,
  DateRangePreset,
} from "../types/analytics.types";

const API_BASE = import.meta.env.VITE_API_URL || "";

const getAuthHeaders = (): HeadersInit => {
  const token = localStorage.getItem("token");
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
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

  const res = await fetch(`${API_BASE}/api/analytics/dashboard?${params.toString()}`, {
    method: "GET",
    headers: getAuthHeaders(),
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

    await fetch(`${API_BASE}/api/analytics/track`, {
      method: "POST",
      headers: getAuthHeaders(),
      credentials: "include",
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking: analytics tracking should never break user flows
  }
};

import { useState, useEffect, useCallback } from "react";
import {
  AnalyticsDashboardResponse,
  DateRangePreset,
} from "../types/analytics.types";
import { fetchAnalyticsDashboard } from "../services/analyticsApi";

export const useAnalytics = () => {
  const [range, setRange] = useState<DateRangePreset>("30d");
  const [customStart, setCustomStart] = useState<string>("");
  const [customEnd, setCustomEnd] = useState<string>("");
  const [data, setData] = useState<AnalyticsDashboardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (range === "custom" && (!customStart || !customEnd)) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await fetchAnalyticsDashboard(range, customStart, customEnd);
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, [range, customStart, customEnd]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return {
    range,
    setRange,
    customStart,
    setCustomStart,
    customEnd,
    setCustomEnd,
    data,
    loading,
    error,
    refresh: loadData,
  };
};

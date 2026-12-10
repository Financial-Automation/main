import {
  recordEvent,
  getUserOverview,
  getUserGrowth,
  getFeatureUsage,
  getEngagementInsights,
  getFeedbackInsights,
  getRegisteredUsersList,
} from "../services/analyticsService.js";

const ALLOWED_EVENTS = ["login", "logout", "page_view", "feature_use", "feedback"];

/**
 * Parses and validates date range query parameters.
 */
const parseDateRange = (query) => {
  const { range = "30d", startDate: startStr, endDate: endStr } = query;
  const now = new Date();
  let endDate = new Date(now);
  endDate.setUTCHours(23, 59, 59, 999);

  let startDate = new Date(now);

  if (range === "today") {
    startDate.setUTCHours(0, 0, 0, 0);
  } else if (range === "7d") {
    startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    startDate.setUTCHours(0, 0, 0, 0);
  } else if (range === "30d") {
    startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    startDate.setUTCHours(0, 0, 0, 0);
  } else if (range === "90d") {
    startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    startDate.setUTCHours(0, 0, 0, 0);
  } else if (range === "custom") {
    if (!startStr || !endStr) {
      return { error: "startDate and endDate are required for custom range" };
    }
    const parsedStart = new Date(startStr);
    const parsedEnd = new Date(endStr);
    if (isNaN(parsedStart.getTime()) || isNaN(parsedEnd.getTime())) {
      return { error: "Invalid date format" };
    }
    if (parsedStart > parsedEnd) {
      return { error: "startDate cannot be after endDate" };
    }
    parsedStart.setUTCHours(0, 0, 0, 0);
    parsedEnd.setUTCHours(23, 59, 59, 999);
    startDate = parsedStart;
    endDate = parsedEnd;
  } else {
    return { error: "Invalid range parameter. Use today, 7d, 30d, 90d, or custom" };
  }

  return { startDate, endDate, range };
};

export const trackAnalyticsEvent = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const { eventType, module, sessionId, metadata } = req.body || {};
    if (!eventType || !ALLOWED_EVENTS.includes(eventType)) {
      return res.status(400).json({ error: "Invalid or missing eventType" });
    }

    const result = await recordEvent({
      userId,
      eventType,
      module: module || "general",
      sessionId: sessionId || null,
      metadata: metadata || {},
    });

    return res.status(201).json({
      success: true,
      deduplicated: Boolean(result?.deduplicated),
    });
  } catch (error) {
    console.error("Analytics track error:", error);
    return res.status(500).json({ error: "Failed to record analytics event" });
  }
};

export const getAnalyticsDashboard = async (req, res) => {
  try {
    const parsed = parseDateRange(req.query);
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
    }

    const { startDate, endDate, range } = parsed;

    const [overview, growth, featureUsage, engagement, feedback, users] =
      await Promise.all([
        getUserOverview(),
        getUserGrowth(startDate, endDate),
        getFeatureUsage(startDate, endDate),
        getEngagementInsights(startDate, endDate),
        getFeedbackInsights(startDate, endDate),
        getRegisteredUsersList(100),
      ]);

    return res.json({
      range,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      overview,
      growth,
      featureUsage,
      engagement,
      feedback,
      users,
    });
  } catch (error) {
    console.error("Analytics dashboard error:", error);
    return res.status(500).json({ error: "Failed to load analytics dashboard" });
  }
};

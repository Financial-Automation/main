import AnalyticsEvent from "../models/AnalyticsEvent.js";
import User from "../models/User.js";

export const TRACKED_MODULES = [
  "Dashboard",
  "Sales Invoice",
  "Purchase Invoice",
  "Inventory",
  "Bookkeeping",
  "Profit & Loss",
  "Balance Sheet",
  "Cash Flow",
  "GST",
  "Payroll",
  "Bank Reconciliation",
  "Fraud Detection",
  "AI Assistant",
];

const DEDUP_WINDOW_MS = 60 * 1000; // 1 minute dedup for page_view / feature_use

/**
 * Records a lightweight analytics event, avoiding duplicates within a short window.
 */
export const recordEvent = async ({
  userId,
  eventType,
  module = "general",
  sessionId = null,
  metadata = {},
}) => {
  if (!userId || !eventType) return null;

  if (eventType === "page_view" || eventType === "feature_use") {
    const cutoff = new Date(Date.now() - DEDUP_WINDOW_MS);
    const existing = await AnalyticsEvent.findOne({
      userId,
      eventType,
      module,
      createdAt: { $gte: cutoff },
    })
      .select("_id")
      .lean();

    if (existing) {
      return { deduplicated: true };
    }
  }

  const sanitizedMeta = {};
  if (typeof metadata?.liked === "boolean") sanitizedMeta.liked = metadata.liked;
  if (typeof metadata?.comment === "string") {
    sanitizedMeta.comment = metadata.comment.slice(0, 500);
  }
  if (typeof metadata?.path === "string") {
    sanitizedMeta.path = metadata.path.slice(0, 200);
  }

  return AnalyticsEvent.create({
    userId,
    eventType,
    module,
    sessionId,
    metadata: sanitizedMeta,
  });
};

/**
 * Computes User Overview KPIs from User & AnalyticsEvent collections.
 */
export const getUserOverview = async () => {
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setUTCHours(0, 0, 0, 0);

  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const fifteenMinutesAgo = new Date(now.getTime() - 15 * 60 * 1000);

  const [
    totalUsers,
    newUsersToday,
    newUsersWeek,
    newUsersMonth,
    dauUsers,
    wauUsers,
    mauUsers,
    onlineUsers,
  ] = await Promise.all([
    User.countDocuments({}),
    User.countDocuments({ createdAt: { $gte: startOfToday } }),
    User.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
    User.countDocuments({ createdAt: { $gte: thirtyDaysAgo } }),
    AnalyticsEvent.distinct("userId", { createdAt: { $gte: oneDayAgo } }),
    AnalyticsEvent.distinct("userId", { createdAt: { $gte: sevenDaysAgo } }),
    AnalyticsEvent.distinct("userId", { createdAt: { $gte: thirtyDaysAgo } }),
    AnalyticsEvent.distinct("userId", { createdAt: { $gte: fifteenMinutesAgo } }),
  ]);

  return {
    totalUsers,
    newUsersToday,
    newUsersWeek,
    newUsersMonth,
    dau: dauUsers.length,
    wau: wauUsers.length,
    mau: mauUsers.length,
    currentlyActiveEstimated: onlineUsers.length,
    activeWindowMinutes: 15,
  };
};

/**
 * Computes Daily, Weekly, and Monthly user registration trends.
 */
export const getUserGrowth = async (startDate, endDate) => {
  const matchStage = {
    createdAt: { $gte: startDate, $lte: endDate },
  };

  const [daily, weekly, monthly] = await Promise.all([
    User.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, period: "$_id", count: 1 } },
    ]),
    User.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-W%V", date: "$createdAt" },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, period: "$_id", count: 1 } },
    ]),
    User.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, period: "$_id", count: 1 } },
    ]),
  ]);

  return { daily, weekly, monthly };
};

/**
 * Computes Feature Usage across tracked modules.
 */
export const getFeatureUsage = async (startDate, endDate) => {
  const matchStage = {
    createdAt: { $gte: startDate, $lte: endDate },
    eventType: { $in: ["page_view", "feature_use"] },
    module: { $in: TRACKED_MODULES },
  };

  const [byModuleRaw, dailyTrend] = await Promise.all([
    AnalyticsEvent.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: "$module",
          totalUses: { $sum: 1 },
          uniqueUsers: { $addToSet: "$userId" },
        },
      },
      {
        $project: {
          _id: 0,
          module: "$_id",
          totalUses: 1,
          uniqueUsers: { $size: "$uniqueUsers" },
        },
      },
      { $sort: { totalUses: -1 } },
    ]),
    AnalyticsEvent.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, date: "$_id", count: 1 } },
    ]),
  ]);

  const usageMap = new Map(byModuleRaw.map((item) => [item.module, item]));
  const byModule = TRACKED_MODULES.map((mod) => {
    const found = usageMap.get(mod);
    return found || { module: mod, totalUses: 0, uniqueUsers: 0 };
  }).sort((a, b) => b.totalUses - a.totalUses);

  return { byModule, dailyTrend };
};

/**
 * Computes Engagement Insights: sessions, returning users, retention.
 */
export const getEngagementInsights = async (startDate, endDate) => {
  const matchStage = {
    createdAt: { $gte: startDate, $lte: endDate },
  };

  const [loginCount, userActivityDays] = await Promise.all([
    AnalyticsEvent.countDocuments({
      ...matchStage,
      eventType: "login",
    }),
    AnalyticsEvent.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: {
            userId: "$userId",
            day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          },
        },
      },
      {
        $group: {
          _id: "$_id.userId",
          activeDays: { $sum: 1 },
        },
      },
    ]),
  ]);

  const activeUsersInRange = userActivityDays.length;
  const returningUsers = userActivityDays.filter((u) => u.activeDays > 1).length;
  const avgSessionsPerUser =
    activeUsersInRange > 0
      ? Number((loginCount / activeUsersInRange).toFixed(2))
      : 0;

  const rangeDays = Math.max(
    1,
    Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24))
  );
  const retentionRate =
    rangeDays >= 14 && activeUsersInRange > 0
      ? Number(((returningUsers / activeUsersInRange) * 100).toFixed(1))
      : null;

  return {
    totalSessions: loginCount,
    activeUsersInRange,
    avgSessionsPerUser,
    returningUsers,
    retentionRate,
    retentionNote:
      retentionRate === null
        ? "Requires at least 14 days of range & activity data"
        : null,
  };
};

/**
 * Computes Likes & Feedback insights from real feedback events.
 */
export const getFeedbackInsights = async (startDate, endDate) => {
  const matchStage = {
    createdAt: { $gte: startDate, $lte: endDate },
    eventType: "feedback",
  };

  const [totalLikes, totalFeedback, likesByModule, feedbackTrend] =
    await Promise.all([
      AnalyticsEvent.countDocuments({ ...matchStage, "metadata.liked": true }),
      AnalyticsEvent.countDocuments(matchStage),
      AnalyticsEvent.aggregate([
        { $match: { ...matchStage, "metadata.liked": true } },
        { $group: { _id: "$module", likes: { $sum: 1 } } },
        { $sort: { likes: -1 } },
        { $project: { _id: 0, module: "$_id", likes: 1 } },
      ]),
      AnalyticsEvent.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
        { $project: { _id: 0, date: "$_id", count: 1 } },
      ]),
    ]);

  return {
    totalLikes,
    totalFeedback,
    likesByModule,
    feedbackTrend,
  };
};

/**
 * Returns safe, non-sensitive details of registered users (most recent first).
 */
export const getRegisteredUsersList = async (limit = 100) => {
  return User.find({})
    .select("name email role subscriptionStatus subscriptionPlan createdAt")
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
};

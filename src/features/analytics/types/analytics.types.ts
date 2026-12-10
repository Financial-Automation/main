export type DateRangePreset = "today" | "7d" | "30d" | "90d" | "custom";

export interface UserOverviewMetrics {
  totalUsers: number;
  newUsersToday: number;
  newUsersWeek: number;
  newUsersMonth: number;
  dau: number;
  wau: number;
  mau: number;
  currentlyActiveEstimated: number;
  activeWindowMinutes: number;
}

export interface GrowthDataPoint {
  period: string;
  count: number;
}

export interface UserGrowthMetrics {
  daily: GrowthDataPoint[];
  weekly: GrowthDataPoint[];
  monthly: GrowthDataPoint[];
}

export interface ModuleUsageItem {
  module: string;
  totalUses: number;
  uniqueUsers: number;
}

export interface DailyTrendPoint {
  date: string;
  count: number;
}

export interface FeatureUsageMetrics {
  byModule: ModuleUsageItem[];
  dailyTrend: DailyTrendPoint[];
}

export interface EngagementMetrics {
  totalSessions: number;
  activeUsersInRange: number;
  avgSessionsPerUser: number;
  returningUsers: number;
  retentionRate: number | null;
  retentionNote: string | null;
}

export interface ModuleLikesItem {
  module: string;
  likes: number;
}

export interface FeedbackMetrics {
  totalLikes: number;
  totalFeedback: number;
  likesByModule: ModuleLikesItem[];
  feedbackTrend: DailyTrendPoint[];
}

export interface RegisteredUserItem {
  _id: string;
  name?: string;
  email: string;
  role: string;
  subscriptionStatus?: string;
  subscriptionPlan?: string;
  createdAt: string;
}

export interface AnalyticsDashboardResponse {
  range: DateRangePreset;
  startDate: string;
  endDate: string;
  overview: UserOverviewMetrics;
  growth: UserGrowthMetrics;
  featureUsage: FeatureUsageMetrics;
  engagement: EngagementMetrics;
  feedback: FeedbackMetrics;
  users: RegisteredUserItem[];
}

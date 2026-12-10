import { Navigate } from "react-router-dom";
import { Loader2, RefreshCw, AlertCircle, BarChart3 } from "lucide-react";
import { useSubscription } from "@/contexts/SubscriptionContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAnalytics } from "../hooks/useAnalytics";
import { DateRangePreset } from "../types/analytics.types";
import { UserOverviewCards } from "../components/UserOverviewCards";
import { UserGrowthCharts } from "../components/UserGrowthCharts";
import { FeatureUsageSection } from "../components/FeatureUsageSection";
import { EngagementSection } from "../components/EngagementSection";
import { FeedbackSection } from "../components/FeedbackSection";
import { RegisteredUsersSection } from "../components/RegisteredUsersSection";

const RANGE_OPTIONS: { value: DateRangePreset; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "7d", label: "7 Days" },
  { value: "30d", label: "30 Days" },
  { value: "90d", label: "90 Days" },
  { value: "custom", label: "Custom Range" },
];

export default function AnalyticsDashboard() {
  const { user, loading: authLoading } = useSubscription();
  const {
    range,
    setRange,
    customStart,
    setCustomStart,
    customEnd,
    setCustomEnd,
    data,
    loading,
    error,
    refresh,
  } = useAnalytics();

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user || user.role !== "owner") {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="container mx-auto max-w-7xl px-4 py-6 space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight">
              Analytics & Insights
            </h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Owner-only product usage, user growth, and engagement metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {RANGE_OPTIONS.map((opt) => (
            <Button
              key={opt.value}
              size="sm"
              variant={range === opt.value ? "default" : "outline"}
              onClick={() => setRange(opt.value)}
            >
              {opt.label}
            </Button>
          ))}
          <Button size="sm" variant="ghost" onClick={refresh} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {range === "custom" && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border p-3 bg-muted/30">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium">From:</span>
            <Input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="w-40 h-8 text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium">To:</span>
            <Input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="w-40 h-8 text-xs"
            />
          </div>
        </div>
      )}

      {loading && !data && (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 flex items-center gap-3 text-destructive text-sm">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data && (
        <div className="space-y-6">
          <UserOverviewCards overview={data.overview} />

          <div className="grid gap-6 lg:grid-cols-2">
            <UserGrowthCharts growth={data.growth} />
            <FeatureUsageSection featureUsage={data.featureUsage} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <EngagementSection engagement={data.engagement} />
            <FeedbackSection feedback={data.feedback} />
          </div>

          <RegisteredUsersSection users={data.users || []} />
        </div>
      )}
    </div>
  );
}

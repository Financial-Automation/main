import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EngagementMetrics } from "../types/analytics.types";

interface Props {
  engagement: EngagementMetrics;
}

export const EngagementSection = ({ engagement }: Props) => {
  const stats = [
    { label: "Total Sessions (Logins)", value: engagement.totalSessions.toLocaleString() },
    { label: "Avg Sessions / Active User", value: engagement.avgSessionsPerUser.toString() },
    { label: "Returning Users", value: engagement.returningUsers.toLocaleString() },
    {
      label: "User Retention",
      value:
        engagement.retentionRate !== null
          ? `${engagement.retentionRate}%`
          : "Unavailable",
      note: engagement.retentionNote,
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold">Engagement Insights</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid gap-4 sm:grid-cols-2">
          {stats.map((s) => (
            <div key={s.label} className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className="text-xl font-bold mt-1">{s.value}</p>
              {s.note && (
                <p className="text-[11px] text-muted-foreground mt-1">{s.note}</p>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};

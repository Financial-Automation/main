import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, UserPlus, Activity, Wifi } from "lucide-react";
import { UserOverviewMetrics } from "../types/analytics.types";

interface Props {
  overview: UserOverviewMetrics;
}

export const UserOverviewCards = ({ overview }: Props) => {
  const cards = [
    {
      title: "Total Registered Users",
      value: overview.totalUsers.toLocaleString(),
      sub: `Today: ${overview.newUsersToday} • Week: ${overview.newUsersWeek} • Month: ${overview.newUsersMonth}`,
      icon: Users,
      accent: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    },
    {
      title: "New Users (Today)",
      value: overview.newUsersToday.toLocaleString(),
      sub: `${overview.newUsersMonth.toLocaleString()} joined in last 30 days`,
      icon: UserPlus,
      accent: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    },
    {
      title: "Active Users (DAU / WAU / MAU)",
      value: `${overview.dau} / ${overview.wau} / ${overview.mau}`,
      sub: "Unique authenticated users",
      icon: Activity,
      accent: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
    },
    {
      title: "Currently Active (Est.)",
      value: overview.currentlyActiveEstimated.toLocaleString(),
      sub: `Active in last ${overview.activeWindowMinutes} mins`,
      icon: Wifi,
      accent: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <Card key={card.title} className="shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {card.title}
              </CardTitle>
              <div className={`p-2 rounded-lg ${card.accent}`}>
                <Icon className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tracking-tight">{card.value}</div>
              <p className="text-xs text-muted-foreground mt-1.5">{card.sub}</p>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
};

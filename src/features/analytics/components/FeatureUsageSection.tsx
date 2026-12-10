import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { FeatureUsageMetrics } from "../types/analytics.types";

interface Props {
  featureUsage: FeatureUsageMetrics;
}

export const FeatureUsageSection = ({ featureUsage }: Props) => {
  const { byModule } = featureUsage;

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="text-base font-semibold">
          Feature & Module Usage
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Total interactions per module
        </p>
      </CardHeader>
      <CardContent>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={byModule}
              layout="vertical"
              margin={{ top: 0, right: 16, left: 20, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" horizontal={false} />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
              <YAxis
                type="category"
                dataKey="module"
                width={120}
                tick={{ fontSize: 11 }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "hsl(var(--card))",
                  borderColor: "hsl(var(--border))",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
                formatter={(value: number, name: string) => [
                  value.toLocaleString(),
                  name === "totalUses" ? "Total Uses" : "Unique Users",
                ]}
              />
              <Bar
                dataKey="totalUses"
                name="totalUses"
                fill="hsl(var(--primary))"
                radius={[0, 4, 4, 0]}
                barSize={14}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
};

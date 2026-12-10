import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ThumbsUp, MessageSquare } from "lucide-react";
import { FeedbackMetrics } from "../types/analytics.types";

interface Props {
  feedback: FeedbackMetrics;
}

export const FeedbackSection = ({ feedback }: Props) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold">Likes & Feedback</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border p-3 flex items-center gap-3">
            <ThumbsUp className="h-5 w-5 text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">Total Likes</p>
              <p className="text-xl font-bold">{feedback.totalLikes.toLocaleString()}</p>
            </div>
          </div>
          <div className="rounded-lg border p-3 flex items-center gap-3">
            <MessageSquare className="h-5 w-5 text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">Feedback Submissions</p>
              <p className="text-xl font-bold">{feedback.totalFeedback.toLocaleString()}</p>
            </div>
          </div>
        </div>

        {feedback.likesByModule.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            No likes or feedback recorded in this period.
          </p>
        ) : (
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase">
              Likes by Module
            </p>
            {feedback.likesByModule.map((item) => (
              <div
                key={item.module}
                className="flex items-center justify-between text-sm border-b pb-1 last:border-b-0"
              >
                <span>{item.module}</span>
                <span className="font-semibold">{item.likes}</span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

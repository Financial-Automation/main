import mongoose from "mongoose";

const analyticsEventSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    eventType: {
      type: String,
      enum: ["login", "logout", "page_view", "feature_use", "feedback"],
      required: true,
    },
    module: {
      type: String,
      default: "general",
      trim: true,
    },
    sessionId: {
      type: String,
      default: null,
    },
    metadata: {
      liked: { type: Boolean },
      comment: { type: String, maxlength: 500 },
      path: { type: String, maxlength: 200 },
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

// Indexes for fast aggregation queries
analyticsEventSchema.index({ createdAt: -1 });
analyticsEventSchema.index({ eventType: 1, createdAt: -1 });
analyticsEventSchema.index({ userId: 1, createdAt: -1 });
analyticsEventSchema.index({ module: 1, createdAt: -1 });
analyticsEventSchema.index({ userId: 1, eventType: 1, module: 1, createdAt: -1 });

const AnalyticsEvent =
  mongoose.models.AnalyticsEvent ||
  mongoose.model("AnalyticsEvent", analyticsEventSchema);

export default AnalyticsEvent;

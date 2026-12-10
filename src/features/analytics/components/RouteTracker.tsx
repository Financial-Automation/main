import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useSubscription } from "@/contexts/SubscriptionContext";
import { trackEvent } from "../services/analyticsApi";

const ROUTE_MODULE_MAP: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/automation-invoice": "Sales Invoice",
  "/invoice-templates": "Sales Invoice",
  "/purchase-invoice-templates": "Purchase Invoice",
  "/inventory": "Inventory",
  "/bookkeeping": "Bookkeeping",
  "/profit-loss": "Profit & Loss",
  "/balance-sheet": "Balance Sheet",
  "/cashflow": "Cash Flow",
  "/cash-flow-statement": "Cash Flow",
  "/tax-gst": "GST",
  "/payroll": "Payroll",
  "/bank-reconciliation": "Bank Reconciliation",
  "/fraud-detection": "Fraud Detection",
  "/ai-accounting-explained": "AI Assistant",
};

export const RouteTracker = () => {
  const location = useLocation();
  const { user } = useSubscription();

  useEffect(() => {
    if (!user) return;

    const moduleName = ROUTE_MODULE_MAP[location.pathname];
    if (!moduleName) return;

    trackEvent({
      eventType: "page_view",
      module: moduleName,
      metadata: { path: location.pathname },
    });
  }, [location.pathname, user]);

  return null;
};

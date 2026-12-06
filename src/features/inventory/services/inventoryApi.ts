import { API_BASE_URL } from "@/lib/api";
import { BUSINESS_STATE } from "../constants/inventoryConstants";
import type { PurchaseItem } from "../types/inventory.types";

export async function calculatePurchaseTotalsApi(
  itemsList: PurchaseItem[],
  stateOfSupply: string,
  paidAmount: number
) {
  if (itemsList.length === 0) {
    return { subtotal: 0, totalSgst: 0, totalCgst: 0, totalIgst: 0, totalTax: 0, total: 0 };
  }
  const token = localStorage.getItem("token");
  const res = await fetch(`${API_BASE_URL}/purchase-invoice/calculate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      items: itemsList.map((i) => ({
        quantity: i.quantity,
        unitPrice: i.pricePerUnit,
        taxRate: i.taxPercent,
        taxMode: i.priceWithTax ? "inclusive" : "exclusive",
        discount: i.discountAmount,
        discountType: "fixed",
      })),
      placeOfSupply: stateOfSupply,
      sellerState: BUSINESS_STATE,
      paidAmount: paidAmount || 0,
    }),
  });
  if (!res.ok) {
    throw new Error("Backend purchase calculation failed");
  }
  const data = await res.json();
  return {
    subtotal: Number(data.subtotal || 0),
    totalSgst: Number(data.sgst || 0),
    totalCgst: Number(data.cgst || 0),
    totalIgst: Number(data.igst || 0),
    totalTax: Number(data.totalTax || 0),
    total: Number(data.grandTotal || 0),
  };
}

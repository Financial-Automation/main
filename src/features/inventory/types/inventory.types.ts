export interface InventoryItem {
  _id?: string;
  itemName: string;
  sku: string;
  hsnCode?: string;
  quantity: number;
  unit: string;
  price: number;
  category: string;
  gstRate?: number;
  sgst?: number;
  cgst?: number;
  igst?: number;
  lastUpdated?: Date;
  stateOfSupply: string;
}

export interface SaleItem {
  _id: string;
  itemName: string;
  sku: string;
  quantitySold: number;
  unitPrice: number;
  subtotal: number;
  sgstRate: number;
  cgstRate: number;
  igstRate: number;
  sgstAmount: number;
  cgstAmount: number;
  igstAmount: number;
  gstRate: number;
  gstAmount: number;
  grandTotal: number;
  saleDate: Date;
  stateOfSupply: string;
}

export interface PurchaseItem {
  id: string;
  itemName: string;
  itemCode: string;
  codeType: "HSN" | "SAC";
  hsnCode: string;
  quantity: number;
  unit: string;
  pricePerUnit: number;
  priceWithTax: boolean;
  discountPercent: number;
  discountAmount: number;
  taxPercent: number;
  taxAmount: number;
  sgstRate: number;
  sgstAmount: number;
  cgstRate: number;
  cgstAmount: number;
  igstRate: number;
  igstAmount: number;
  isInterState: boolean;
  amount: number;
}

export interface PurchaseInvoice {
  type: "purchase";
  customerType: "B2B" | "B2C";
  customerName: string;
  customerPhone: string;
  customerGstin: string;
  supplierName: string;
  phone: string;
  gstin: string;
  billNo: string;
  billDate: string;
  paymentMethod: string;
  invoiceSize: "A4" | "A5";
  invoiceFormat: "Supermarket" | "Hotel" | "Stationery Shop";
  stateOfSupply: string;
  businessState: string;
  items: PurchaseItem[];
  subtotal: number;
  totalSgst: number;
  totalCgst: number;
  totalIgst: number;
  totalTax: number;
  total: number;
  paid: number;
  balance: number;
  paymentStatus?: string;
  isCredit?: boolean;
  status?: string;
  bankName?: string;
  accountType?: string;
  accountNumber?: string;
  ifscCode?: string;
}

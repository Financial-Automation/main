import React, { useState, useRef, useEffect, useMemo } from "react";
import { VoiceButton } from "@/components/ui/VoiceButton";
import { useNavigate, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  Upload,
  FileText,
  Download,
  Plus,
  Trash2,
  Printer,
  Calculator,
  Eye,
  Copy,
  MessageCircle,
  CheckCircle,
  Camera,
  Loader2,
  Search,
  Calendar,
  User,
  Mail,
  Package,
  Percent,
  Sparkles,
  Database,
  ChevronRight,
  BarChart,
  TrendingUp,
  CreditCard,
  Receipt,
  Building,
  Shield,
  Banknote,
  Mic,
  ShoppingCart,
  Building2,
  Smartphone,
  X,
  IndianRupee,
  Wallet,
  AlertCircle,
  Share2,
  Save,
  Layout,
  Edit
} from "lucide-react";
import { parseVoiceInvoiceText, parseInvoiceText } from "@/lib/voiceInvoiceParser";
import { API_ENDPOINTS, API_BASE_URL } from "@/lib/api";
import { formatPDFCurrency } from "@/lib/reportBranding";
import {
  calculateLineItem,
  calculateInvoiceTotals as calcInvoiceTotals,
  determineIsInterState
} from "@/utils/invoiceCalculator";
import Tesseract from "tesseract.js";
import DocScanner from "@/components/DocScanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ZeroClearInput } from "@/components/ui/zero-clear-input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { useSubscription } from "@/contexts/SubscriptionContext";
import { 
  InvoiceTemplateRenderer, 
  generateTemplateInvoicePDF, 
  TEMPLATE_REGISTRY,
  TemplateLayoutKey
} from "@/components/invoice-templates";

// Indian States for GST
const INDIAN_STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar",
  "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa",
  "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka",
  "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur",
  "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan",
  "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"
];

const GST_SLABS = ["0", "5", "12", "18", "28", "40"];
const UNITS = ["Pcs", "Kg", "Ltr", "Mtr", "Box", "Dozen", "Pair", "Set", "Nos"];
const COMPANY_NAME = "SHREE ANDAL AI SOFTWARE SOLUTIONS (OPC) PRIVATE LIMITED";
const COMPANY_EMAIL = "support@saaiss.in";
const COMPANY_PHONE = "+91 98765 43210";
const COMPANY_GSTIN = "33AAAAA0000A1Z5";
const COMPANY_ADDRESS = "123 Main Street, Chennai, Tamil Nadu, 600001";

const HSN_SAC_AUTOMATION: Record<string, { code: string; codeType: 'HSN' | 'SAC'; gstRate: number }> = {
  laptop: { code: "8471", codeType: "HSN", gstRate: 18 },
  computer: { code: "8471", codeType: "HSN", gstRate: 18 },
  keyboard: { code: "8471", codeType: "HSN", gstRate: 18 },
  mouse: { code: "8471", codeType: "HSN", gstRate: 18 },
  software: { code: "9983", codeType: "SAC", gstRate: 18 },
  consulting: { code: "9983", codeType: "SAC", gstRate: 18 },
  service: { code: "9983", codeType: "SAC", gstRate: 18 },
  hotel: { code: "9963", codeType: "SAC", gstRate: 5 },
  restaurant: { code: "9963", codeType: "SAC", gstRate: 5 },
};

// Invoice Item interface
interface InvoiceItem {
  id: string;
  inventoryItemId?: string; // Track which inventory item this came from
  itemName: string;
  itemCode: string;
  codeType: 'HSN' | 'SAC';
  hsnCode: string;
  quantity: number;
  unit: string;
  pricePerUnit: number;
  priceWithTax: boolean;
  discountPercent: number;
  discountAmount: number;
  taxPercent: number;
  taxAmount: number;
  // GST Breakdown
  sgstRate: number;
  sgstAmount: number;
  cgstRate: number;
  cgstAmount: number;
  igstRate: number;
  igstAmount: number;
  isInterState: boolean;
  amount: number;
  stockReserved?: boolean; // Track if stock was reserved for this item
}

// Default Business State (can be made configurable)
const BUSINESS_STATE = "Tamil Nadu";

// Invoice Data interface
interface InvoiceData {
  type: 'sales' | 'purchase';
  saleType: string;
  partyName: string;
  phoneNo: string;
  sellerName: string;
  sellerPhone: string;
  sellerGSTIN: string;
  transactionType: 'B2B' | 'B2C';
  invoiceSize: 'A4' | 'QUARTER_A4' | 'A6';
  dueReminderDays: number;
  dueReminderDate?: string;
  eWayBillNo: string;
  invoiceNo: string;
  invoiceDate: string;
  stateOfSupply: string;
  businessState: string;
  items: InvoiceItem[];
  subtotal: number;
  totalSgst: number;
  totalCgst: number;
  totalIgst: number;
  totalTax: number;
  total: number;
  paid: number;
  balance: number;
  paymentMethod: string;
  uploadedBill: string | null;
  customerEmail?: string;
  customerGSTIN?: string;
  ocrJson?: unknown;
  orderNumber?: string;
  salespersonName?: string;
  currency?: string;
  exchangeRate?: number;
  shippingCharges?: number;
  packagingCharges?: number;
  freightCharges?: number;
  adjustment?: number;
  dueDate?: string;
  paymentTerms?: string;
  sellerEmail?: string;
  sellerAddress?: string;
  customerAddress?: string;
  bankName?: string;
  accountType?: string;
  accountNumber?: string;
  ifscCode?: string;
  authorisedSignature?: string;
  notes?: string;
  termsAndConditions?: string;
}

// Inventory Item interface (from Inventory Management)
interface InventoryStockItem {
  _id: string;
  itemName: string;
  sku: string;
  hsnCode?: string;
  quantity: number;
  unit?: string;
  price: number;
  category: string;
  gstRate?: number;
  stateOfSupply?: string;
}

const AutomationInvoice = () => {
  const { user } = useSubscription();
  const navigate = useNavigate();
  const location = useLocation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const billUploadRef = useRef<HTMLInputElement>(null);
  const inventoryDropdownRef = useRef<HTMLDivElement>(null);
  const customerDropdownRef = useRef<HTMLDivElement>(null);

  const initialTab = location.pathname === '/invoice/ocr' ? 'ocr' : 'create';
  const [activeTab, setActiveTabState] = useState<'create' | 'ocr' | 'history' | 'voice'>(initialTab);
  const [invoiceType, setInvoiceType] = useState<'sales' | 'purchase'>('sales');

  // Sync URL with active tab
  const setActiveTab = (tab: 'create' | 'ocr' | 'history' | 'voice') => {
    setActiveTabState(tab);
    if (tab === 'ocr') {
      navigate('/invoice/ocr', { replace: true });
    } else if (location.pathname === '/invoice/ocr') {
      navigate('/invoice', { replace: true });
    }
  };

  // Generate invoice number
  const generateInvoiceNo = (type: 'sales' | 'purchase') => {
    const prefix = type === 'sales' ? 'INV' : 'PUR';
    const saved = localStorage.getItem('savedInvoices');
    let next = 1;
    if (saved) {
      try {
        const rawInvoices = JSON.parse(saved) as InvoiceData[];
        const invoices = rawInvoices.filter(inv => {
          if ((inv as any).userId && user?.id && String((inv as any).userId) !== String(user.id)) return false;
          return true;
        });
        const matchingNos = invoices
          .filter(inv => inv.type === type && inv.invoiceNo && inv.invoiceNo.startsWith(`${prefix}-`))
          .map(inv => {
            const parts = inv.invoiceNo.split('-');
            const numStr = parts[parts.length - 1];
            const num = parseInt(numStr, 10);
            return isNaN(num) ? 0 : num;
          });

        if (matchingNos.length > 0) {
          next = Math.max(...matchingNos) + 1;
        }
      } catch (e) {
        console.error(e);
      }
    }
    return `${prefix}-${String(next).padStart(5, '0')}`;
  };

  const classifyTransaction = (sellerGSTIN = currentInvoice.sellerGSTIN, customerGSTIN = currentInvoice.customerGSTIN || ''): 'B2B' | 'B2C' => {
    return sellerGSTIN.trim().length >= 15 && customerGSTIN.trim().length >= 15 ? 'B2B' : 'B2C';
  };

  const getDueReminderDate = (invoiceDate: string, reminderDays: number) => {
    if (!reminderDays) return undefined;
    const reminderDate = new Date(invoiceDate);
    reminderDate.setDate(reminderDate.getDate() + Math.max(reminderDays - 1, 0));
    return reminderDate.toISOString().split('T')[0];
  };

  const getAutomatedCode = (itemName = '', itemCode = '') => {
    const haystack = `${itemName} ${itemCode}`.toLowerCase();
    return Object.entries(HSN_SAC_AUTOMATION).find(([keyword]) => haystack.includes(keyword))?.[1];
  };

  const updateNewItemWithAutomation = (field: 'itemName' | 'itemCode', value: string) => {
    setNewItem(prev => {
      const next = { ...prev, [field]: value };
      const automation = getAutomatedCode(next.itemName, next.itemCode);
      if (automation && !next.hsnCode) {
        next.hsnCode = automation.code;
        next.codeType = automation.codeType;
        next.taxPercent = automation.gstRate;
      }
      return next;
    });
  };

  const downloadJsonFile = (filename: string, data: unknown) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const buildGstPortalJson = (invoice: InvoiceData, rawOcrText = ocrText) => ({
    title: "Invoice Automation GST Export",
    generatedAt: new Date().toISOString(),
    transactionType: invoice.transactionType,
    forms: {
      gstr1: invoice.type === 'sales' ? [{
        invoiceNumber: invoice.invoiceNo,
        invoiceDate: invoice.invoiceDate,
        customerName: invoice.partyName,
        customerGSTIN: invoice.customerGSTIN || null,
        taxableValue: invoice.subtotal,
        taxAmount: invoice.totalTax,
        totalValue: invoice.total,
        items: invoice.items.map(item => ({
          productName: item.itemName,
          codeType: item.codeType,
          hsnSacCode: item.hsnCode,
          quantity: item.quantity,
          taxableValue: item.amount - item.taxAmount,
          taxRate: item.taxPercent,
          taxAmount: item.taxAmount,
          totalValue: item.amount
        }))
      }] : [],
      gstr2b: invoice.type === 'purchase' ? [{
        billNumber: invoice.invoiceNo,
        billDate: invoice.invoiceDate,
        supplierName: invoice.sellerName || invoice.partyName,
        supplierGSTIN: invoice.sellerGSTIN || null,
        totalValue: invoice.total,
        taxAmount: invoice.totalTax
      }] : [],
      gstr3b: {
        outwardTaxableSupply: invoice.type === 'sales' ? invoice.subtotal : 0,
        inwardTaxableSupply: invoice.type === 'purchase' ? invoice.subtotal : 0,
        outputTax: invoice.type === 'sales' ? invoice.totalTax : 0,
        inputTaxCredit: invoice.type === 'purchase' ? invoice.totalTax : 0,
        netTax: invoice.type === 'sales' ? invoice.totalTax : -invoice.totalTax
      }
    },
    ocr: {
      rawText: rawOcrText || "",
      uploadedImagePresent: Boolean(uploadedImage)
    }
  });

  // Invoice state
  const [currentInvoice, setCurrentInvoice] = useState<InvoiceData>({
    type: 'sales',
    saleType: '',
    partyName: '',
    phoneNo: '',
    sellerName: '',
    sellerPhone: '',
    sellerGSTIN: '',
    transactionType: 'B2C',
    invoiceSize: 'A4',
    dueReminderDays: 7,
    eWayBillNo: '',
    invoiceNo: generateInvoiceNo('sales'),
    invoiceDate: new Date().toISOString().split('T')[0],
    stateOfSupply: '',
    businessState: BUSINESS_STATE,
    items: [],
    subtotal: 0,
    totalSgst: 0,
    totalCgst: 0,
    totalIgst: 0,
    totalTax: 0,
    total: 0,
    paid: 0,
    balance: 0,
    paymentMethod: '',
    uploadedBill: null,
    customerEmail: '',
    customerGSTIN: '',
    orderNumber: '',
    salespersonName: '',
    currency: 'INR',
    exchangeRate: 1,
    shippingCharges: 0,
    packagingCharges: 0,
    freightCharges: 0,
    adjustment: 0,
    dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    paymentTerms: 'Due on Receipt',
    sellerEmail: '',
    sellerAddress: '',
    customerAddress: '',
    notes: '',
    termsAndConditions: '',
    status: 'draft'
  });

  // New item form state
  const [newItem, setNewItem] = useState<Partial<InvoiceItem>>({
    inventoryItemId: undefined,
    itemName: '',
    itemCode: '',
    codeType: 'HSN',
    hsnCode: '',
    quantity: 1,
    unit: 'Pcs',
    pricePerUnit: 0,
    priceWithTax: false,
    discountPercent: 0,
    taxPercent: 0
  });
  const [priceTaxMode, setPriceTaxMode] = useState<'without_tax' | 'with_tax'>('without_tax');

  // Track max available quantity for selected inventory item
  const [selectedInventoryMaxQty, setSelectedInventoryMaxQty] = useState<number | null>(null);

  // State for invoice history
  const [invoiceHistory, setInvoiceHistory] = useState<InvoiceData[]>([]);
  const [invoiceToDelete, setInvoiceToDelete] = useState<any | null>(null);
  const [isDeletingInvoice, setIsDeletingInvoice] = useState(false);

  // State for invoice templates theme selection
  const [userTemplates, setUserTemplates] = useState<any[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");

  const activeTemplateConfig = useMemo(() => {
    const active = userTemplates.find((t: any) => t._id === selectedTemplateId || t.id === selectedTemplateId);
    if (active?.config) return active.config;
    
    // Default initialConfig structure from registry
    return TEMPLATE_REGISTRY[0].config;
  }, [userTemplates, selectedTemplateId]);

  const fetchUserTemplates = async () => {
    const standardTemplates = TEMPLATE_REGISTRY.map(t => ({
      _id: t.id,
      name: t.name,
      description: t.description,
      isDefault: !!t.isDefault,
      status: 'active' as const,
      config: t.config
    }));

    try {
      const token = localStorage.getItem("token");
      if (!token) {
        setUserTemplates(standardTemplates);
        setSelectedTemplateId(standardTemplates[0]._id);
        return;
      }
      const res = await fetch(`${API_BASE_URL}/invoice-templates`, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (res.status === 401 || res.status === 400) {
        // Token expired or invalid — fall back to standard built-in templates
        localStorage.removeItem("token");
        setUserTemplates(standardTemplates);
        setSelectedTemplateId(standardTemplates[0]._id);
        return;
      }
      if (res.ok) {
        const result = await res.json();
        const list = result.data || [];
        // Ensure all 10 templates are available by merging any missing standards
        const loadedNames = new Set(list.map((t: any) => (t.name || '').toLowerCase()));
        const missingStandards = standardTemplates.filter(st => !loadedNames.has(st.name.toLowerCase()));
        const merged = [...list, ...missingStandards];

        setUserTemplates(merged);
        const def = merged.find((t: any) => t.isDefault);
        if (def) {
          setSelectedTemplateId(def._id);
          setCurrentInvoice(prev => ({ ...prev, templateId: def._id }));
        } else if (merged.length > 0) {
          setSelectedTemplateId(merged[0]._id);
          setCurrentInvoice(prev => ({ ...prev, templateId: merged[0]._id }));
        }
      } else {
        setUserTemplates(standardTemplates);
        setSelectedTemplateId(standardTemplates[0]._id);
      }
    } catch (err) {
      console.error("Error loading user templates:", err);
      setUserTemplates(standardTemplates);
      setSelectedTemplateId(standardTemplates[0]._id);
    }
  };

  const fetchUserProfile = async () => {
    try {
      const token = localStorage.getItem("token");
      if (!token) return;
      
      const res = await fetch(`${API_BASE_URL}/user`, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setCurrentInvoice(prev => ({
          ...prev,
          sellerName: data.sellerName || prev.sellerName || "",
          sellerPhone: data.sellerPhone || prev.sellerPhone || "",
          sellerEmail: data.sellerEmail || prev.sellerEmail || "",
          sellerGSTIN: data.sellerGSTIN || prev.sellerGSTIN || "",
          businessState: data.sellerState || prev.businessState || "Tamil Nadu",
          sellerAddress: data.sellerAddress || prev.sellerAddress || "",
          bankName: data.bankName || prev.bankName || "",
          accountType: data.accountType || prev.accountType || "Current",
          accountNumber: data.accountNumber || prev.accountNumber || "",
          ifscCode: data.ifscCode || prev.ifscCode || "",
          authorisedSignature: data.authorisedSignature || prev.authorisedSignature || "",
          salespersonName: data.sellerName || prev.salespersonName || ""
        }));
      }
    } catch (err) {
      console.error("Error loading user profile details:", err);
    }
  };

  useEffect(() => {
    fetchUserTemplates();
    fetchUserProfile();
  }, []);

  // State for OCR
  const [ocrText, setOcrText] = useState("");
  const [ocrProgress, setOcrProgress] = useState(0);
  const [isProcessingOcr, setIsProcessingOcr] = useState(false);
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);

  // State for voice dictation
  const [voiceTranscript, setVoiceTranscript] = useState("");
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);

  // Loading states
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedId, setLastSavedId] = useState<string | null>(null);

  // Search state for history
  const [searchTerm, setSearchTerm] = useState("");
  const [historyFilter, setHistoryFilter] = useState<'all' | 'sales' | 'purchase'>('all');

  // Customers list and suggestions
  const [customersList, setCustomersList] = useState<any[]>([]);
  const [customerSearchTerm, setCustomerSearchTerm] = useState("");
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
  const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false);

  // New customer inline form state
  const [newCustomerForm, setNewCustomerForm] = useState({
    name: "",
    email: "",
    phone: "",
    billingAddress: "",
    shippingAddress: "",
    gstin: "",
    placeOfSupply: "",
    paymentTerms: "Due on Receipt"
  });

  // Record Manual Payment State
  const [selectedPaymentInvoiceId, setSelectedPaymentInvoiceId] = useState<string | null>(null);
  const [isRecordPaymentOpen, setIsRecordPaymentOpen] = useState(false);
  const [isPaymentRecorded, setIsPaymentRecorded] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    amount: 0,
    paymentDate: new Date().toISOString().split('T')[0],
    paymentMethod: "cash",
    depositAccount: "Cash/Bank",
    referenceNumber: "",
    notes: ""
  });

  // Inventory stock items state
  const [inventoryItems, setInventoryItems] = useState<InventoryStockItem[]>([]);
  const [inventorySearchTerm, setInventorySearchTerm] = useState("");
  const [isInventoryDropdownOpen, setIsInventoryDropdownOpen] = useState(false);
  const [isLoadingInventory, setIsLoadingInventory] = useState(false);

  // Fetch customers from backend (including registered customers, recent purchase parties, and sales parties)
  const fetchCustomers = async () => {
    try {
      const token = localStorage.getItem("token");
      if (!token) return;
      const headers = { "Authorization": `Bearer ${token}` };

      const [customersRes, purchaseRes, salesRes] = await Promise.allSettled([
        fetch(`${API_BASE_URL}/customers`, { headers }),
        fetch(`${API_BASE_URL}/purchase-invoice/all`, { headers }),
        fetch(`${API_BASE_URL}/invoice/all?limit=100`, { headers })
      ]);

      const map = new Map<string, any>();
      const addOrMerge = (c: any) => {
        const name = (c.name || '').trim();
        if (!name) return;
        const key = name.toLowerCase();
        const existing = map.get(key);
        if (!existing) {
          map.set(key, { ...c, name });
        } else {
          map.set(key, {
            ...existing,
            phone: c.phone || existing.phone || '',
            email: c.email || existing.email || '',
            gstin: c.gstin || existing.gstin || '',
            placeOfSupply: c.placeOfSupply || existing.placeOfSupply || '',
            billingAddress: c.billingAddress || existing.billingAddress || ''
          });
        }
      };

      if (customersRes.status === "fulfilled" && customersRes.value.ok) {
        const data = await customersRes.value.json();
        if (Array.isArray(data)) {
          data.forEach(c => addOrMerge(c));
        }
      }

      if (purchaseRes.status === "fulfilled" && purchaseRes.value.ok) {
        const pData = await purchaseRes.value.json();
        const pInvoices = pData.invoices || [];
        pInvoices.forEach((inv: any) => {
          addOrMerge({
            _id: `purchase-${inv._id || Math.random()}`,
            name: inv.customerName,
            phone: inv.customerPhone || '',
            email: '',
            gstin: inv.customerGstin || '',
            placeOfSupply: inv.stateOfSupply || '',
            billingAddress: ''
          });
        });
      }

      if (salesRes.status === "fulfilled" && salesRes.value.ok) {
        const sData = await salesRes.value.json();
        const sInvoices = sData.invoices || [];
        sInvoices.forEach((inv: any) => {
          addOrMerge({
            _id: `sales-${inv._id || inv.id || Math.random()}`,
            name: inv.partyName || inv.customerName,
            phone: inv.phoneNo || inv.customerPhone || '',
            email: inv.customerEmail || '',
            gstin: inv.customerGSTIN || inv.gstin || '',
            placeOfSupply: inv.stateOfSupply || '',
            billingAddress: inv.customerAddress || ''
          });
        });
      }

      setCustomersList(Array.from(map.values()));
    } catch (error) {
      console.error("Error fetching customers:", error);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, []);

  // Handle click outside to close customer dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (customerDropdownRef.current && !customerDropdownRef.current.contains(event.target as Node)) {
        setIsCustomerDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Inline Customer Create
  const handleCreateCustomer = async () => {
    const cleanName = newCustomerForm.name.trim();
    if (!cleanName) {
      toast.error("Customer name is required");
      return;
    }
    try {
      const token = localStorage.getItem("token");
      const customerPayload = {
        name: cleanName,
        email: newCustomerForm.email.trim(),
        phone: newCustomerForm.phone.trim(),
        gstin: newCustomerForm.gstin.trim().toUpperCase(),
        billingAddress: newCustomerForm.billingAddress.trim(),
        placeOfSupply: newCustomerForm.placeOfSupply || ""
      };

      const res = await fetch(`${API_BASE_URL}/customers`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(customerPayload)
      });

      let createdCustomer: any = {
        _id: `cust_${Date.now()}`,
        name: customerPayload.name,
        email: customerPayload.email,
        phone: customerPayload.phone,
        gstin: customerPayload.gstin,
        billingAddress: customerPayload.billingAddress,
        placeOfSupply: customerPayload.placeOfSupply
      };

      if (res.ok) {
        const data = await res.json();
        if (data.customer) {
          createdCustomer = {
            ...createdCustomer,
            ...data.customer,
            _id: data.customer._id || createdCustomer._id
          };
        }
        toast.success("Customer created successfully!");
      } else {
        toast.success("Customer added!");
      }

      const isB2B = Boolean(createdCustomer.gstin && createdCustomer.gstin.trim());
      setCurrentInvoice(prev => ({
        ...prev,
        partyName: createdCustomer.name,
        phoneNo: createdCustomer.phone || prev.phoneNo,
        customerEmail: createdCustomer.email || prev.customerEmail,
        customerGSTIN: createdCustomer.gstin || prev.customerGSTIN,
        customerAddress: createdCustomer.billingAddress || prev.customerAddress,
        transactionType: isB2B ? 'B2B' : 'B2C'
      }));

      setCustomersList(prev => {
        const filtered = prev.filter(c => c.name.toLowerCase() !== createdCustomer.name.toLowerCase());
        return [createdCustomer, ...filtered];
      });

      setNewCustomerForm({
        name: "",
        email: "",
        phone: "",
        billingAddress: "",
        shippingAddress: "",
        gstin: "",
        placeOfSupply: "",
        paymentTerms: "Due on Receipt"
      });
      setIsAddCustomerOpen(false);
      fetchCustomers();
    } catch (error) {
      console.error("Error creating customer:", error);
      const fallbackCustomer = {
        _id: `cust_${Date.now()}`,
        name: cleanName,
        email: newCustomerForm.email.trim(),
        phone: newCustomerForm.phone.trim(),
        gstin: newCustomerForm.gstin.trim().toUpperCase(),
        billingAddress: newCustomerForm.billingAddress.trim(),
      };
      const isB2B = Boolean(fallbackCustomer.gstin);
      setCurrentInvoice(prev => ({
        ...prev,
        partyName: fallbackCustomer.name,
        phoneNo: fallbackCustomer.phone || prev.phoneNo,
        customerEmail: fallbackCustomer.email || prev.customerEmail,
        customerGSTIN: fallbackCustomer.gstin || prev.customerGSTIN,
        customerAddress: fallbackCustomer.billingAddress || prev.customerAddress,
        transactionType: isB2B ? 'B2B' : 'B2C'
      }));
      setCustomersList(prev => [fallbackCustomer, ...prev]);
      setIsAddCustomerOpen(false);
      toast.success("Customer added!");
    }
  };

  // Record Manual Payment
  const handleRecordPaymentSubmit = async () => {
    const isPayingFromHistory = Boolean(selectedPaymentInvoiceId);
    const targetId = isPayingFromHistory ? selectedPaymentInvoiceId : null;
    const isCredit = paymentForm.paymentMethod === 'credit';

    // Locate target invoice from invoiceHistory ONLY if paying from history
    const targetInvoice = isPayingFromHistory ? invoiceHistory.find((inv: any) =>
      targetId && (
        String(inv.id) === String(targetId) ||
        String(inv._id) === String(targetId) ||
        inv.invoiceNo === targetId
      )
    ) : null;

    const prevPaid = isPayingFromHistory
      ? Number(targetInvoice?.paid ?? targetInvoice?.amountPaid ?? 0)
      : Number(currentInvoice.paid || 0);

    const grandTotal = isPayingFromHistory
      ? Number(targetInvoice?.total ?? targetInvoice?.grandTotal ?? 0)
      : Number(currentInvoice.total || 0);

    const currentBalance = isPayingFromHistory
      ? (targetInvoice ? Number(targetInvoice.balance ?? targetInvoice.balanceDue ?? Math.max(0, grandTotal - prevPaid)) : 0)
      : Math.max(0, grandTotal - prevPaid);

    // Validation
    const enteredAmount = isNaN(paymentForm.amount) ? 0 : Number(paymentForm.amount);

    if (enteredAmount < 0) {
      toast.error("Payment amount cannot be negative.");
      return;
    }

    if (!isCredit && enteredAmount <= 0) {
      toast.error("Please enter a valid payment amount greater than zero.");
      return;
    }

    const maxAllowed = isPayingFromHistory ? currentBalance : grandTotal;
    if (enteredAmount > maxAllowed + 0.01) {
      toast.error(
        isPayingFromHistory
          ? `Payment amount (₹${enteredAmount.toFixed(2)}) cannot exceed remaining balance (₹${currentBalance.toFixed(2)}).`
          : `Payment amount (₹${enteredAmount.toFixed(2)}) cannot exceed invoice total (₹${grandTotal.toFixed(2)}).`
      );
      return;
    }

    // If pure credit (credit method with 0 amount or full default prefill), actual paid is 0.
    // If credit with a partial amount > 0 (down payment on credit sale), actual paid is that amount!
    const isFullPrefill = enteredAmount === grandTotal || (isPayingFromHistory && enteredAmount === currentBalance);
    const actualAmount = (isCredit && (enteredAmount === 0 || isFullPrefill)) ? 0 : Math.max(0, enteredAmount);

    let updatedInvoiceData: any = null;

    if (isPayingFromHistory && targetId) {
      const isPurchase = Boolean(
        targetInvoice?.type === 'purchase' ||
        String(targetId).startsWith('PUR') ||
        String(targetInvoice?.invoiceNo || '').startsWith('PUR')
      );
      const endpoint = isPurchase ? `${API_BASE_URL}/purchase-invoice` : `${API_BASE_URL}/invoice`;

      try {
        const token = localStorage.getItem("token");
        const res = await fetch(`${endpoint}/${encodeURIComponent(targetId)}/payment`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({
            amount: actualAmount,
            paymentMethod: paymentForm.paymentMethod,
            paymentDate: paymentForm.paymentDate,
            depositAccount: paymentForm.depositAccount,
            referenceNumber: paymentForm.referenceNumber,
            notes: paymentForm.notes,
            idempotencyKey: `pay_${targetId}_${Date.now()}`,
            isCredit: isCredit && actualAmount === 0
          })
        });

        if (res.ok) {
          const data = await res.json();
          updatedInvoiceData = data.invoice;
        } else {
          console.warn("Backend payment route warning");
        }
      } catch (error) {
        console.warn("Error submitting payment to API:", error);
      }
    }

    // Calculate new paid & balance amounts
    let newPaid: number;
    let newBalance: number;

    if (isCredit && actualAmount === 0) {
      newPaid = 0;
      newBalance = grandTotal;
    } else if (isPayingFromHistory) {
      if (updatedInvoiceData) {
        newPaid = Math.min(grandTotal, Number(updatedInvoiceData.amountPaid ?? updatedInvoiceData.paid ?? (prevPaid + actualAmount)));
        newBalance = Math.max(0, Number(updatedInvoiceData.balanceDue ?? updatedInvoiceData.balance ?? (grandTotal - newPaid)));
      } else {
        newPaid = Math.min(grandTotal, Math.round((prevPaid + actualAmount) * 100) / 100);
        newBalance = Math.max(0, Math.round((grandTotal - newPaid) * 100) / 100);
      }
    } else {
      newPaid = Math.min(grandTotal, actualAmount);
      newBalance = Math.max(0, Math.round((grandTotal - newPaid) * 100) / 100);
    }

    const newPaymentStatus = isCredit && newPaid === 0 ? 'pending' : (newBalance <= 0 && grandTotal > 0 ? 'paid' : (newPaid > 0 ? 'partial' : 'pending'));
    const newStatus = isCredit && newPaid === 0 ? 'sent' : (newBalance <= 0 && grandTotal > 0 ? 'paid' : 'sent');

    // 1. Update localStorage ('savedInvoices') if paying from history
    if (isPayingFromHistory && targetId) {
      const savedList = JSON.parse(localStorage.getItem('savedInvoices') || '[]');
      const idx = savedList.findIndex((inv: any) =>
        targetId && (
          String(inv.id) === String(targetId) ||
          String(inv._id) === String(targetId) ||
          inv.invoiceNo === targetId ||
          (targetInvoice && inv.invoiceNo === targetInvoice.invoiceNo)
        )
      );

      if (idx !== -1) {
        savedList[idx].paid = newPaid;
        savedList[idx].amountPaid = newPaid;
        savedList[idx].balance = newBalance;
        savedList[idx].balanceDue = newBalance;
        savedList[idx].paymentStatus = newPaymentStatus;
        savedList[idx].paymentMethod = paymentForm.paymentMethod;
        savedList[idx].saleType = paymentForm.paymentMethod;
        savedList[idx].status = isCredit && newPaid === 0 ? (savedList[idx].status || 'sent') : newStatus;
        savedList[idx].isCredit = isCredit && newPaid === 0;
        localStorage.setItem('savedInvoices', JSON.stringify(savedList));
      }

      // 2. Update state ('invoiceHistory')
      setInvoiceHistory(prevList => prevList.map((inv: any) => {
        const isMatch = targetId && (
          String(inv.id) === String(targetId) ||
          String(inv._id) === String(targetId) ||
          inv.invoiceNo === targetId ||
          (targetInvoice && inv.invoiceNo === targetInvoice.invoiceNo)
        );
        if (!isMatch) return inv;
        return {
          ...inv,
          paid: newPaid,
          amountPaid: newPaid,
          balance: newBalance,
          balanceDue: newBalance,
          paymentStatus: newPaymentStatus as any,
          paymentMethod: paymentForm.paymentMethod,
          saleType: paymentForm.paymentMethod as any,
          status: isCredit && newPaid === 0 ? (inv.status || 'sent') : newStatus as any,
          isCredit: isCredit && newPaid === 0
        };
      }));
    }

    // 3. If paying for active invoice in editor, update currentInvoice
    if (!isPayingFromHistory) {
      setCurrentInvoice(prev => {
        let newDueDate = prev.dueDate;
        if (isCredit && (!newDueDate || !newDueDate.trim())) {
          const d = prev.invoiceDate ? new Date(prev.invoiceDate) : new Date();
          d.setDate(d.getDate() + 15);
          newDueDate = d.toISOString().split('T')[0];
        }
        return {
          ...prev,
          paid: newPaid,
          amountPaid: newPaid,
          balance: newBalance,
          balanceDue: newBalance,
          paymentStatus: newPaymentStatus as any,
          paymentMethod: paymentForm.paymentMethod,
          saleType: paymentForm.paymentMethod,
          dueDate: newDueDate,
          status: isCredit && newPaid === 0 ? 'sent' : newStatus as any
        };
      });
      setIsPaymentRecorded(true);
    }

    const msg = isPayingFromHistory
      ? (newPaid === 0
          ? `Invoice #${targetInvoice?.invoiceNo || targetId} updated as Credit (Unpaid)! Auto-saved.`
          : (newBalance <= 0
              ? `Payment of ₹${actualAmount.toFixed(2)} recorded & saved! Invoice #${targetInvoice?.invoiceNo || targetId} is now FULLY PAID.`
              : `Payment of ₹${actualAmount.toFixed(2)} recorded & saved! Total Paid: ₹${newPaid.toFixed(2)}, Remaining Due: ₹${newBalance.toFixed(2)}.`))
      : (newPaid === 0
          ? "Recorded as credit (unpaid). You can now click Save Invoice."
          : `Payment of ₹${newPaid.toFixed(2)} recorded! You can now click Save Invoice.`);

    toast.success(msg);
    setIsRecordPaymentOpen(false);
    setSelectedPaymentInvoiceId(null);
  };

  // Cancel / Reverse Invoice
  const handleCancelInvoice = async () => {
    if (!lastSavedId) {
      toast.error("Please save the invoice first.");
      return;
    }
    if (!confirm("Are you sure you want to cancel this invoice? This will reverse all ledger entries and restore stock!")) {
      return;
    }

    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${API_BASE_URL}/invoice/${lastSavedId}/cancel`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`
        }
      });

      if (res.ok) {
        const data = await res.json();
        toast.success("Invoice cancelled and reversed successfully!");
        const updated = data.invoice;
        setCurrentInvoice(prev => ({
          ...prev,
          status: updated.status,
          paymentStatus: updated.paymentStatus,
          paid: updated.amountPaid,
          balance: updated.balanceDue
        }));
        
        // Refresh local history
        const savedList = JSON.parse(localStorage.getItem('savedInvoices') || '[]');
        const idx = savedList.findIndex((inv: any) => inv.id === lastSavedId);
        if (idx !== -1) {
          savedList[idx].paid = updated.amountPaid;
          savedList[idx].balance = updated.balanceDue;
          savedList[idx].status = updated.status;
          localStorage.setItem('savedInvoices', JSON.stringify(savedList));
          setInvoiceHistory(savedList);
        }
      } else {
        const err = await res.json();
        toast.error(err.message || "Failed to cancel invoice");
      }
    } catch (error) {
      console.error("Error cancelling invoice:", error);
      toast.error("Error cancelling invoice");
    }
  };

  // Fetch inventory items on mount
  useEffect(() => {
    const fetchInventory = async () => {
      setIsLoadingInventory(true);
      try {
        const token = localStorage.getItem("token");
        const res = await fetch(`${API_BASE_URL}/inventory/all`, {
          headers: {
            "Authorization": `Bearer ${token}`
          }
        });
        if (res.ok) {
          const data = await res.json();
          // Filter only items with quantity > 0 (in stock)
          const inStockItems = data.filter((item: InventoryStockItem) => item.quantity > 0);
          setInventoryItems(inStockItems);
        }
      } catch (error) {
        console.error("Error fetching inventory:", error);
      } finally {
        setIsLoadingInventory(false);
      }
    };
    fetchInventory();
  }, []);

  // Load saved invoices from localStorage and backend on mount
  useEffect(() => {
    const loadInvoices = async () => {
      let mergedInvoices: InvoiceData[] = [];

      // Load from localStorage
      const saved = localStorage.getItem('savedInvoices');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          mergedInvoices = parsed.filter((inv: any) => {
            if (inv.type === 'purchase') return false;
            return true;
          });
        } catch (e) {
          console.error(e);
        }
      }

      // Load from backend
      try {
        const token = localStorage.getItem("token");
        const salesRes = await fetch(`${API_BASE_URL}/invoice/all?limit=100`, { headers: { "Authorization": `Bearer ${token}` } }).catch(() => null);

        let backendInvoices: any[] = [];

        if (salesRes && salesRes.ok) {
          const salesData = await salesRes.json();
          if (salesData.invoices && Array.isArray(salesData.invoices)) {
            const mappedSales = salesData.invoices.map((inv: any) => ({
              ...inv,
              id: inv._id || inv.id,
              type: 'sales',
              saleType: inv.paymentMethod || inv.saleType || 'cash',
              invoiceNo: inv.invoiceNumber || inv.invoiceNo || '',
              invoiceDate: inv.invoiceDate || new Date().toISOString().split('T')[0],
              dueDate: inv.dueDate || '',
              paymentTerms: inv.paymentTerms || 'Due on Receipt',
              orderNumber: inv.orderNumber || '',
              salespersonName: inv.salespersonName || '',
              currency: inv.currency || 'INR',
              exchangeRate: inv.exchangeRate || 1,
              partyName: inv.customerName || inv.partyName || '',
              phoneNo: inv.customerPhone || inv.phoneNo || '',
              customerEmail: inv.customerEmail || '',
              customerGSTIN: inv.customerGSTIN || inv.gstin || '',
              customerAddress: inv.customerAddress || '',
              sellerName: inv.businessName || inv.sellerName || COMPANY_NAME,
              sellerEmail: inv.businessEmail || inv.sellerEmail || COMPANY_EMAIL,
              sellerPhone: inv.businessPhone || inv.sellerPhone || COMPANY_PHONE,
              sellerGSTIN: inv.businessGSTIN || inv.sellerGSTIN || COMPANY_GSTIN,
              sellerAddress: inv.businessAddress || inv.sellerAddress || COMPANY_ADDRESS,
              transactionType: inv.transactionType || 'B2C',
              invoiceSize: inv.invoiceSize || 'A4',
              dueReminderDays: inv.dueReminderDays || 0,
              eWayBillNo: inv.eWayBillNo || '',
              stateOfSupply: inv.stateOfSupply || 'Tamil Nadu',
              businessState: inv.businessState || 'Tamil Nadu',
              items: inv.items ? inv.items.map((item: any) => ({
                id: item.id || `item-${Date.now()}-${Math.random()}`,
                itemName: item.productName || item.itemName || '',
                itemCode: item.codeType === 'HSN' ? (item.hsnCode || '') : (item.sacCode || item.itemCode || ''),
                codeType: item.codeType || 'HSN',
                hsnCode: item.hsnCode || item.sacCode || '',
                quantity: Number(item.quantity) || 1,
                unit: item.unit || 'Pcs',
                pricePerUnit: Number(item.unitPrice ?? item.pricePerUnit ?? 0),
                priceWithTax: Boolean(item.priceWithTax),
                discountPercent: Number(item.discountPercent || 0),
                discountAmount: Number(item.discount ?? item.discountAmount ?? 0),
                taxPercent: Number(item.taxRate ?? item.taxPercent ?? 0),
                taxAmount: Number(item.taxAmount || 0),
                sgstRate: Number(item.sgstRate || 0),
                sgstAmount: Number(item.sgstAmount || 0),
                cgstRate: Number(item.cgstRate || 0),
                cgstAmount: Number(item.cgstAmount || 0),
                igstRate: Number(item.igstRate || 0),
                igstAmount: Number(item.igstAmount || 0),
                amount: Number(item.total ?? item.amount ?? 0)
              })) : [],
              shippingCharges: Number(inv.shippingCharges || 0),
              packagingCharges: Number(inv.packagingCharges || 0),
              freightCharges: Number(inv.freightCharges || 0),
              adjustment: Number(inv.adjustment || 0),
              subtotal: Number(inv.subtotal || 0),
              totalTax: Number(inv.taxAmount ?? inv.totalTax ?? 0),
              totalSgst: Number(inv.sgst ?? inv.totalSgst ?? 0),
              totalCgst: Number(inv.cgst ?? inv.totalCgst ?? 0),
              totalIgst: Number(inv.igst ?? inv.totalIgst ?? 0),
              total: Number(inv.grandTotal ?? inv.total ?? 0),
              paid: Number(inv.amountPaid ?? inv.paid ?? 0),
              balance: Number(inv.balanceDue ?? inv.balance ?? 0),
              status: inv.status || 'draft',
              paymentStatus: inv.paymentStatus || 'pending',
              notes: inv.notes || '',
              termsAndConditions: inv.termsAndConditions || ''
            }));
            backendInvoices.push(...mappedSales);
          }
        }

        // Merge and de-duplicate by invoiceNo & id, prioritizing authoritative backend values
        backendInvoices.forEach((bInv: any) => {
          const matchIdx = mergedInvoices.findIndex((inv: any) =>
            (inv.invoiceNo && bInv.invoiceNo && inv.invoiceNo === bInv.invoiceNo) ||
            (inv.id && bInv.id && String(inv.id) === String(bInv.id)) ||
            ((inv as any)._id && bInv._id && String((inv as any)._id) === String(bInv._id))
          );

          if (matchIdx !== -1) {
            mergedInvoices[matchIdx] = {
              ...mergedInvoices[matchIdx],
              paid: bInv.paid,
              amountPaid: bInv.paid,
              balance: bInv.balance,
              balanceDue: bInv.balance,
              paymentStatus: bInv.paymentStatus,
              status: bInv.status,
              id: bInv.id || mergedInvoices[matchIdx].id,
              _id: bInv._id || (mergedInvoices[matchIdx] as any)._id
            };
          } else {
            mergedInvoices.push(bInv);
          }
        });

        try {
          localStorage.setItem('savedInvoices', JSON.stringify(mergedInvoices));
        } catch (e) {
          console.warn("Could not save merged invoices to localStorage", e);
        }
      } catch (err) {
        console.warn("Failed to fetch backend invoices:", err);
      }

      setInvoiceHistory(mergedInvoices);

      // Merge recent parties from invoice history into customers list
      setCustomersList(prev => {
        const map = new Map<string, any>();
        prev.forEach(c => map.set((c.name || '').trim().toLowerCase(), c));
        mergedInvoices.forEach(inv => {
          const name = (inv.partyName || inv.customerName || '').trim();
          if (!name) return;
          const key = name.toLowerCase();
          const existing = map.get(key);
          if (!existing) {
            map.set(key, {
              _id: `inv-${inv.id || inv._id || Math.random()}`,
              name,
              phone: inv.phoneNo || inv.customerPhone || '',
              email: inv.customerEmail || '',
              gstin: inv.customerGSTIN || inv.gstin || '',
              placeOfSupply: inv.stateOfSupply || '',
              billingAddress: inv.customerAddress || ''
            });
          } else {
            map.set(key, {
              ...existing,
              phone: inv.phoneNo || inv.customerPhone || existing.phone || '',
              email: inv.customerEmail || existing.email || '',
              gstin: inv.customerGSTIN || inv.gstin || existing.gstin || '',
              placeOfSupply: inv.stateOfSupply || existing.placeOfSupply || '',
              billingAddress: inv.customerAddress || existing.billingAddress || ''
            });
          }
        });
        return Array.from(map.values());
      });

      // Recalculate invoice number dynamically based on maximum sequence number
      const prefix = invoiceType === 'sales' ? 'INV' : 'PUR';
      const matchingNos = mergedInvoices
        .filter(inv => inv.type === invoiceType && inv.invoiceNo && inv.invoiceNo.startsWith(`${prefix}-`))
        .map(inv => {
          const parts = inv.invoiceNo.split('-');
          const numStr = parts[parts.length - 1];
          const num = parseInt(numStr, 10);
          return isNaN(num) ? 0 : num;
        });

      let next = 1;
      if (matchingNos.length > 0) {
        next = Math.max(...matchingNos) + 1;
      }

      const newNo = `${prefix}-${String(next).padStart(5, '0')}`;
      setCurrentInvoice(prev => {
        // Do not overwrite if user has started editing or loaded a draft or has lastSavedId
        if (lastSavedId || prev.items.length > 0 || prev.partyName || prev.notes || prev.termsAndConditions) return prev;
        return {
          ...prev,
          invoiceNo: prev.invoiceNo && prev.invoiceNo.startsWith(prefix) ? prev.invoiceNo : newNo
        };
      });
    };

    loadInvoices();
  }, [invoiceType]);


  // Close inventory dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (inventoryDropdownRef.current && !inventoryDropdownRef.current.contains(event.target as Node)) {
        setIsInventoryDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Switch between Sales and Purchase
  const handleInvoiceTypeChange = (type: 'sales' | 'purchase') => {
    setLastSavedId(null);
    setInvoiceType(type);
    setCurrentInvoice(prev => ({
      ...prev,
      type: type,
      invoiceNo: generateInvoiceNo(type),
      items: [],
      subtotal: 0,
      totalSgst: 0,
      totalCgst: 0,
      totalIgst: 0,
      totalTax: 0,
      total: 0,
      paid: 0,
      balance: 0
    }));
  };

  // Check if inter-state transaction
  const isInterStateTransaction = (customerState?: string, businessState?: string): boolean => {
    const cState = customerState !== undefined ? customerState : currentInvoice.stateOfSupply;
    const bState = businessState !== undefined ? businessState : (currentInvoice.businessState || BUSINESS_STATE);
    return determineIsInterState(cState, bState);
  };

  // Calculate item amounts with GST breakdown using centralized calculation rules
  const calculateItemAmounts = (item: Partial<InvoiceItem>, forceInterState?: boolean): Partial<InvoiceItem> => {
    const isInterState = forceInterState !== undefined ? forceInterState : isInterStateTransaction();
    return calculateLineItem(item as any, isInterState) as any;
  };

  // Calculate invoice totals from items using centralized calculation rules
  const calculateInvoiceTotals = (
    items: InvoiceItem[],
    shipping = currentInvoice.shippingCharges || 0,
    packaging = currentInvoice.packagingCharges || 0,
    freight = currentInvoice.freightCharges || 0,
    adjustment = currentInvoice.adjustment || 0,
    placeOfSupply = currentInvoice.stateOfSupply,
    sellerState = currentInvoice.businessState || BUSINESS_STATE
  ) => {
    const res = calcInvoiceTotals({
      items: items as any,
      placeOfSupply,
      sellerState,
      shippingCharges: shipping,
      packagingCharges: packaging,
      freightCharges: freight,
      adjustment
    });

    return {
      subtotal: res.subtotal,
      totalSgst: res.sgst,
      totalCgst: res.cgst,
      totalIgst: res.igst,
      totalTax: res.taxAmount,
      total: res.grandTotal
    };
  };

  // Refresh inventory items
  const refreshInventory = async () => {
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${API_BASE_URL}/inventory/all`, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        const inStockItems = data.filter((item: InventoryStockItem) => item.quantity > 0);
        setInventoryItems(inStockItems);
      }
    } catch (error) {
      console.error("Error refreshing inventory:", error);
    }
  };

  const deleteInventoryItem = async (e: React.MouseEvent, itemId: string) => {
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to delete this item from inventory?")) return;
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${API_BASE_URL}/inventory/${itemId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (res.ok) {
        toast.success("Item deleted from inventory");
        refreshInventory();
      } else {
        const error = await res.json();
        toast.error(error.message || "Failed to delete item");
      }
    } catch (error) {
      console.error("Error deleting item:", error);
      toast.error("Error deleting item from inventory");
    }
  };

  // Add item to invoice
  const addItemToInvoice = async () => {
    if (!newItem.itemName || !newItem.pricePerUnit) {
      toast.error("Please enter item name and price");
      return;
    }

    // Check if state is selected for GST calculation
    if (!currentInvoice.stateOfSupply) {
      toast.error("Please select State of Supply for GST calculation");
      return;
    }

    const quantity = newItem.quantity || 1;

    // If item is from inventory, check available stock
    if (newItem.inventoryItemId) {
      if (selectedInventoryMaxQty !== null && quantity > selectedInventoryMaxQty) {
        toast.error(`Insufficient stock! Only ${selectedInventoryMaxQty} available.`);
        return;
      }
    }

    const calculatedItem = calculateItemAmounts(newItem);
    const item: InvoiceItem = {
      id: `item-${Date.now()}`,
      inventoryItemId: newItem.inventoryItemId,
      itemName: newItem.itemName || '',
      itemCode: newItem.itemCode || '',
      codeType: newItem.codeType || 'HSN',
      hsnCode: newItem.hsnCode || '',
      quantity: quantity,
      unit: newItem.unit || 'Pcs',
      pricePerUnit: newItem.pricePerUnit || 0,
      priceWithTax: newItem.priceWithTax || false,
      discountPercent: newItem.discountPercent || 0,
      discountAmount: calculatedItem.discountAmount || 0,
      taxPercent: priceTaxMode === 'without_tax' ? 0 : (newItem.taxPercent || 0),
      taxAmount: calculatedItem.taxAmount || 0,
      sgstRate: calculatedItem.sgstRate || 0,
      sgstAmount: calculatedItem.sgstAmount || 0,
      cgstRate: calculatedItem.cgstRate || 0,
      cgstAmount: calculatedItem.cgstAmount || 0,
      igstRate: calculatedItem.igstRate || 0,
      igstAmount: calculatedItem.igstAmount || 0,
      isInterState: calculatedItem.isInterState || false,
      amount: calculatedItem.amount || 0,
      stockReserved: false
    };

    const updatedItems = [...currentInvoice.items, item];
    const totals = calculateInvoiceTotals(
      updatedItems,
      currentInvoice.shippingCharges,
      currentInvoice.packagingCharges,
      currentInvoice.freightCharges,
      currentInvoice.adjustment
    );

    setCurrentInvoice(prev => {
      const paidVal = prev.paid > 0 ? Math.min(totals.total, prev.paid) : 0;
      const balanceVal = Math.max(0, Math.round((totals.total - paidVal) * 100) / 100);
      const pStatus = balanceVal <= 0 && totals.total > 0 ? 'paid' : (paidVal > 0 ? 'partial' : 'pending');
      return {
        ...prev,
        items: updatedItems,
        ...totals,
        paid: paidVal,
        balance: balanceVal,
        paymentStatus: pStatus
      };
    });

    setIsPaymentRecorded(false);
    // Reset new item form
    setNewItem({
      inventoryItemId: undefined,
      itemName: '',
      itemCode: '',
      codeType: 'HSN',
      hsnCode: '',
      quantity: 1,
      unit: 'Pcs',
      pricePerUnit: 0,
      priceWithTax: false,
      discountPercent: 0,
      taxPercent: 0
    });
    setPriceTaxMode('without_tax');
    setSelectedInventoryMaxQty(null);

    toast.success("Item added to invoice");
  };

  const resetItemForm = () => {
    setNewItem({
      inventoryItemId: undefined,
      itemName: '',
      itemCode: '',
      codeType: 'HSN',
      hsnCode: '',
      quantity: 1,
      unit: 'Pcs',
      pricePerUnit: 0,
      priceWithTax: false,
      discountPercent: 0,
      taxPercent: 0
    });
    setPriceTaxMode('without_tax');
    setSelectedInventoryMaxQty(null);
    toast.info("Item form cleared");
  };

  // Select inventory item and auto-populate form
  const selectInventoryItem = (inventoryItem: InventoryStockItem) => {
    setNewItem({
      inventoryItemId: inventoryItem._id,
      itemName: inventoryItem.itemName,
      itemCode: inventoryItem.sku,
      codeType: 'HSN',
      hsnCode: inventoryItem.hsnCode || '',
      quantity: 1,
      unit: inventoryItem.unit || 'Pcs',
      pricePerUnit: inventoryItem.price,
      priceWithTax: false,
      discountPercent: 0,
      taxPercent: priceTaxMode === 'without_tax' ? 0 : (inventoryItem.gstRate || 18)
    });
    setSelectedInventoryMaxQty(inventoryItem.quantity);
    setInventorySearchTerm("");
    setIsInventoryDropdownOpen(false);
    toast.success(`Selected: ${inventoryItem.itemName} (${inventoryItem.quantity} in stock)`);
  };

  // Filter inventory items based on search
  const filteredInventoryItems = inventoryItems.filter(item =>
    item.itemName.toLowerCase().includes(inventorySearchTerm.toLowerCase()) ||
    item.sku.toLowerCase().includes(inventorySearchTerm.toLowerCase()) ||
    item.category.toLowerCase().includes(inventorySearchTerm.toLowerCase())
  );

  // Remove item from invoice
  const removeItem = (itemId: string) => {
    const updatedItems = currentInvoice.items.filter(i => i.id !== itemId);
    const totals = calculateInvoiceTotals(
      updatedItems,
      currentInvoice.shippingCharges,
      currentInvoice.packagingCharges,
      currentInvoice.freightCharges,
      currentInvoice.adjustment
    );

    setCurrentInvoice(prev => {
      const paidVal = prev.paid > 0 ? Math.min(totals.total, prev.paid) : 0;
      const balanceVal = Math.max(0, Math.round((totals.total - paidVal) * 100) / 100);
      const pStatus = balanceVal <= 0 && totals.total > 0 ? 'paid' : (paidVal > 0 ? 'partial' : 'pending');
      return {
        ...prev,
        items: updatedItems,
        ...totals,
        paid: paidVal,
        balance: balanceVal,
        paymentStatus: pStatus
      };
    });
    setIsPaymentRecorded(false);
  };

  // Update paid amount
  const updatePaidAmount = (paid: number) => {
    setCurrentInvoice(prev => ({
      ...prev,
      paid: paid,
      balance: prev.total - paid
    }));
  };

  // Handle file upload for purchase bill
  const handleBillUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setCurrentInvoice(prev => ({
          ...prev,
          uploadedBill: event.target?.result as string
        }));
        toast.success("Bill uploaded successfully");
      };
      reader.readAsDataURL(file);
    }
  };

  // Save invoice (Draft or Sent/Final)
  const saveInvoice = async (statusOverride?: 'draft' | 'sent') => {
    const isDraftSave = statusOverride === 'draft';

    if (!isDraftSave && currentInvoice.items.length === 0) {
      toast.error("Please add at least one item to finalise the invoice.");
      return null;
    }

    if (!currentInvoice.partyName?.trim() && currentInvoice.items.length === 0) {
      toast.error(`Please enter ${currentInvoice.type === 'sales' ? 'customer' : 'party'} name or add an item to save draft.`);
      return null;
    }

    // Credit Payment Method: Mandatory Due Date Validation
    if (!isDraftSave && currentInvoice.saleType?.toLowerCase() === 'credit') {
      if (!currentInvoice.dueDate || !currentInvoice.dueDate.trim()) {
        toast.error("Please select a valid Due Date for Credit invoice.");
        return null;
      }
    }


    const isCreditSale = String(currentInvoice.saleType || currentInvoice.paymentMethod || '').toLowerCase() === 'credit';

    if (statusOverride !== 'draft' && !isPaymentRecorded && !lastSavedId && !isCreditSale) {
      toast.error("Please record payment before saving invoice.");
      setSelectedPaymentInvoiceId(null);
      setPaymentForm(prev => ({
        ...prev,
        amount: currentInvoice.balance > 0 ? currentInvoice.balance : (currentInvoice.paid > 0 ? currentInvoice.paid : currentInvoice.total),
        paymentMethod: (currentInvoice.saleType || currentInvoice.paymentMethod || 'cash').toLowerCase()
      }));
      setIsRecordPaymentOpen(true);
      return null;
    }

    setIsSaving(true);

    try {
      const effectivePaid = isCreditSale && (Number(currentInvoice.paid) === Number(currentInvoice.total))
        ? 0
        : Math.min(currentInvoice.total || 0, Math.max(0, Number(currentInvoice.paid) || 0));
      const effectiveBalance = isCreditSale && effectivePaid === 0
        ? (currentInvoice.total || 0)
        : Math.max(0, Math.round(((currentInvoice.total || 0) - effectivePaid) * 100) / 100);
      const effectivePaymentStatus = isCreditSale && effectivePaid === 0
        ? 'pending'
        : (effectiveBalance <= 0 && (currentInvoice.total || 0) > 0 ? 'paid' : (effectivePaid > 0 ? 'partial' : 'pending'));
      const statusValue = statusOverride || (isCreditSale && effectivePaid === 0 ? 'sent' : (effectiveBalance <= 0 && (currentInvoice.total || 0) > 0 ? 'paid' : (effectivePaid > 0 ? 'partial' : 'sent')));
      const dueReminderDate = getDueReminderDate(currentInvoice.invoiceDate, currentInvoice.dueReminderDays);

      const backendData = {
        invoiceNumber: currentInvoice.invoiceNo,
        invoiceDate: currentInvoice.invoiceDate,
        dueDate: currentInvoice.dueDate || new Date(new Date(currentInvoice.invoiceDate).getTime() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        paymentTerms: currentInvoice.paymentTerms || 'Due on Receipt',
        orderNumber: currentInvoice.orderNumber || '',
        salespersonName: currentInvoice.salespersonName || '',
        currency: currentInvoice.currency || 'INR',
        exchangeRate: currentInvoice.exchangeRate || 1,
        customerName: currentInvoice.partyName?.trim() || "Cash Customer",
        customerEmail: currentInvoice.customerEmail || `customer@finsmart.in`,
        customerPhone: currentInvoice.phoneNo,
        customerGSTIN: currentInvoice.customerGSTIN,
        customerAddress: currentInvoice.customerAddress || '',
        businessName: currentInvoice.sellerName?.trim() || COMPANY_NAME,
        businessEmail: currentInvoice.sellerEmail || COMPANY_EMAIL,
        businessPhone: currentInvoice.sellerPhone,
        businessGSTIN: currentInvoice.sellerGSTIN,
        businessAddress: currentInvoice.sellerAddress || '',
        bankName: currentInvoice.bankName || '',
        accountType: currentInvoice.accountType || 'Current',
        accountNumber: currentInvoice.accountNumber || '',
        ifscCode: currentInvoice.ifscCode || '',
        authorisedSignature: currentInvoice.authorisedSignature || '',
        transactionType: currentInvoice.transactionType,
        invoiceSize: currentInvoice.invoiceSize,
        dueReminderDays: currentInvoice.dueReminderDays,
        dueReminderDate,
        sourceInvoiceType: currentInvoice.type,
        eWayBillNo: currentInvoice.eWayBillNo,
        stateOfSupply: currentInvoice.stateOfSupply,
        items: currentInvoice.items.map(item => ({
          productId: item.inventoryItemId,
          inventoryItemId: item.inventoryItemId,
          productName: item.itemName,
          description: `${item.codeType}: ${item.hsnCode || 'N/A'} | Unit: ${item.unit}`,
          codeType: item.codeType,
          hsnCode: item.codeType === 'HSN' ? item.hsnCode : '',
          sacCode: item.codeType === 'SAC' ? item.hsnCode : '',
          unit: item.unit,
          priceWithTax: item.priceWithTax,
          quantity: item.quantity,
          unitPrice: item.pricePerUnit,
          taxRate: item.taxPercent,
          discount: item.discountAmount,
          total: item.amount
        })),
        shippingCharges: currentInvoice.shippingCharges || 0,
        packagingCharges: currentInvoice.packagingCharges || 0,
        freightCharges: currentInvoice.freightCharges || 0,
        adjustment: currentInvoice.adjustment || 0,
        subtotal: currentInvoice.subtotal,
        taxAmount: currentInvoice.totalTax,
        sgst: currentInvoice.totalSgst,
        cgst: currentInvoice.totalCgst,
        igst: currentInvoice.totalIgst,
        grandTotal: currentInvoice.total,
        amountPaid: effectivePaid,
        balanceDue: effectiveBalance,
        paymentMethod: currentInvoice.paymentMethod || currentInvoice.saleType || (isDraftSave ? '' : 'cash'),
        paymentStatus: effectivePaymentStatus,
        isCredit: isCreditSale && effectivePaid === 0,
        gstPortalJson: buildGstPortalJson({ ...currentInvoice, dueReminderDate }),
        notes: currentInvoice.notes || '',
        termsAndConditions: currentInvoice.termsAndConditions || '',
        status: statusValue,
        templateId: selectedTemplateId || undefined,
        templateSnapshot: activeTemplateConfig
      };

      let backendId = lastSavedId || '';
      try {
        const token = localStorage.getItem("token");
        const isUpdate = !!lastSavedId;

        let response;
        if (isUpdate) {
          response = await fetch(`${API_ENDPOINTS.INVOICE}/${lastSavedId}`, {
            method: 'PUT',
            headers: { 
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(backendData)
          });

          if (!response.ok) {
            // Fallback to create if update returned non-ok (e.g. 404)
            response = await fetch(`${API_ENDPOINTS.INVOICE}/create`, {
              method: 'POST',
              headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
              },
              body: JSON.stringify(backendData)
            });
          }
        } else {
          response = await fetch(`${API_ENDPOINTS.INVOICE}/create`, {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(backendData)
          });
        }

        if (response.ok) {
          const result = await response.json();
          backendId = result.invoiceId || result.invoice?._id || result._id || lastSavedId;
          setLastSavedId(backendId);
        } else {
          const result = await response.json();
          console.warn("Backend save warning:", result.message);
        }
      } catch (err) {
        console.warn("Backend save network notice:", err);
      }

      // 2. Save/Update in localStorage & history
      const savedList = JSON.parse(localStorage.getItem('savedInvoices') || '[]');
      const invoiceToSave = {
        ...currentInvoice,
        userId: user?.id,
        paid: effectivePaid,
        amountPaid: effectivePaid,
        balance: effectiveBalance,
        balanceDue: effectiveBalance,
        paymentStatus: effectivePaymentStatus,
        status: statusValue,
        dueReminderDate,
        ocrJson: buildGstPortalJson({ ...currentInvoice, dueReminderDate }),
        savedAt: new Date().toISOString(),
        id: backendId || lastSavedId || currentInvoice.invoiceNo
      };

      const existingIndex = savedList.findIndex((inv: any) =>
        (backendId && (inv.id === backendId || inv._id === backendId)) ||
        (lastSavedId && (inv.id === lastSavedId || inv._id === lastSavedId)) ||
        (inv.invoiceNo && inv.invoiceNo === currentInvoice.invoiceNo)
      );

      if (existingIndex !== -1) {
        savedList[existingIndex] = invoiceToSave;
      } else {
        savedList.unshift(invoiceToSave);
      }

      localStorage.setItem('savedInvoices', JSON.stringify(savedList));
      setInvoiceHistory(savedList);

      // Always ensure lastSavedId is set after saving so the summary shows Record Payment
      const finalId = backendId || currentInvoice.invoiceNo || `local_${Date.now()}`;
      if (!lastSavedId) {
        setLastSavedId(finalId);
      }

      setCurrentInvoice(prev => ({
        ...prev,
        status: statusValue
      }));

      // Deduct inventory stock ONLY when saving a final/sent invoice (not draft)
      if (statusValue !== 'draft') {
        try {
          const token = localStorage.getItem("token");
          for (const item of currentInvoice.items) {
            if (item.inventoryItemId) {
              await fetch(`${API_BASE_URL}/inventory/reserve/${item.inventoryItemId}`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ quantity: item.quantity })
              }).catch(err => console.warn("Failed to update inventory stock:", err));
            }
          }
          refreshInventory();
        } catch (err) {
          console.warn("Inventory update warning:", err);
        }
      }

      const successMessage = statusValue === 'draft' 
        ? "Invoice saved as Draft! You can continue working on it from History." 
        : "Invoice saved successfully!";
      toast.success(successMessage);
      return backendId || lastSavedId;
    } catch (error: any) {
      console.error("Save Error:", error);
      toast.error(`Error saving invoice: ${error.message}`);
      return null;
    } finally {
      setIsSaving(false);
    }
  };

  // Helper to check if an invoice is a draft
  const isDraftInvoice = (inv: any) => {
    if (!inv) return false;
    const st = String(inv.status || '').toLowerCase().trim();
    if (st === 'sent' || st === 'paid' || st === 'partial' || st === 'viewed' || st === 'overdue' || st === 'cancelled' || st === 'completed' || st === 'unpaid') {
      return false;
    }
    if (Number(inv.paid || inv.amountPaid || 0) > 0) {
      return false;
    }
    return st === 'draft';
  };

  // Re-load a draft or history invoice into the form for editing
  const editHistoryInvoice = (inv: any) => {
    if (!inv) return;

    const idToUse = inv.id || inv._id || inv.invoiceNo || null;
    setLastSavedId(idToUse);
    setIsPaymentRecorded(Boolean(inv.paid || inv.amountPaid || inv.paymentStatus === 'paid' || inv.saleType === 'credit' || inv.paymentMethod === 'credit'));
    setInvoiceType(inv.type || 'sales');

    const placeOfSupply = inv.stateOfSupply || 'Tamil Nadu';
    const sellerState = inv.businessState || BUSINESS_STATE;
    const isInter = isInterStateTransaction(placeOfSupply, sellerState);

    const loadedItems: InvoiceItem[] = (inv.items && Array.isArray(inv.items) && inv.items.length > 0)
      ? inv.items.map((item: any) => {
          const rawItem: Partial<InvoiceItem> = {
            id: item.id || `item-${Date.now()}-${Math.random()}`,
            itemName: item.itemName || item.productName || 'Item',
            itemCode: item.itemCode || '',
            codeType: item.codeType || 'HSN',
            hsnCode: item.hsnCode || item.sacCode || '',
            quantity: Number(item.quantity) || 1,
            unit: item.unit || 'Pcs',
            pricePerUnit: Number(item.pricePerUnit ?? item.unitPrice ?? 0),
            priceWithTax: Boolean(item.priceWithTax),
            discountPercent: Number(item.discountPercent || 0),
            discountAmount: Number(item.discount ?? item.discountAmount ?? 0),
            taxPercent: Number(item.taxPercent ?? item.taxRate ?? 0)
          };
          return calculateLineItem(rawItem as any, isInter) as InvoiceItem;
        })
      : [];

    const shipping = Number(inv.shippingCharges) || 0;
    const packaging = Number(inv.packagingCharges) || 0;
    const freight = Number(inv.freightCharges) || 0;
    const adjustment = Number(inv.adjustment) || 0;

    const totals = calculateInvoiceTotals(loadedItems, shipping, packaging, freight, adjustment, placeOfSupply, sellerState);

    const paidAmt = Number(inv.paid ?? inv.amountPaid ?? 0);
    const balanceAmt = Math.max(0, totals.total - paidAmt);

    setCurrentInvoice({
      type: inv.type || 'sales',
      invoiceNo: inv.invoiceNo || inv.invoiceNumber || '',
      invoiceDate: inv.invoiceDate || new Date().toISOString().split('T')[0],
      dueDate: inv.dueDate || '',
      paymentTerms: inv.paymentTerms || 'Due on Receipt',
      orderNumber: inv.orderNumber || '',
      salespersonName: inv.salespersonName || '',
      currency: inv.currency || 'INR',
      exchangeRate: inv.exchangeRate || 1,
      partyName: inv.partyName || inv.customerName || '',
      phoneNo: inv.phoneNo || inv.customerPhone || '',
      customerEmail: inv.customerEmail || '',
      customerGSTIN: inv.customerGSTIN || inv.gstin || '',
      customerAddress: inv.customerAddress || '',
      sellerName: inv.sellerName || inv.businessName || COMPANY_NAME,
      sellerEmail: inv.sellerEmail || inv.businessEmail || COMPANY_EMAIL,
      sellerPhone: inv.sellerPhone || inv.businessPhone || COMPANY_PHONE,
      sellerGSTIN: inv.sellerGSTIN || inv.businessGSTIN || COMPANY_GSTIN,
      sellerAddress: inv.sellerAddress || inv.businessAddress || COMPANY_ADDRESS,
      transactionType: inv.transactionType || 'B2C',
      invoiceSize: inv.invoiceSize || 'A4',
      dueReminderDays: inv.dueReminderDays || 0,
      saleType: inv.saleType || inv.paymentMethod || '',
      paymentMethod: inv.paymentMethod || inv.saleType || '',
      eWayBillNo: inv.eWayBillNo || '',
      stateOfSupply: inv.stateOfSupply || 'Tamil Nadu',
      businessState: inv.businessState || 'Tamil Nadu',
      items: loadedItems,
      shippingCharges: shipping,
      packagingCharges: packaging,
      freightCharges: freight,
      adjustment: adjustment,
      subtotal: totals.subtotal,
      totalTax: totals.totalTax,
      totalSgst: totals.totalSgst,
      totalCgst: totals.totalCgst,
      totalIgst: totals.totalIgst,
      total: totals.total,
      paid: paidAmt,
      balance: balanceAmt,
      status: 'draft',
      paymentStatus: inv.paymentStatus || 'pending',
      notes: inv.notes || '',
      termsAndConditions: inv.termsAndConditions || ''
    });

    setActiveTab('create');
    setTimeout(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 50);
    toast.success(`Draft #${inv.invoiceNo || inv.invoiceNumber || ''} loaded! You can now edit and save.`);
  };

  // Save and create new
  const saveAndNew = async () => {
    if (currentInvoice.items.length === 0) {
      toast.error("Please add items before saving");
      return;
    }
    await saveInvoice();
    // Reset form after saving for new invoice
    setTimeout(() => {
      resetForm();
      toast.info("Ready for new invoice");
    }, 500);
  };

  // Reset form
  const resetForm = () => {
    setLastSavedId(null);
    setIsPaymentRecorded(false);
    setCurrentInvoice(prev => ({
      type: invoiceType,
      saleType: '',
      partyName: '',
      phoneNo: '',
      sellerName: prev.sellerName,
      sellerPhone: prev.sellerPhone,
      sellerGSTIN: prev.sellerGSTIN,
      sellerEmail: prev.sellerEmail,
      sellerAddress: prev.sellerAddress,
      businessState: prev.businessState,
      salespersonName: prev.sellerName,
      transactionType: 'B2C',
      invoiceSize: 'A4',
      dueReminderDays: 7,
      eWayBillNo: '',
      invoiceNo: generateInvoiceNo(invoiceType),
      invoiceDate: new Date().toISOString().split('T')[0],
      stateOfSupply: '',
      items: [],
      subtotal: 0,
      totalSgst: 0,
      totalCgst: 0,
      totalIgst: 0,
      totalTax: 0,
      total: 0,
      paid: 0,
      balance: 0,
      paymentMethod: '',
      uploadedBill: null,
      customerEmail: '',
      customerGSTIN: '',
      notes: '',
      termsAndConditions: ''
    }));
    setIsPaymentRecorded(false);
    setPaymentForm({
      amount: 0,
      paymentDate: new Date().toISOString().split('T')[0],
      paymentMethod: "cash",
      notes: "",
      referenceNumber: "",
      depositAccount: "Cash/Bank"
    });
    // Reset new item form
    setNewItem({
      inventoryItemId: undefined,
      itemName: '',
      itemCode: '',
      codeType: 'HSN',
      hsnCode: '',
      quantity: 1,
      unit: 'Pcs',
      pricePerUnit: 0,
      priceWithTax: false,
      discountPercent: 0,
      taxPercent: 0
    });
    setPriceTaxMode('without_tax');
    setSelectedInventoryMaxQty(null);
  };

  // Handle file upload for OCR
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsProcessingOcr(true);
    setOcrProgress(0);
    setUploadedImage(URL.createObjectURL(file));

    try {
      const result = await Tesseract.recognize(file, 'eng', {
        logger: m => {
          if (m.status === 'recognizing text') {
            setOcrProgress(Math.round(m.progress * 100));
          }
        }
      });
      setOcrText(result.data.text);
    } catch (error) {
      console.error("OCR Error:", error);
      toast.error("Failed to extract text from image.");
    } finally {
      setIsProcessingOcr(false);
      setOcrProgress(0);
    }
  };

  // Generate Invoice PDF using template-aware generator
  const generateInvoicePDF = (data: InvoiceData, forceDownload = false) => {
    try {
      const active = userTemplates.find((t: any) => t._id === selectedTemplateId || t.id === selectedTemplateId);
      const layoutKey = (active?.config?.layout || activeTemplateConfig?.layout) as TemplateLayoutKey;
      generateTemplateInvoicePDF(
        { ...currentInvoice, ...data },
        activeTemplateConfig,
        layoutKey,
        { action: forceDownload ? "download" : "print", filename: `invoice_${data.invoiceNo || currentInvoice.invoiceNo || "INV"}.pdf` }
      );
      if (!forceDownload) toast.success("Opening print preview...");    } catch (e) {
      console.error(e);
      toast.error("Failed to generate PDF");
    }
  };

  // Export invoice
  const exportInvoice = (format: 'csv' | 'pdf') => {
    if (currentInvoice.items.length === 0) {
      toast.error("No items to export. Please add items first.");
      return;
    }

    if (format === 'csv') {
      const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
      const items = currentInvoice.items;
      const anyTax = items.some(i => i.taxAmount > 0);
      const anyDiscount = items.some(i => i.discountAmount > 0);
      const anyCode = items.some(i => i.itemCode);
      const anyHSN = items.some(i => i.hsnCode);

      // Invoice Header — only non-empty fields
      let csvContent = "INVOICE DETAILS\n";
      if (currentInvoice.invoiceNo) csvContent += `Invoice No,${currentInvoice.invoiceNo}\n`;
      if (currentInvoice.invoiceDate) csvContent += `Invoice Date,${currentInvoice.invoiceDate}\n`;
      if (currentInvoice.partyName) csvContent += `Customer Name,${esc(currentInvoice.partyName)}\n`;
      if (currentInvoice.phoneNo) csvContent += `Phone,${currentInvoice.phoneNo}\n`;
      if (currentInvoice.stateOfSupply) csvContent += `State of Supply,${currentInvoice.stateOfSupply}\n`;
      if (currentInvoice.businessState) csvContent += `Business State,${currentInvoice.businessState}\n`;
      if (currentInvoice.saleType) csvContent += `Payment Mode,${currentInvoice.saleType}\n`;
      csvContent += "\n";

      // Items — dynamic columns based on actual data
      csvContent += "ITEMS\n";
      const cols: string[] = ['Item Name'];
      if (anyCode) cols.push('Item Code');
      if (anyHSN) cols.push('HSN Code');
      cols.push('Quantity', 'Unit', 'Price');
      if (anyDiscount) cols.push('Discount');
      if (anyTax) cols.push('Tax %', 'Tax Amt');
      cols.push('Line Total');
      csvContent += cols.join(',') + '\n';

      items.forEach(item => {
        const row: string[] = [esc(item.itemName)];
        if (anyCode) row.push(esc(item.itemCode || ''));
        if (anyHSN) row.push(esc(item.hsnCode || ''));
        row.push(String(item.quantity), esc(item.unit), String(item.pricePerUnit));
        if (anyDiscount) row.push(String(item.discountAmount));
        if (anyTax) {
          const taxPct = item.isInterState ? `IGST ${item.igstRate}%` : `${item.sgstRate + item.cgstRate}%`;
          row.push(item.taxAmount > 0 ? taxPct : '0%');
          row.push(String(item.taxAmount));
        }
        row.push(String(item.amount));
        csvContent += row.join(',') + '\n';
      });

      // Summary — only non-zero values
      csvContent += "\nSUMMARY\n";
      // Recalculate from items to ensure correctness
      const grandTotal = items.reduce((sum, i) => sum + i.amount, 0);
      const totalTax = items.reduce((sum, i) => sum + i.taxAmount, 0);
      const subtotal = grandTotal - totalTax;

      if (subtotal > 0) csvContent += `Subtotal,${Math.round(subtotal * 100) / 100}\n`;
      if (anyDiscount) {
        const discTotal = items.reduce((sum, i) => sum + i.discountAmount, 0);
        if (discTotal > 0) csvContent += `Total Discount,${Math.round(discTotal * 100) / 100}\n`;
      }
      if (totalTax > 0) csvContent += `Total Tax,${Math.round(totalTax * 100) / 100}\n`;
      csvContent += `Grand Total,${Math.round(grandTotal * 100) / 100}\n`;
      if (currentInvoice.paid > 0) csvContent += `Amount Paid,${currentInvoice.paid}\n`;
      const balance = grandTotal - currentInvoice.paid;
      if (balance > 0) csvContent += `Balance Due,${Math.round(balance * 100) / 100}\n`;

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `invoice_${currentInvoice.invoiceNo}_${currentInvoice.invoiceDate}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success("Invoice exported to CSV!");
    } else {
      generateInvoicePDF(currentInvoice);
    }
  };

  // Export all sales history invoices to CSV
  const exportHistoryToCSV = () => {
    if (!filteredHistory || filteredHistory.length === 0) {
      toast.error("No sales invoices found in history to export.");
      return;
    }

    const esc = (s: any) => `"${String(s || '').replace(/"/g, '""')}"`;

    const headers = [
      "Invoice No",
      "Type",
      "Transaction Type",
      "Invoice Date",
      "Customer Name",
      "Phone No",
      "Customer GSTIN",
      "Payment Mode",
      "Total Items",
      "Items Breakdown",
      "Subtotal (INR)",
      "Total Tax (INR)",
      "Grand Total (INR)",
      "Amount Paid (INR)",
      "Balance Due (INR)"
    ];

    let csvContent = headers.join(",") + "\n";

    filteredHistory.forEach(inv => {
      const itemsSummary = (inv.items || [])
        .map((item: any) => `${item.itemName || 'Item'} (${item.quantity || 1} ${item.unit || 'Pcs'} @ ₹${item.pricePerUnit || 0})`)
        .join("; ");

      const totalTax = inv.totalTax || (inv.items || []).reduce((sum: number, i: any) => sum + (i.taxAmount || 0), 0);
      const grandTotal = inv.total || 0;
      const subtotal = inv.subtotal || (grandTotal - totalTax);
      const paid = inv.paid || 0;
      const balance = inv.balance ?? (grandTotal - paid);

      const row = [
        esc(inv.invoiceNo),
        esc("Sales"),
        esc(inv.transactionType || 'B2C'),
        esc(inv.invoiceDate),
        esc(inv.partyName),
        esc(inv.phoneNo),
        esc(inv.customerGSTIN || ''),
        esc(inv.saleType || 'CASH'),
        inv.items?.length || 0,
        esc(itemsSummary),
        subtotal.toFixed(2),
        totalTax.toFixed(2),
        grandTotal.toFixed(2),
        paid.toFixed(2),
        balance.toFixed(2)
      ];

      csvContent += row.join(",") + "\n";
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sales_invoice_history_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredHistory.length} sales invoice(s) to CSV!`);
  };

  // Print invoice — uses active template (colors, fonts, columns) via PDF
  const printInvoice = () => {
    if (currentInvoice.items.length === 0) {
      toast.error("Add at least one item before printing.");
      return;
    }
    // Use the template-aware PDF generator and print the result
    generateInvoicePDF(currentInvoice);
  };

  // Copy invoice details
  const copyInvoiceDetails = () => {
    const itemsList = currentInvoice.items.map(item =>
      `- ${item.itemName}: ${item.quantity} ${item.unit} x ₹${item.pricePerUnit} = ₹${item.amount}`
    ).join('\n');

    const details = `
Invoice: ${currentInvoice.invoiceNo}
Date: ${currentInvoice.invoiceDate}
${currentInvoice.type === 'sales' ? 'Customer' : 'Party'}: ${currentInvoice.partyName}
Phone: ${currentInvoice.phoneNo}

Items:
${itemsList}

Total: ₹${currentInvoice.total.toFixed(2)}
Paid: ₹${currentInvoice.paid.toFixed(2)}
Balance: ₹${currentInvoice.balance.toFixed(2)}`;

    navigator.clipboard.writeText(details)
      .then(() => toast.success("Invoice details copied to clipboard!"))
      .catch(err => console.error("Failed to copy:", err));
  };

  // Share on WhatsApp — auto-saves first if needed
  const shareOnWhatsApp = async (targetInvoice?: any) => {
    // Determine if this is a click event or an actual invoice object
    const isEvent = targetInvoice && targetInvoice.nativeEvent;
    const actualInvoice = isEvent ? undefined : targetInvoice;
    const isHistoryShare = !!actualInvoice;
    const dataToUse = isHistoryShare ? actualInvoice : currentInvoice;

    if (!isHistoryShare && currentInvoice.items.length === 0 && invoiceHistory.length === 0) {
      toast.error("Add items to the invoice before sharing.");
      return;
    }

    let idToUse = isHistoryShare ? (actualInvoice.id || actualInvoice._id) : lastSavedId;

    // Auto-save if not yet saved (only for active invoice)
    if (!isHistoryShare && !idToUse && currentInvoice.items.length > 0) {
      toast.info("Saving invoice before sharing...");
      const savedId = await saveInvoice('sent');
      if (!savedId) {
        toast.error("Could not save invoice. Share cancelled.");
        return;
      }
      idToUse = savedId;
    }

    // Use saved invoice data
    const data = dataToUse;
    const customerName = data.partyName || 'Valued Customer';
    const grandTotal = data.total || 0;
    const amountPaid = data.paid || 0;
    const balanceDue = data.balance || 0;

    // Always use production domain for the shareable link — localhost links won't work for customers
    const productionBase = 'https://software.saaiss.in';
    const shareLink = idToUse ? `${productionBase}/invoice/view/${idToUse}` : null;

    // Build professional WhatsApp message
    let message = `*INVOICE: ${data.invoiceNo}*\n`;
    message += `__________________________\n\n`;
    message += `Dear *${customerName}*,\n\n`;
    message += `A new invoice has been generated for your recent transaction with *${data.sellerName || 'us'}*.\n\n`;
    message += `*Bill Summary:*\n`;
    message += `• Invoice No: #${data.invoiceNo}\n`;
    message += `• Date: ${data.invoiceDate}\n`;
    message += `• Total Amount: ₹${grandTotal.toFixed(2)}\n`;
    if (amountPaid > 0) message += `• Amount Paid: ₹${amountPaid.toFixed(2)}\n`;
    if (balanceDue > 0) message += `• Balance Due: ₹${balanceDue.toFixed(2)}\n`;
    message += `\n`;

    if (shareLink) {
      message += `📄 *View & Download Invoice:*\n🔗 ${shareLink}\n\n`;
    }

    message += `For any queries, please feel free to reach out.\n\n`;
    message += `Best regards,\n`;
    message += `*${data.sellerName || 'Your Business'}*\n`;
    message += `__________________________\n`;
    message += `_Powered by AIBASS Financial Automation_`;

    const encodedMessage = encodeURIComponent(message);

    // If customer phone is available, open direct WhatsApp chat; otherwise open share sheet
    const rawPhone = data.phoneNo?.replace(/\D/g, '') || '';
    const phoneWithCode = rawPhone && !rawPhone.startsWith('91') && rawPhone.length === 10
      ? `91${rawPhone}`
      : rawPhone;

    const waUrl = phoneWithCode
      ? `https://wa.me/${phoneWithCode}?text=${encodedMessage}`
      : `https://wa.me/?text=${encodedMessage}`;

    window.open(waUrl, '_blank');
    toast.success("WhatsApp opened! Send the message to your customer.");
  };

  // Apply parsed voice data
  const handleApplyVoiceData = () => {
    if (!voiceTranscript) return;

    setIsProcessingVoice(true);

    const parsedData = parseVoiceInvoiceText(voiceTranscript);

    setTimeout(() => {
      let fieldsUpdated = 0;

      if (parsedData.invoiceNumber) {
        setCurrentInvoice(prev => ({ ...prev, invoiceNo: parsedData.invoiceNumber || prev.invoiceNo }));
        fieldsUpdated++;
      }

      if (parsedData.customerName) {
        setCurrentInvoice(prev => ({ ...prev, partyName: parsedData.customerName || prev.partyName }));
        fieldsUpdated++;
      }

      if (parsedData.items.length > 0) {
        let newItems: InvoiceItem[] = [...currentInvoice.items];

        parsedData.items.forEach(item => {
          const automation = getAutomatedCode(item.product, '');
          const taxPct = automation?.gstRate || 18;
          const calculated = calculateItemAmounts({
            ...newItem,
            itemName: item.product,
            codeType: automation?.codeType || 'HSN',
            hsnCode: automation?.code || '',
            quantity: item.quantity,
            unit: 'Pcs',
            pricePerUnit: item.rate,
            priceWithTax: false,
            taxPercent: taxPct
          });

          newItems.push({
            id: `item-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            itemName: item.product,
            itemCode: '',
            codeType: automation?.codeType || 'HSN',
            hsnCode: automation?.code || '',
            quantity: item.quantity,
            unit: 'Pcs',
            pricePerUnit: item.rate,
            priceWithTax: false,
            discountPercent: 0,
            discountAmount: 0,
            taxPercent: taxPct,
            ...calculated
          } as InvoiceItem);
        });

        const newTotal = newItems.reduce((sum, item) => sum + item.amount, 0);

        setCurrentInvoice(prev => ({
          ...prev,
          items: newItems,
          total: newTotal,
          balance: newTotal - prev.paid
        }));

        fieldsUpdated += parsedData.items.length;
      }

      setIsProcessingVoice(false);

      if (fieldsUpdated > 0) {
        toast.success(`Voice data applied! Updated ${fieldsUpdated} fields/items.`);
        setActiveTab('create');
      } else {
        toast.error("Could not extract any invoice details from the transcript.");
      }
    }, 1000);
  };

  // Calculate item preview
  const itemPreview = calculateItemAmounts(newItem);

  // Filter invoice history (Supports Sales & Purchase invoices)
  const filteredHistory = invoiceHistory.filter(invoice => {
    if (historyFilter !== 'all' && invoice.type !== historyFilter) return false;

    const query = searchTerm.toLowerCase().trim();
    if (!query) return true;
    return [
      invoice.invoiceNo,
      invoice.partyName,
      invoice.phoneNo,
      invoice.customerGSTIN,
      invoice.sellerName,
      invoice.sellerGSTIN,
      invoice.transactionType,
      invoice.invoiceDate,
      invoice.saleType
    ].some(value => String(value || '').toLowerCase().includes(query));
  });

  const confirmDeleteInvoice = async () => {
    if (!invoiceToDelete) return;
    const invoice = invoiceToDelete;
    setIsDeletingInvoice(true);

    try {
      const token = localStorage.getItem("token");
      const invoiceId = invoice._id || invoice.id || invoice.invoiceNo;
      const invoiceNo = invoice.invoiceNo || invoice.invoiceNumber;
      const isPurchase = invoice.type === 'purchase' || (invoiceNo && String(invoiceNo).startsWith('PUR'));
      const endpoint = isPurchase ? `${API_BASE_URL}/purchase-invoice` : API_ENDPOINTS.INVOICE;

      // 1. Delete on backend server
      if (invoiceId) {
        try {
          const res = await fetch(`${endpoint}/${encodeURIComponent(invoiceId)}`, {
            method: "DELETE",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${token}`
            }
          });
          if (!res.ok && invoiceNo && invoiceId !== invoiceNo) {
            // Fallback retry using invoiceNo if ID returned 404
            await fetch(`${endpoint}/${encodeURIComponent(invoiceNo)}`, {
              method: "DELETE",
              headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
              }
            });
          }
        } catch (serverErr) {
          console.error("Backend delete call failed:", serverErr);
        }
      }

      // 2. Remove from localStorage savedInvoices
      const savedList = JSON.parse(localStorage.getItem('savedInvoices') || '[]');
      const updatedList = savedList.filter((inv: any) => {
        const invMatchId = inv._id || inv.id;
        const targetMatchId = invoice._id || invoice.id;
        if (targetMatchId && invMatchId && String(invMatchId) === String(targetMatchId)) return false;
        if (invoiceNo && (inv.invoiceNo === invoiceNo || inv.invoiceNumber === invoiceNo)) return false;
        if (invoiceId && (inv._id === invoiceId || inv.id === invoiceId || inv.invoiceNo === invoiceId)) return false;
        return true;
      });
      localStorage.setItem('savedInvoices', JSON.stringify(updatedList));

      // 3. Remove from invoiceHistory state
      setInvoiceHistory(prev => prev.filter((inv: any) => {
        const invMatchId = inv._id || inv.id;
        const targetMatchId = invoice._id || invoice.id;
        if (targetMatchId && invMatchId && String(invMatchId) === String(targetMatchId)) return false;
        if (invoiceNo && (inv.invoiceNo === invoiceNo || inv.invoiceNumber === invoiceNo)) return false;
        if (invoiceId && (inv._id === invoiceId || inv.id === invoiceId || inv.invoiceNo === invoiceId)) return false;
        return true;
      }));

      // 4. Reset current editor state if the deleted invoice was currently loaded
      if (lastSavedId && (lastSavedId === invoiceId || lastSavedId === invoice._id || lastSavedId === invoice.id)) {
        setLastSavedId('');
      }

      // 5. Refresh inventory items and trigger storage event to notify Dashboard and other tabs
      refreshInventory();
      window.dispatchEvent(new Event('storage'));

      toast.success(`Invoice ${invoiceNo || ''} deleted successfully. Dashboard and Bookkeeping updated.`);
      setInvoiceToDelete(null);
    } catch (err: any) {
      console.error("Error deleting invoice:", err);
      toast.error(err.message || "Failed to delete invoice");
    } finally {
      setIsDeletingInvoice(false);
    }
  };

  const deleteHistoryInvoice = (invoiceId?: string, invoiceNo?: string, type?: string) => {
    const found = invoiceHistory.find((inv: any) =>
      (invoiceId && (inv._id === invoiceId || inv.id === invoiceId)) ||
      (invoiceNo && (inv.invoiceNo === invoiceNo || inv.invoiceNumber === invoiceNo))
    );
    if (found) {
      setInvoiceToDelete(found);
    } else {
      setInvoiceToDelete({ _id: invoiceId, id: invoiceId, invoiceNo, type });
    }
  };

  // Handle back to dashboard
  const handleBackToDashboard = () => {
    navigate("/dashboard");
  };

  return (
    <div className="liquid-page min-h-screen overflow-hidden text-slate-950">
      <div className="liquid-backdrop fixed inset-0 pointer-events-none" />

      <style>{`
        @media print {
          .no-print {
            display: none !important;
          }
          /* Reset containers for print */
          body, html, .liquid-page, main {
            background: white !important;
            color: #0f172a !important;
            box-shadow: none !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          #invoice-official-copy {
            box-shadow: none !important;
            border: none !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            display: block !important;
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
          }
          @page {
            size: ${currentInvoice.invoiceSize === 'A6' ? '105mm 148mm' : 'A4'};
            margin: 8mm;
          }
        }
      `}</style>

      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-white/40 bg-white/24 backdrop-blur-2xl no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex gap-2">
            <Button
              variant="ghost"
              onClick={handleBackToDashboard}
              className="mb-4 rounded-full border border-white/60 bg-white/45 text-slate-700 hover:bg-white/70 hover:text-slate-950"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Dashboard
            </Button>
            <Button
              variant="ghost"
              onClick={() => navigate("/invoice/templates")}
              className="mb-4 rounded-full border border-white/60 bg-white/45 text-slate-700 hover:bg-white/70 hover:text-slate-950 flex items-center gap-1.5"
            >
              <Layout className="h-4 w-4 text-indigo-600" />
              Invoice Templates
            </Button>
          </div>
          <div className="flex items-center gap-4">
            <div className="liquid-icon flex h-16 w-16 items-center justify-center rounded-[22px]">
              <Receipt className="h-8 w-8 text-slate-900" />
            </div>
            <div>
              <h1 className="text-4xl font-semibold tracking-tight text-slate-950">
                Invoice Automation
              </h1>
              <p className="mt-1 text-slate-600">Professional Invoice with OCR & Voice Input</p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 relative z-10">
        {/* Tabs Navigation */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8 no-print">
          {[
            { id: 'create', label: 'Create Invoice', icon: Plus, desc: 'Generate new' },
            { id: 'ocr', label: 'Invoice OCR', icon: Camera, desc: 'Scan & Auto-Extract' },
            { id: 'voice', label: 'Voice', icon: Mic, desc: 'Dictate invoice' },
            { id: 'history', label: 'History', icon: Eye, desc: 'Past invoices' }
          ].map(({ id, label, icon: Icon, desc }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id as any)}
              className={`flex items-center justify-between p-4 md:p-6 rounded-[24px] border transition-all duration-300 ${activeTab === id
                ? 'bg-slate-950 text-white border-slate-950 shadow-lg'
                : 'bg-white/42 border-white/55 text-slate-700 hover:bg-white/70 hover:text-slate-950'
                }`}
            >
              <div className="flex items-center gap-3">
                <div className={`p-2 md:p-3 rounded-[16px] ${activeTab === id ? 'bg-white/10' : 'bg-slate-100'}`}>
                  <Icon className={`h-5 w-5 md:h-6 md:w-6 ${activeTab === id ? 'text-white' : 'text-slate-900'}`} />
                </div>
                <div className="text-left">
                  <h3 className="text-sm md:text-xl font-bold">{label}</h3>
                  {desc && <p className={`text-xs ${activeTab === id ? 'text-white/70' : 'text-slate-500'} hidden md:block`}>{desc}</p>}
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Create Invoice Tab */}
        {activeTab === 'create' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Column - Form */}
            <div className="lg:col-span-2 space-y-6 no-print">
              {/* Document Options */}
              <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">Print Size</Label>
                    <Select value={currentInvoice.invoiceSize} onValueChange={(val: 'A4' | 'QUARTER_A4' | 'A6') => setCurrentInvoice(prev => ({ ...prev, invoiceSize: val }))}>
                      <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-white border border-slate-200 text-slate-900">
                        <SelectItem value="A4">A4</SelectItem>
                        <SelectItem value="A6">A6 Receipt</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">Due Reminder</Label>
                    <Select value={String(currentInvoice.dueReminderDays)} onValueChange={(val) => setCurrentInvoice(prev => ({ ...prev, dueReminderDays: Number(val) }))}>
                      <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-white border border-slate-200 text-slate-900">
                        <SelectItem value="0">No reminder</SelectItem>
                        <SelectItem value="7">1 week</SelectItem>
                        <SelectItem value="14">2 weeks</SelectItem>
                        <SelectItem value="30">1 month</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">Transaction Type</Label>
                    <Select value={currentInvoice.transactionType} onValueChange={(val: 'B2B' | 'B2C') => setCurrentInvoice(prev => ({ ...prev, transactionType: val }))}>
                      <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-350">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-white border border-slate-200 text-slate-900">
                        <SelectItem value="B2B">B2B</SelectItem>
                        <SelectItem value="B2C">B2C</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-slate-800 text-sm font-semibold">Due Date</Label>
                      {currentInvoice.saleType?.toLowerCase() === 'credit' && (
                        <span className="text-[11px] text-rose-600 font-bold">* Required for Credit</span>
                      )}
                    </div>
                    <Input
                      type="date"
                      value={currentInvoice.dueDate || ''}
                      onChange={(e) => setCurrentInvoice(prev => ({ ...prev, dueDate: e.target.value }))}
                      className={`h-10 rounded-[14px] bg-white/80 text-slate-900 focus:border-slate-350 ${
                        currentInvoice.saleType?.toLowerCase() === 'credit' && (!currentInvoice.dueDate || !currentInvoice.dueDate.trim())
                          ? 'border-rose-400 ring-2 ring-rose-200'
                          : 'border-slate-200'
                      }`}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">Payment Terms</Label>
                    <Select value={currentInvoice.paymentTerms} onValueChange={(val) => setCurrentInvoice(prev => ({ ...prev, paymentTerms: val }))}>
                      <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-350">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-white border border-slate-200 text-slate-900">
                        <SelectItem value="Due on Receipt">Due on Receipt</SelectItem>
                        <SelectItem value="Net 15">Net 15</SelectItem>
                        <SelectItem value="Net 30">Net 30</SelectItem>
                        <SelectItem value="Net 60">Net 60</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">Order / Reference No.</Label>
                    <Input
                      value={currentInvoice.orderNumber || ''}
                      onChange={(e) => setCurrentInvoice(prev => ({ ...prev, orderNumber: e.target.value }))}
                      placeholder="e.g. PO-98211"
                      className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-350"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">Salesperson</Label>
                    <Input
                      value={currentInvoice.salespersonName || ''}
                      onChange={(e) => setCurrentInvoice(prev => ({ ...prev, salespersonName: e.target.value }))}
                      placeholder="Sales agent name"
                      className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-350"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">Currency</Label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <Select value={currentInvoice.currency} onValueChange={(val) => setCurrentInvoice(prev => ({ ...prev, currency: val }))}>
                        <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-350">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-white border border-slate-200 text-slate-900">
                          <SelectItem value="INR">INR ₹</SelectItem>
                        </SelectContent>
                      </Select>
                      <ZeroClearInput
                        value={currentInvoice.exchangeRate}
                        onChangeValue={(_, num) => setCurrentInvoice(prev => ({ ...prev, exchangeRate: num || 1 }))}
                        placeholder="Ex. Rate"
                        defaultZeroValue="1"
                        disabled={currentInvoice.currency === 'INR'}
                        className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-350 disabled:opacity-50"
                      />
                    </div>
                  </div>
                </div>
              </Card>

              {invoiceType === 'sales' && (
                <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
                    <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                      <Building2 className="h-5 w-5 text-slate-800" />
                      Seller Details
                    </h2>
                    <span 
                      onClick={() => navigate("/profile")} 
                      className="text-xs text-indigo-600 font-semibold hover:underline cursor-pointer flex items-center gap-1"
                    >
                      Edit in Profile Settings →
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label className="text-slate-800 text-sm font-semibold">Seller Name *</Label>
                      <Input
                        value={currentInvoice.sellerName}
                        readOnly={true}
                        placeholder="Enter seller name"
                        className="h-10 rounded-[14px] border-slate-200 bg-slate-50 text-slate-900 cursor-not-allowed placeholder:text-slate-400 focus:border-slate-350"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-slate-800 text-sm font-semibold">Phone Number</Label>
                      <Input
                        value={currentInvoice.sellerPhone}
                        readOnly={true}
                        placeholder="Enter phone number"
                        className="h-10 rounded-[14px] border-slate-200 bg-slate-50 text-slate-900 cursor-not-allowed placeholder:text-slate-400 focus:border-slate-350"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-slate-800 text-sm font-semibold">Seller Email</Label>
                      <Input
                        value={currentInvoice.sellerEmail || ''}
                        readOnly={true}
                        placeholder="seller@example.com"
                        className="h-10 rounded-[14px] border-slate-200 bg-slate-50 text-slate-900 cursor-not-allowed placeholder:text-slate-400 focus:border-slate-350"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-slate-800 text-sm font-semibold">Seller GSTIN</Label>
                      <Input
                        value={currentInvoice.sellerGSTIN}
                        readOnly={true}
                        placeholder="Enter seller GSTIN"
                        className="h-10 rounded-[14px] border-slate-200 bg-slate-50 text-slate-900 cursor-not-allowed placeholder:text-slate-400 focus:border-slate-350"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-slate-800 text-sm font-semibold">Seller State</Label>
                      <Select
                        value={currentInvoice.businessState}
                        disabled={true}
                      >
                        <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-slate-50 text-slate-900 cursor-not-allowed focus:border-slate-350">
                          <SelectValue placeholder="Select Business State" />
                        </SelectTrigger>
                        <SelectContent className="bg-white border border-slate-200 text-slate-900 max-h-48 overflow-y-auto">
                          {INDIAN_STATES.map(st => (
                            <SelectItem key={st} value={st}>{st}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-slate-800 text-sm font-semibold">Seller Address</Label>
                      <Input
                        value={currentInvoice.sellerAddress || ''}
                        readOnly={true}
                        placeholder="Full seller address"
                        className="h-10 rounded-[14px] border-slate-200 bg-slate-50 text-slate-900 cursor-not-allowed placeholder:text-slate-400 focus:border-slate-350"
                      />
                    </div>
                  </div>
                </Card>
              )}

              {/* Banking Details Card */}
              <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-5">
                <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <Building className="h-5 w-5 text-slate-800" />
                  Banking Details
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">Bank Name</Label>
                    <Input
                      value={currentInvoice.bankName || ''}
                      onChange={(e) => setCurrentInvoice(prev => ({ ...prev, bankName: e.target.value }))}
                      placeholder="e.g. HDFC Bank / ICICI Bank"
                      className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-400 placeholder:text-slate-400"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">Account Type</Label>
                    <Select
                      value={currentInvoice.accountType || 'Current'}
                      onValueChange={(val) => setCurrentInvoice(prev => ({ ...prev, accountType: val }))}
                    >
                      <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-400">
                        <SelectValue placeholder="Select Account Type" />
                      </SelectTrigger>
                      <SelectContent className="bg-white border border-slate-200 text-slate-900">
                        <SelectItem value="Current">Current</SelectItem>
                        <SelectItem value="Savings">Savings</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">Account Number</Label>
                    <Input
                      value={currentInvoice.accountNumber || ''}
                      onChange={(e) => setCurrentInvoice(prev => ({ ...prev, accountNumber: e.target.value }))}
                      placeholder="Enter Account Number"
                      className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-400 placeholder:text-slate-400"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">IFSC Code</Label>
                    <Input
                      value={currentInvoice.ifscCode || ''}
                      onChange={(e) => setCurrentInvoice(prev => ({ ...prev, ifscCode: e.target.value.toUpperCase() }))}
                      placeholder="e.g. HDFC0001234"
                      className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-400 placeholder:text-slate-400 uppercase"
                    />
                  </div>
                </div>
              </Card>

              {/* Customer Details */}
              <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-5">
                <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <User className="h-5 w-5 text-slate-800" />
                  {invoiceType === 'sales' ? 'Customer Details' : 'Customer Details (Purchase Invoice)'}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="space-y-2 relative" ref={customerDropdownRef}>
                    <div className="flex justify-between items-center">
                      <Label className="text-slate-800 text-sm font-semibold">Customer Name *</Label>
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomerDropdownOpen(false);
                          setNewCustomerForm({
                            name: currentInvoice.partyName || "",
                            phone: currentInvoice.phoneNo || "",
                            email: currentInvoice.customerEmail || "",
                            gstin: currentInvoice.customerGSTIN || "",
                            billingAddress: currentInvoice.customerAddress || "",
                            shippingAddress: "",
                            placeOfSupply: currentInvoice.stateOfSupply || "",
                            paymentTerms: "Due on Receipt"
                          });
                          setIsAddCustomerOpen(true);
                        }}
                        className="text-xs text-indigo-700 hover:text-indigo-900 font-bold hover:underline"
                      >
                        + Add Customer
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Input
                          value={currentInvoice.partyName}
                          onChange={(e) => {
                            setCurrentInvoice(prev => ({ ...prev, partyName: e.target.value }));
                            setCustomerSearchTerm(e.target.value);
                            setIsCustomerDropdownOpen(true);
                          }}
                          onFocus={() => {
                            setCustomerSearchTerm(currentInvoice.partyName);
                            setIsCustomerDropdownOpen(true);
                          }}
                          placeholder="Search or enter name"
                          className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-300"
                        />
                        {isCustomerDropdownOpen && (
                          <div className="absolute z-30 left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-[14px] shadow-lg p-2 space-y-1">
                            {(() => {
                              const term = (customerSearchTerm || '').toLowerCase().trim();
                              const filtered = customersList.filter(cust => {
                                if (!term) return true;
                                return (
                                  cust.name?.toLowerCase().includes(term) ||
                                  (cust.phone && String(cust.phone).toLowerCase().includes(term)) ||
                                  (cust.email && String(cust.email).toLowerCase().includes(term)) ||
                                  (cust.gstin && String(cust.gstin).toLowerCase().includes(term))
                                );
                              });

                              if (filtered.length === 0) {
                                return (
                                  <div className="p-3 text-center text-slate-500 text-xs">
                                    No customers found. Click "+ Add Customer" to create one.
                                  </div>
                                );
                              }

                              return filtered.map((cust) => (
                                <div
                                  key={cust._id || cust.name}
                                  onClick={() => {
                                    const isB2B = Boolean(cust.gstin && cust.gstin.trim());
                                    setCurrentInvoice(prev => ({
                                      ...prev,
                                      partyName: cust.name,
                                      phoneNo: cust.phone || "",
                                      customerEmail: cust.email || "",
                                      customerGSTIN: (cust.gstin || "").toUpperCase(),
                                      stateOfSupply: cust.placeOfSupply || prev.stateOfSupply,
                                      customerAddress: cust.billingAddress || cust.customerAddress || cust.address || "",
                                      transactionType: isB2B ? 'B2B' : 'B2C'
                                    }));
                                    setIsCustomerDropdownOpen(false);
                                  }}
                                  className="p-2.5 rounded-lg hover:bg-indigo-50 cursor-pointer flex justify-between items-center text-xs text-left"
                                >
                                  <div>
                                    <p className="font-semibold text-slate-900">{cust.name}</p>
                                    <p className="text-slate-500">{cust.email || "No email"}</p>
                                  </div>
                                  <div className="text-right text-slate-500">
                                    <p>{cust.phone || "No phone"}</p>
                                    {cust.gstin && <p className="text-[10px] font-bold text-indigo-700">GST: {cust.gstin}</p>}
                                  </div>
                                </div>
                              ));
                            })()}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setIsCustomerDropdownOpen(false);
                              }}
                              className="w-full py-1.5 text-[11px] text-slate-500 hover:text-slate-700 border-t border-slate-100 mt-1 text-center font-bold"
                            >
                              Close
                            </button>
                          </div>
                        )}
                      </div>
                      <VoiceButton
                        onTranscript={(text) => {
                          setCurrentInvoice(prev => ({ ...prev, partyName: text }));
                          setCustomerSearchTerm(text);
                          setIsCustomerDropdownOpen(true);
                        }}
                        onClear={() => {
                          setCurrentInvoice(prev => ({ ...prev, partyName: '' }));
                          setCustomerSearchTerm('');
                        }}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">Phone No.</Label>
                    <div className="flex gap-2">
                      <Input
                        value={currentInvoice.phoneNo}
                        onChange={(e) => {
                          setCurrentInvoice(prev => ({ ...prev, phoneNo: e.target.value }));
                        }}
                        placeholder="Phone number"
                        className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-300"
                      />
                      <VoiceButton
                        onTranscript={(text) => {
                          setCurrentInvoice(prev => ({ ...prev, phoneNo: text.replace(/\s/g, '') }));
                        }}
                        onClear={() => {
                          setCurrentInvoice(prev => ({ ...prev, phoneNo: '' }));
                        }}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">Customer Email</Label>
                    <Input
                      value={currentInvoice.customerEmail || ''}
                      onChange={(e) => {
                        setCurrentInvoice(prev => ({ ...prev, customerEmail: e.target.value }));
                      }}
                      placeholder="customer@example.com"
                      className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-300"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">Customer GSTIN</Label>
                    <Input
                      value={currentInvoice.customerGSTIN || ''}
                      onChange={(e) => {
                        const customerGSTIN = e.target.value.toUpperCase();
                        setCurrentInvoice(prev => ({ ...prev, customerGSTIN, transactionType: classifyTransaction(prev.sellerGSTIN, customerGSTIN) }));
                      }}
                      placeholder="Enter GSTIN"
                      className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-300"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">Customer Address</Label>
                    <Input
                      value={currentInvoice.customerAddress || ''}
                      onChange={(e) => {
                        setCurrentInvoice(prev => ({ ...prev, customerAddress: e.target.value }));
                      }}
                      placeholder="Billing Address"
                      className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-300"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">E-Way Bill No.</Label>
                    <Input
                      value={currentInvoice.eWayBillNo}
                      onChange={(e) => {
                        setCurrentInvoice(prev => ({ ...prev, eWayBillNo: e.target.value }));
                      }}
                      placeholder="E-Way bill"
                      className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-300"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">{invoiceType === 'sales' ? 'Invoice' : 'Bill'} No.</Label>
                    <Input
                      value={currentInvoice.invoiceNo}
                      onChange={(e) => {
                        setCurrentInvoice(prev => ({ ...prev, invoiceNo: e.target.value }));
                      }}
                      className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-300"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">{invoiceType === 'sales' ? 'Invoice' : 'Bill'} Date</Label>
                    <Input
                      type="date"
                      value={currentInvoice.invoiceDate}
                      onChange={(e) => {
                        setCurrentInvoice(prev => ({ ...prev, invoiceDate: e.target.value }));
                      }}
                      className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-300"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-slate-800 text-sm font-semibold">State of Supply</Label>
                    <Select
                      value={currentInvoice.stateOfSupply}
                      onValueChange={(val) => {
                        const isInter = isInterStateTransaction(val, currentInvoice.businessState);
                        const recalculatedItems = currentInvoice.items.map(item => calculateLineItem(item, isInter) as InvoiceItem);
                        const totals = calculateInvoiceTotals(
                          recalculatedItems,
                          currentInvoice.shippingCharges,
                          currentInvoice.packagingCharges,
                          currentInvoice.freightCharges,
                          currentInvoice.adjustment,
                          val,
                          currentInvoice.businessState
                        );
                        setCurrentInvoice(prev => ({
                          ...prev,
                          stateOfSupply: val,
                          items: recalculatedItems,
                          subtotal: totals.subtotal,
                          totalTax: totals.totalTax,
                          totalSgst: totals.totalSgst,
                          totalCgst: totals.totalCgst,
                          totalIgst: totals.totalIgst,
                          total: totals.total,
                          balance: Math.max(0, totals.total - prev.paid)
                        }));
                      }}
                    >
                      <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-300">
                        <SelectValue placeholder="Select State" />
                      </SelectTrigger>
                      <SelectContent className="bg-white border border-slate-200 text-slate-900 max-h-[250px]">
                        {INDIAN_STATES.map(state => (
                          <SelectItem key={state} value={state}>{state}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </Card>

              {/* Add Items Section */}
              <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-5">
                <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <Package className="h-5 w-5 text-slate-800" />
                  Add Items
                </h2>

                <div className="space-y-4">
                  {/* Select from Inventory Stock */}
                  {inventoryItems.length > 0 && (
                    <div className="relative" ref={inventoryDropdownRef}>
                      <Label className="text-slate-800 text-sm mb-2 block font-semibold">Select from Inventory Stock</Label>
                      <div className="relative">
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                            <Input
                              value={inventorySearchTerm}
                              onChange={(e) => {
                                setInventorySearchTerm(e.target.value);
                                setIsInventoryDropdownOpen(true);
                              }}
                              onFocus={() => setIsInventoryDropdownOpen(true)}
                              placeholder="Search inventory by name, SKU, or category..."
                              className="pl-10 h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-300"
                            />
                          </div>
                          <button
                            onClick={() => setIsInventoryDropdownOpen(!isInventoryDropdownOpen)}
                            className="px-4 h-10 bg-slate-950 text-white rounded-xl transition-all flex items-center gap-2 hover:bg-slate-800"
                          >
                            <Database className="h-4 w-4" />
                            <span className="hidden md:inline">{inventoryItems.length} in stock</span>
                          </button>
                        </div>

                        {/* Inventory Dropdown */}
                        {isInventoryDropdownOpen && (
                          <div className="absolute z-50 w-full mt-2 bg-white border border-slate-200 rounded-xl shadow-xl max-h-64 overflow-y-auto">
                            {isLoadingInventory ? (
                              <div className="p-4 text-center text-slate-650">
                                <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2 text-slate-800" />
                                Loading inventory...
                              </div>
                            ) : filteredInventoryItems.length > 0 ? (
                              filteredInventoryItems.map((item) => (
                                <div
                                  key={item._id}
                                  className="w-full px-4 py-3 hover:bg-slate-100 transition-all border-b border-slate-100 last:border-b-0 flex items-center justify-between group"
                                >
                                  <div
                                    onClick={() => selectInventoryItem(item)}
                                    className="flex-1 cursor-pointer flex justify-between items-center mr-4"
                                  >
                                    <div>
                                      <p className="font-medium text-slate-900 group-hover:text-slate-950 transition-colors">{item.itemName}</p>
                                      <p className="text-xs text-slate-500">SKU: {item.sku} • {item.category}</p>
                                    </div>
                                    <div className="text-right">
                                      <p className="font-bold text-emerald-700">₹{item.price}</p>
                                      <p className="text-xs text-slate-500">{item.quantity} in stock</p>
                                    </div>
                                  </div>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={(e) => deleteInventoryItem(e, item._id)}
                                    className="text-slate-400 hover:text-red-650 hover:bg-red-50 rounded-full h-8 w-8 shrink-0"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              ))
                            ) : (
                              <div className="p-4 text-center text-slate-500">
                                No items found matching "{inventorySearchTerm}"
                              </div>
                            )}
                            {filteredInventoryItems.length > 0 && (
                              <button
                                onClick={() => setIsInventoryDropdownOpen(false)}
                                className="w-full py-2 text-xs text-slate-600 hover:text-slate-800 border-t border-slate-100"
                              >
                                Close
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="col-span-2 space-y-2">
                      <Label className="text-slate-800 text-sm font-semibold">Item Name *</Label>
                      <div className="flex gap-2">
                        <Input
                          value={newItem.itemName}
                          onChange={(e) => updateNewItemWithAutomation('itemName', e.target.value)}
                          placeholder="Enter item name"
                          className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-300"
                        />
                        <VoiceButton
                          onTranscript={(text) => setNewItem(prev => ({ ...prev, itemName: text }))}
                          onClear={() => setNewItem(prev => ({ ...prev, itemName: '' }))}
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-slate-800 text-sm font-semibold">Item Code</Label>
                      <Input
                        value={newItem.itemCode}
                        onChange={(e) => updateNewItemWithAutomation('itemCode', e.target.value)}
                        placeholder="SKU"
                        className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-300"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="text-slate-800 text-sm font-semibold">HSN / SAC Code</Label>
                      <div className="grid grid-cols-[88px_1fr] gap-2">
                        <Select value={newItem.codeType || 'HSN'} onValueChange={(val: 'HSN' | 'SAC') => setNewItem(prev => ({ ...prev, codeType: val }))}>
                          <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="bg-white border border-slate-200 text-slate-900">
                            <SelectItem value="HSN">HSN</SelectItem>
                            <SelectItem value="SAC">SAC</SelectItem>
                          </SelectContent>
                        </Select>
                        <Input
                          value={newItem.hsnCode}
                          onChange={(e) => setNewItem(prev => ({ ...prev, hsnCode: e.target.value }))}
                          placeholder={newItem.codeType === 'SAC' ? 'SAC' : 'HSN'}
                          className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-300"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
                    <div className="space-y-2">
                      <Label className="text-slate-800 text-sm font-semibold">
                        Qty {selectedInventoryMaxQty !== null && (
                          <span className="text-emerald-700 text-xs">(max: {selectedInventoryMaxQty})</span>
                        )}
                      </Label>
                      <ZeroClearInput
                        value={newItem.quantity}
                        onChangeValue={(_, val) => {
                          if (selectedInventoryMaxQty !== null && val > selectedInventoryMaxQty) {
                            toast.error(`Max available: ${selectedInventoryMaxQty}`);
                            setNewItem(prev => ({ ...prev, quantity: selectedInventoryMaxQty }));
                          } else {
                            setNewItem(prev => ({ ...prev, quantity: val }));
                          }
                        }}
                        allowDecimals={false}
                        defaultZeroValue="0"
                        className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-300"
                        placeholder="0"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="text-slate-800 text-sm font-semibold">Unit</Label>
                      <Select value={newItem.unit} onValueChange={(val) => setNewItem(prev => ({ ...prev, unit: val }))}>
                        <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-300">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-white border border-slate-200 text-slate-900">
                          {UNITS.map(unit => (
                            <SelectItem key={unit} value={unit}>{unit}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-slate-800 text-sm font-semibold">Price *</Label>
                      <ZeroClearInput
                        value={newItem.pricePerUnit}
                        onChangeValue={(_, num) => setNewItem(prev => ({ ...prev, pricePerUnit: num }))}
                        allowDecimals={true}
                        defaultZeroValue="0"
                        className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-300"
                        placeholder="0.00"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="text-slate-800 text-sm font-semibold">Disc %</Label>
                      <ZeroClearInput
                        value={newItem.discountPercent}
                        onChangeValue={(_, num) => setNewItem(prev => ({ ...prev, discountPercent: num }))}
                        allowDecimals={true}
                        max={100}
                        defaultZeroValue="0"
                        className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-300"
                        placeholder="0"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="text-slate-800 text-sm font-semibold">Tax %</Label>
                      <Select 
                        value={priceTaxMode === 'without_tax' ? "0" : (newItem.taxPercent?.toString() || "18")} 
                        onValueChange={(val) => setNewItem(prev => ({ ...prev, taxPercent: parseFloat(val) }))}
                        disabled={priceTaxMode === 'without_tax'}
                      >
                        <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-300">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-white border border-slate-200 text-slate-900">
                          {GST_SLABS.map(rate => (
                            <SelectItem key={rate} value={rate}>{rate}%</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-slate-800 text-sm font-semibold">Price Type</Label>
                      <Select
                        value={priceTaxMode}
                        onValueChange={(val: 'without_tax' | 'with_tax') => {
                          setPriceTaxMode(val);
                          if (val === 'without_tax') {
                            setNewItem(prev => ({ ...prev, priceWithTax: false, taxPercent: 0 }));
                          } else {
                            setNewItem(prev => ({
                              ...prev,
                              priceWithTax: false,
                              taxPercent: prev.taxPercent && prev.taxPercent > 0 ? prev.taxPercent : 18
                            }));
                          }
                        }}
                      >
                        <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-300">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-white border border-slate-200 text-slate-900">
                          <SelectItem value="without_tax">Without Tax</SelectItem>
                          <SelectItem value="with_tax">With Tax</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Item Preview with GST Breakdown */}
                  {newItem.itemName && newItem.pricePerUnit ? (
                    <div className="bg-slate-100 rounded-xl p-4 border border-slate-200 space-y-3">
                      {currentInvoice.stateOfSupply && (
                        <div className={`text-xs py-1.5 px-3 rounded-lg inline-block ${isInterStateTransaction()
                          ? 'bg-orange-100 text-orange-800 border border-orange-200'
                          : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          }`}>
                          {priceTaxMode === 'without_tax' || (itemPreview.taxAmount || 0) <= 0 ? (
                            <>
                              {isInterStateTransaction()
                                ? `Inter-State: ${currentInvoice.businessState || BUSINESS_STATE} → ${currentInvoice.stateOfSupply}`
                                : `Intra-State: ${currentInvoice.stateOfSupply}`
                              }
                              {' [Without Tax]'}
                            </>
                          ) : (
                            <>
                              {isInterStateTransaction()
                                ? `Inter-State: ${currentInvoice.businessState || BUSINESS_STATE} → ${currentInvoice.stateOfSupply} (IGST ${newItem.taxPercent || 0}%)`
                                : `Intra-State: ${currentInvoice.stateOfSupply} (SGST ${(newItem.taxPercent || 0) / 2}% + CGST ${(newItem.taxPercent || 0) / 2}%)`
                              }
                              {' [With Tax]'}
                            </>
                          )}
                        </div>
                      )}
                      <div className="flex justify-between items-center text-slate-800">
                        <div className="flex flex-wrap gap-3 text-sm">
                          <span>Disc: <span className="font-semibold">₹{(itemPreview.discountAmount || 0).toFixed(2)}</span></span>
                          {priceTaxMode !== 'without_tax' && (itemPreview.taxAmount || 0) > 0 && (
                            isInterStateTransaction() ? (
                              <span>IGST ({newItem.taxPercent || 0}%): <span className="font-semibold text-orange-700">₹{(itemPreview.igstAmount || 0).toFixed(2)}</span></span>
                            ) : (
                              <>
                                <span>SGST ({(newItem.taxPercent || 0) / 2}%): <span className="font-semibold text-emerald-700">₹{(itemPreview.sgstAmount || 0).toFixed(2)}</span></span>
                                <span>CGST ({(newItem.taxPercent || 0) / 2}%): <span className="font-semibold text-emerald-700">₹{(itemPreview.cgstAmount || 0).toFixed(2)}</span></span>
                              </>
                            )
                          )}
                        </div>
                        <span className="text-lg font-bold text-slate-950">₹{(itemPreview.amount || 0).toFixed(2)}</span>
                      </div>
                    </div>
                  ) : null}

                  <div className="flex gap-3">
                    <Button
                      onClick={addItemToInvoice}
                      className="flex-1 h-12 rounded-full bg-slate-950 font-semibold text-white transition-all duration-300 hover:bg-slate-800"
                    >
                      <Plus className="h-5 w-5 mr-2" />
                      Add Item
                    </Button>
                    <Button
                      variant="outline"
                      onClick={resetItemForm}
                      className="px-6 h-12 rounded-full border-slate-200 text-slate-700 hover:bg-slate-100"
                    >
                      Clear
                    </Button>
                  </div>
                </div>
              </Card>

              {/* Items Table */}
              {currentInvoice.items.length > 0 && (
                <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-5">
                  <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                    <Calculator className="h-5 w-5 text-slate-850" />
                    Items ({currentInvoice.items.length})
                  </h2>
                  <div className="overflow-x-auto">
                    {(() => {
                      const items = currentInvoice.items;
                      const anyTax = items.some(i => i.taxAmount > 0);
                      const anyDiscount = items.some(i => i.discountAmount > 0);
                      return (
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200">
                              <th className="text-left py-2.5 px-2 text-slate-700 font-bold">Item</th>
                              <th className="text-center py-2.5 px-2 text-slate-700 font-bold">Qty</th>
                              <th className="text-right py-2.5 px-2 text-slate-700 font-bold">Price</th>
                              {anyDiscount && <th className="text-right py-2.5 px-2 text-slate-700 font-bold">Disc.</th>}
                              {anyTax && <th className="text-right py-2.5 px-2 text-slate-700 font-bold">Tax %</th>}
                              {anyTax && <th className="text-right py-2.5 px-2 text-slate-700 font-bold">Tax Amt</th>}
                              <th className="text-right py-2.5 px-2 text-slate-700 font-bold">Amount</th>
                              <th className="text-center py-2.5 px-2 text-slate-700 font-bold"></th>
                            </tr>
                          </thead>
                          <tbody>
                            {items.map((item) => (
                              <tr key={item.id} className="border-b border-slate-100 hover:bg-slate-50">
                                <td className="py-3 px-2">
                                  <div className="flex items-center gap-2">
                                    <span className="text-slate-900 font-semibold">{item.itemName}</span>
                                    {item.stockReserved && (
                                      <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 text-[9px] font-bold rounded">STOCK</span>
                                    )}
                                  </div>
                                  <div className="text-slate-500 text-xs">{item.hsnCode || item.itemCode || ''}</div>
                                </td>
                                <td className="py-3 px-2 text-center text-slate-700 font-medium">{item.quantity}</td>
                                <td className="py-3 px-2 text-right text-slate-700 font-medium">₹{item.pricePerUnit.toFixed(2)}</td>
                                {anyDiscount && (
                                  <td className="py-3 px-2 text-right text-orange-600 font-medium">
                                    {item.discountAmount > 0 ? `₹${item.discountAmount.toFixed(2)}` : ''}
                                  </td>
                                )}
                                {anyTax && (
                                  <td className="py-3 px-2 text-right text-slate-600 text-xs">
                                    {item.taxAmount > 0
                                      ? item.isInterState
                                        ? `IGST ${item.igstRate}%`
                                        : `${item.sgstRate + item.cgstRate}%`
                                      : ''}
                                  </td>
                                )}
                                {anyTax && (
                                  <td className="py-3 px-2 text-right text-slate-600 font-medium">
                                    {item.taxAmount > 0 ? `₹${item.taxAmount.toFixed(2)}` : ''}
                                  </td>
                                )}
                                <td className="py-3 px-2 text-right font-bold text-slate-900">₹{item.amount.toFixed(2)}</td>
                                <td className="py-3 px-2 text-center">
                                  <button onClick={() => removeItem(item.id)} className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors">
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      );
                    })()}
                  </div>
                </Card>
              )}

              {/* Additional Charges Section */}
              <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-5">
                <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <Plus className="h-5 w-5 text-slate-800" />
                  Additional Charges
                </h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-slate-800 text-sm font-semibold">Shipping Charges</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm">₹</span>
                      <ZeroClearInput
                        value={currentInvoice.shippingCharges || 0}
                        onChangeValue={(_, val) => {
                          setCurrentInvoice(prev => {
                            const next = { ...prev, shippingCharges: val };
                            const computed = calculateInvoiceTotals(next.items, val, next.packagingCharges, next.freightCharges, next.adjustment);
                            return { ...next, ...computed, balance: computed.total - next.paid };
                          });
                        }}
                        allowDecimals={true}
                        defaultZeroValue="0"
                        className="pl-8 rounded-xl border-slate-200 text-slate-900 focus:border-slate-350"
                        placeholder="0.00"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-slate-800 text-sm font-semibold">Packaging Charges</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm">₹</span>
                      <ZeroClearInput
                        value={currentInvoice.packagingCharges || 0}
                        onChangeValue={(_, val) => {
                          setCurrentInvoice(prev => {
                            const next = { ...prev, packagingCharges: val };
                            const computed = calculateInvoiceTotals(next.items, next.shippingCharges, val, next.freightCharges, next.adjustment);
                            return { ...next, ...computed, balance: computed.total - next.paid };
                          });
                        }}
                        allowDecimals={true}
                        defaultZeroValue="0"
                        className="pl-8 rounded-xl border-slate-200 text-slate-900 focus:border-slate-350"
                        placeholder="0.00"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-slate-800 text-sm font-semibold">Freight/Other Charges</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm">₹</span>
                      <ZeroClearInput
                        value={currentInvoice.freightCharges || 0}
                        onChangeValue={(_, val) => {
                          setCurrentInvoice(prev => {
                            const next = { ...prev, freightCharges: val };
                            const computed = calculateInvoiceTotals(next.items, next.shippingCharges, next.packagingCharges, val, next.adjustment);
                            return { ...next, ...computed, balance: computed.total - next.paid };
                          });
                        }}
                        allowDecimals={true}
                        defaultZeroValue="0"
                        className="pl-8 rounded-xl border-slate-200 text-slate-900 focus:border-slate-350"
                        placeholder="0.00"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-slate-800 text-sm font-semibold">Adjustment</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm">₹</span>
                      <ZeroClearInput
                        value={currentInvoice.adjustment || 0}
                        onChangeValue={(_, val) => {
                          setCurrentInvoice(prev => {
                            const next = { ...prev, adjustment: val };
                            const computed = calculateInvoiceTotals(next.items, next.shippingCharges, next.packagingCharges, next.freightCharges, val);
                            return { ...next, ...computed, balance: computed.total - next.paid };
                          });
                        }}
                        allowDecimals={true}
                        defaultZeroValue="0"
                        className="pl-8 rounded-xl border-slate-200 text-slate-900 focus:border-slate-350"
                        placeholder="0.00"
                      />
                    </div>
                  </div>
                </div>
              </Card>

              {/* Notes & Terms Section */}
              <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-5">
                <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <FileText className="h-5 w-5 text-slate-800" />
                  Notes & Terms
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-slate-800 text-sm font-semibold">Customer Notes</Label>
                    <textarea
                      value={currentInvoice.notes || ""}
                      onChange={(e) => setCurrentInvoice(prev => ({ ...prev, notes: e.target.value }))}
                      placeholder="Thanks for your business. It was a pleasure working with you!"
                      className="w-full p-2.5 text-sm rounded-xl border border-slate-200 bg-white/80 text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-300"
                      rows={3}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-slate-800 text-sm font-semibold">Terms & Conditions</Label>
                    <textarea
                      value={currentInvoice.termsAndConditions || ""}
                      onChange={(e) => setCurrentInvoice(prev => ({ ...prev, termsAndConditions: e.target.value }))}
                      placeholder="Payment is due within 15 days of invoice date."
                      className="w-full p-2.5 text-sm rounded-xl border border-slate-200 bg-white/80 text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-300"
                      rows={3}
                    />
                  </div>
                </div>
              </Card>
            </div>

            {/* Right Column - Summary */}
            <div className="space-y-6 no-print">
              <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-5 sticky top-6">
                <h2 className="text-xl font-bold text-slate-950 mb-6 flex items-center gap-3">
                  <IndianRupee className="h-5 w-5 text-slate-900" />
                  Summary
                </h2>

                {/* Business State Info */}
                <div className="mb-4 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <p className="text-xs text-slate-600">Business State: <span className="text-slate-900 font-medium">{currentInvoice.businessState}</span></p>
                  {currentInvoice.stateOfSupply && (
                    <p className="text-xs text-slate-600 mt-1.5">
                      Customer State: <span className="text-slate-900 font-medium">{currentInvoice.stateOfSupply}</span>
                      <span className={`ml-2 px-2 py-0.5 rounded text-[10px] font-bold ${isInterStateTransaction() ? 'bg-orange-100 text-orange-800' : 'bg-emerald-100 text-emerald-800'}`}>
                        {isInterStateTransaction() ? 'INTER-STATE' : 'INTRA-STATE'}
                      </span>
                    </p>
                  )}
                </div>

                <div className="space-y-3">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-slate-600">Subtotal</span>
                    <span className="text-slate-900 font-medium">₹{currentInvoice.subtotal.toFixed(2)}</span>
                  </div>

                  {currentInvoice.totalSgst > 0 && (
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-600">SGST</span>
                      <span className="text-slate-900">₹{currentInvoice.totalSgst.toFixed(2)}</span>
                    </div>
                  )}
                  {currentInvoice.totalCgst > 0 && (
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-600">CGST</span>
                      <span className="text-slate-900">₹{currentInvoice.totalCgst.toFixed(2)}</span>
                    </div>
                  )}
                  {currentInvoice.totalIgst > 0 && (
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-600">IGST (18%)</span>
                      <span className="text-slate-900">₹{currentInvoice.totalIgst.toFixed(2)}</span>
                    </div>
                  )}

                  {currentInvoice.totalTax > 0 && (
                    <div className="flex justify-between items-center text-sm border-t border-slate-200 pt-2">
                      <span className="text-slate-600 font-semibold">Total Tax</span>
                      <span className="text-slate-900">₹{currentInvoice.totalTax.toFixed(2)}</span>
                    </div>
                  )}

                  {currentInvoice.shippingCharges > 0 && (
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-600">Shipping</span>
                      <span className="text-slate-900">₹{currentInvoice.shippingCharges.toFixed(2)}</span>
                    </div>
                  )}
                  {currentInvoice.packagingCharges > 0 && (
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-600">Packaging</span>
                      <span className="text-slate-900">₹{currentInvoice.packagingCharges.toFixed(2)}</span>
                    </div>
                  )}
                  {currentInvoice.freightCharges > 0 && (
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-600">Freight/Other</span>
                      <span className="text-slate-900">₹{currentInvoice.freightCharges.toFixed(2)}</span>
                    </div>
                  )}
                  {currentInvoice.adjustment !== 0 && (
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-600">Adjustment</span>
                      <span className={`font-medium ${currentInvoice.adjustment < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                        {currentInvoice.adjustment < 0 ? '-' : ''}₹{Math.abs(currentInvoice.adjustment).toFixed(2)}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between items-center py-3 border-t border-slate-200">
                    <span className="text-slate-900 font-bold text-lg">Grand Total</span>
                    <span className="text-2xl font-black text-slate-950">
                      ₹{currentInvoice.total.toFixed(2)}
                    </span>
                  </div>

                  <div className="flex justify-between items-center py-2 border-t border-slate-200">
                    <span className="text-slate-600 font-semibold">Balance</span>
                    <span className={`text-xl font-bold ${currentInvoice.balance > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                      ₹{currentInvoice.balance.toFixed(2)}
                    </span>
                  </div>

                  {currentInvoice.balance > 0 && (
                    <div className="flex items-center justify-between text-rose-700 text-sm bg-rose-50 p-2.5 rounded-lg border border-rose-100 font-medium">
                      <div className="flex items-center gap-2">
                        <AlertCircle className="h-4 w-4" />
                        <span>Due: ₹{currentInvoice.balance.toFixed(2)}</span>
                      </div>
                      <span className="text-xs font-bold uppercase tracking-wider bg-rose-100 text-rose-800 px-2 py-0.5 rounded-full border border-rose-200">
                        Unpaid
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-4 border-t border-slate-200 space-y-2">
                  {currentInvoice.paid > 0 && (
                    <div className="flex justify-between items-center text-sm mb-2">
                      <span className="text-slate-600 font-semibold">Amount Paid</span>
                      <span className="font-semibold text-emerald-600">₹{currentInvoice.paid.toFixed(2)}</span>
                    </div>
                  )}
                  {(currentInvoice.paymentMethod || currentInvoice.saleType) && (
                    <div className="flex justify-between items-center text-xs text-slate-600 mb-2">
                      <span>Payment Method</span>
                      <span className="font-semibold uppercase tracking-wider text-slate-900">
                        {String(currentInvoice.paymentMethod || currentInvoice.saleType).replace(/_/g, ' ')}
                      </span>
                    </div>
                  )}
                  <Button
                    onClick={() => {
                      if (currentInvoice.items.length === 0) {
                        toast.error("Please add at least one item before recording payment.");
                        return;
                      }
                      setSelectedPaymentInvoiceId(null);
                      setPaymentForm(prev => ({
                        ...prev,
                        amount: currentInvoice.paid > 0 ? currentInvoice.paid : currentInvoice.total,
                        paymentMethod: (currentInvoice.saleType || currentInvoice.paymentMethod || 'cash').toLowerCase()
                      }));
                      setIsRecordPaymentOpen(true);
                    }}
                    className={`w-full text-white rounded-xl py-6 font-bold shadow-sm transition-all ${
                      isPaymentRecorded
                        ? "bg-emerald-600 hover:bg-emerald-700"
                        : "bg-slate-950 hover:bg-slate-800"
                    }`}
                  >
                    <CreditCard className="h-5 w-5 mr-2" />
                    {isPaymentRecorded ? "Edit / Update Payment" : "Record Payment"}
                  </Button>
                  <Button onClick={printInvoice} variant="outline" className="w-full bg-white/60 border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl py-6 font-bold">
                    <Printer className="h-5 w-5 mr-2" />
                    Print Invoice
                  </Button>
                </div>

                {/* Template Selection */}
                <div className="mt-4 pt-4 border-t border-slate-200 space-y-1.5">
                  <Label className="text-slate-800 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <Layout className="h-3.5 w-3.5 text-slate-800" />
                    Invoice Theme Template
                  </Label>
                  <Select 
                    value={selectedTemplateId} 
                    onValueChange={(val) => {
                      if (val !== "none") {
                        setSelectedTemplateId(val);
                        setCurrentInvoice(prev => ({ ...prev, templateId: val }));
                      }
                    }}
                  >
                    <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white text-slate-900 focus:border-slate-350">
                      <SelectValue placeholder="Select Template" />
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-slate-250 text-slate-900 max-h-48 overflow-y-auto">
                      {userTemplates.length === 0 ? (
                        <SelectItem value="none" disabled>No templates. Using default.</SelectItem>
                      ) : (
                        userTemplates.map(t => (
                          <SelectItem key={t._id} value={t._id}>
                            {t.name} {t.isDefault ? "(Default)" : ""}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>

                {/* Action Buttons */}
                <div className="mt-6 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      onClick={() => saveInvoice('draft')}
                      disabled={isSaving || !isDraftInvoice(currentInvoice)}
                      variant="outline"
                      className="h-12 rounded-xl bg-white border-slate-200 text-slate-900 font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Save Draft
                    </Button>
                    <Button
                      onClick={() => {
                        const isCreditSale = String(currentInvoice.saleType || currentInvoice.paymentMethod || '').toLowerCase() === 'credit';
                        if (!isPaymentRecorded && !lastSavedId && !isCreditSale) {
                          toast.error("Please record payment before saving invoice.");
                          setSelectedPaymentInvoiceId(null);
                          setPaymentForm(prev => ({
                            ...prev,
                            amount: currentInvoice.total,
                            paymentMethod: (currentInvoice.saleType || currentInvoice.paymentMethod || 'cash').toLowerCase()
                          }));
                          setIsRecordPaymentOpen(true);
                          return;
                        }
                        saveInvoice('sent');
                      }}
                      disabled={isSaving || currentInvoice.items.length === 0 || (!isPaymentRecorded && !lastSavedId && String(currentInvoice.saleType || currentInvoice.paymentMethod || '').toLowerCase() !== 'credit')}
                      className={`h-12 rounded-xl font-semibold transition-all duration-300 ${
                        !isPaymentRecorded && !lastSavedId && String(currentInvoice.saleType || currentInvoice.paymentMethod || '').toLowerCase() !== 'credit'
                          ? "bg-slate-200 text-slate-400 cursor-not-allowed hover:bg-slate-200"
                          : "bg-slate-950 text-white hover:bg-slate-800"
                      }`}
                    >
                      {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                      Save Invoice
                    </Button>
                  </div>

                  {!isPaymentRecorded && !lastSavedId && currentInvoice.items.length > 0 && String(currentInvoice.saleType || currentInvoice.paymentMethod || '').toLowerCase() !== 'credit' && (
                    <div className="flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                      <CreditCard className="h-3.5 w-3.5 text-amber-600" />
                      <span>Record payment above (Cash, UPI, Credit, etc.) to enable Save Invoice</span>
                    </div>
                  )}




                  <div className="grid grid-cols-1 gap-2">
                    <Button
                      onClick={() => {
                        resetForm();
                        toast.info("Invoice form cleared");
                      }}
                      variant="outline"
                      className="h-10 rounded-xl bg-white/60 border-slate-200 text-rose-700 hover:bg-rose-50 hover:border-rose-200 font-semibold"
                    >
                      <Trash2 className="h-4 w-4 mr-1.5" />
                      Clear Form
                    </Button>
                  </div>

                  <button
                    onClick={shareOnWhatsApp}
                    className="w-full py-3 bg-[#25D366] text-white rounded-full font-bold hover:bg-[#20ba56] transition-all duration-300 flex items-center justify-center gap-2 shadow-sm"
                  >
                    <MessageCircle className="h-5 w-5" />
                    Share on WhatsApp
                  </button>
                </div>
              </Card>
            </div>

            {/* Print Preview Copy */}
            {currentInvoice.items.length > 0 && (
              <div className="lg:col-span-3 mt-8">
                <div className="flex justify-between items-center mb-4 no-print">
                  <h3 className="text-xl font-bold text-slate-950">Invoice Live Preview</h3>
                  <div className="flex gap-2">
                    <Button
                      onClick={printInvoice}
                      size="sm"
                      variant="outline"
                      className="rounded-xl border-slate-200 bg-white text-slate-800 hover:bg-slate-50 flex items-center gap-1.5"
                    >
                      <Printer className="h-4 w-4 text-indigo-600" />
                      Print / PDF
                    </Button>
                  </div>
                </div>

                <div id="invoice-official-copy">
                  <InvoiceTemplateRenderer
                    invoice={currentInvoice}
                    templateConfig={activeTemplateConfig}
                    layoutKey={activeTemplateConfig?.layout}
                  />                </div>
              </div>
            )}
          </div>
        )}

        {/* OCR Tab */}
        {activeTab === 'ocr' && (
          <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-8 shadow-sm">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-950 mb-4 flex items-center gap-3">
              <Camera className="h-6 w-6 text-slate-900" />
              Invoice OCR Scanner
            </h2>
            <p className="text-slate-600 mb-6">
              Capture or upload invoice images to automatically extract vendor details, line items, taxes, and totals using AI-powered OCR.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                <div className="flex items-center gap-2 mb-2">
                  <Camera className="h-4 w-4 text-slate-800" />
                  <span className="text-slate-900 font-bold text-sm">Capture / Upload</span>
                </div>
                <p className="text-slate-600 text-xs">Scan with camera or upload invoice images & PDFs</p>
              </div>
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                <div className="flex items-center gap-2 mb-2">
                  <Sparkles className="h-4 w-4 text-amber-600" />
                  <span className="text-slate-900 font-bold text-sm">AI Extract & Share</span>
                </div>
                <p className="text-slate-600 text-xs">Auto-enhanced, AI auto-fill, download PDF, share via WhatsApp</p>
              </div>
            </div>

            <DocScanner
              onTextExtracted={(text) => {
                setOcrText(text);
                const parsed = parseInvoiceText(text);
                if (parsed.items.length > 0 || parsed.invoiceNumber || parsed.customerName) {
                  const newInvoiceItems = parsed.items.map(item => {
                    const automation = getAutomatedCode(item.product, '');
                    const taxPct = automation?.gstRate || 18;
                    const calculated = calculateItemAmounts({
                      ...newItem,
                      itemName: item.product,
                      codeType: automation?.codeType || 'HSN',
                      hsnCode: automation?.code || '',
                      quantity: item.quantity,
                      unit: 'Pcs',
                      pricePerUnit: item.rate,
                      priceWithTax: false,
                      taxPercent: taxPct
                    });
                    return {
                      id: Math.random().toString(36).substr(2, 9),
                      itemName: item.product,
                      itemCode: '',
                      codeType: automation?.codeType || 'HSN',
                      hsnCode: automation?.code || '',
                      quantity: item.quantity,
                      unit: 'Pcs',
                      pricePerUnit: item.rate,
                      priceWithTax: false,
                      discountPercent: 0,
                      discountAmount: 0,
                      taxPercent: taxPct,
                      ...calculated
                    };
                  });

                  const newTotal = newInvoiceItems.reduce((sum, item) => sum + item.amount, 0);

                  setCurrentInvoice(prev => ({
                    ...prev,
                    invoiceNo: parsed.invoiceNumber || prev.invoiceNo,
                    partyName: parsed.customerName || prev.partyName,
                    invoiceDate: parsed.invoiceDate || prev.invoiceDate,
                    items: newInvoiceItems.length > 0 ? newInvoiceItems : prev.items,
                    total: newInvoiceItems.length > 0 ? newTotal : prev.total,
                    balance: newInvoiceItems.length > 0 ? newTotal - prev.paid : prev.balance
                  }));

                  toast.success("Data extracted! Go to Create tab to review.");
                }
              }}
              onImageProcessed={(imageData) => {
                setUploadedImage(imageData);
              }}
            />
            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <Button
                onClick={() => {
                  const gstJson = buildGstPortalJson(currentInvoice, ocrText);
                  setCurrentInvoice(prev => ({ ...prev, ocrJson: gstJson }));
                  downloadJsonFile(`gst-export-${currentInvoice.invoiceNo}.json`, gstJson);
                  toast.success("GST portal JSON exported for GSTR-1, GSTR-2B, and GSTR-3B.");
                }}
                className="rounded-full bg-slate-950 text-white hover:bg-slate-800"
              >
                <Download className="mr-2 h-4 w-4" />
                Export GST JSON
              </Button>
              <Button
                variant="outline"
                onClick={() => setActiveTab('create')}
                className="rounded-full border-slate-200 bg-white/80 text-slate-800 hover:bg-white"
              >
                Review Invoice
              </Button>
            </div>
          </Card>
        )}

        {/* Voice Tab */}
        {activeTab === 'voice' && (
          <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-8 shadow-sm">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-950 mb-6 flex items-center gap-3">
              <Mic className="h-6 w-6 text-slate-900" />
              Voice Dictation Mode
            </h2>
            <p className="text-slate-600 mb-8">
              Dictate your invoice details naturally. Mention invoice number, customer name, and items with quantities and rates.
            </p>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="space-y-6">
                <div className="border border-slate-200 rounded-[24px] p-12 text-center bg-slate-50">
                  <div className="flex flex-col items-center gap-6">
                    <VoiceButton
                      onTranscript={(text) => setVoiceTranscript(prev => prev + " " + text)}
                      onClear={() => setVoiceTranscript("")}
                      size="lg"
                      className="scale-150 mb-4"
                    />
                    <div>
                      <p className="text-xl font-bold text-slate-900 mb-2">Hold the mic to speak</p>
                      <p className="text-sm text-slate-500">
                        Try: "Invoice number INV-101, customer John Doe, add item Table quantity 2 rate 5000"
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={handleApplyVoiceData}
                    disabled={!voiceTranscript || isProcessingVoice}
                    className={`flex-1 h-14 rounded-full font-bold flex items-center justify-center gap-3 transition-all duration-300 ${!voiceTranscript || isProcessingVoice
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      : 'bg-slate-950 text-white hover:bg-slate-800'
                      }`}
                  >
                    {isProcessingVoice ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}
                    Apply Voice Data
                  </button>
                  <button
                    onClick={() => setVoiceTranscript("")}
                    className="px-6 py-4 bg-white border border-slate-200 text-slate-850 rounded-[24px] font-medium hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition-colors"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                <label className="block text-sm font-semibold text-slate-800">Live Transcript Preview</label>
                <div className="border border-slate-200 rounded-[24px] p-6 bg-slate-50 min-h-[300px]">
                  <textarea
                    value={voiceTranscript}
                    onChange={(e) => setVoiceTranscript(e.target.value)}
                    placeholder="Transcript will appear here..."
                    className="w-full h-full min-h-[250px] bg-transparent text-slate-900 font-medium resize-none focus:outline-none placeholder:text-slate-400"
                  />
                </div>
              </div>
            </div>

            <div className="mt-8 p-5 rounded-[24px] bg-slate-100/60 border border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 mb-3 flex items-center gap-2">
                <Shield className="h-4 w-4 text-slate-700" />
                Voice Command Tips
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm text-slate-700">
                <div>
                  <p className="font-bold text-slate-900">Invoice No:</p>
                  <p className="font-mono text-xs">"invoice number ABC-123"</p>
                </div>
                <div>
                  <p className="font-bold text-slate-900">Customer:</p>
                  <p className="font-mono text-xs">"customer name Jane Smith"</p>
                </div>
                <div>
                  <p className="font-bold text-slate-900">Adding Items:</p>
                  <p className="font-mono text-xs">"item Laptop quantity 1 price 45000"</p>
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* History Tab */}
        {activeTab === 'history' && (
          <div className="space-y-8">
            <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-8 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight text-slate-950 flex items-center gap-3">
                    <Eye className="h-6 w-6 text-slate-900" />
                    Invoice History
                  </h2>
                  <p className="text-slate-500 mt-1">{filteredHistory.length} invoice{filteredHistory.length !== 1 ? 's' : ''} recorded</p>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <div className="flex gap-2">
                    {(['all', 'sales', 'purchase'] as const).map(f => (
                      <button
                        key={f}
                        onClick={() => setHistoryFilter(f)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-all ${
                          historyFilter === f
                            ? 'bg-slate-900 text-white shadow-sm'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {f === 'all' ? 'All' : f === 'sales' ? 'Sales' : 'Purchase'}
                      </button>
                    ))}
                  </div>
                  <div className="relative">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500" />
                    <input
                      type="text"
                      placeholder="Search invoices..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-12 pr-4 py-2.5 h-11 border border-slate-200 text-slate-900 rounded-[14px] focus:ring-2 focus:ring-slate-350 focus:border-slate-350 w-full sm:w-64"
                    />
                  </div>
                  <Button
                    onClick={exportHistoryToCSV}
                    className="h-11 px-4 rounded-[14px] bg-slate-950 hover:bg-slate-800 text-white font-bold flex items-center gap-2 shadow-sm transition-all"
                  >
                    <Download className="h-4 w-4" />
                    Export CSV
                  </Button>
                </div>
              </div>

              {filteredHistory.length > 0 ? (
                <div className="grid gap-4">
                  {filteredHistory.map((invoice, index) => (
                    <div
                      key={invoice.invoiceNo + index}
                      className="rounded-[24px] border border-white/55 bg-white/42 p-5 hover:border-slate-300 transition-all shadow-sm"
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-3 mb-2">
                            <h3 className="font-bold text-lg text-slate-900">{invoice.invoiceNo}</h3>
                            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                              invoice.type === 'sales'
                                ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}>
                              {invoice.type === 'sales' ? 'SALES INVOICE' : 'PURCHASE BILL'}
                            </span>
                            {isDraftInvoice(invoice) && (
                              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                DRAFT
                              </span>
                            )}
                            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-100">
                              {invoice.transactionType || 'B2C'}
                            </span>
                          </div>
                          <p className="text-slate-650 text-sm">
                            {invoice.type === 'purchase' ? 'Supplier: ' : 'Customer: '}{invoice.partyName} | {invoice.invoiceDate}
                          </p>
                          <p className="text-slate-500 text-xs mt-1">
                            {invoice.items.length} items | {invoice.saleType?.toUpperCase() || 'CASH'} | {invoice.invoiceSize || 'A4'}
                            {invoice.dueReminderDate ? ` | Reminder: ${invoice.dueReminderDate}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center justify-between md:justify-end gap-3">
                          <div className="text-right flex flex-col items-end gap-1">
                            <p className="text-xl font-extrabold text-slate-950">
                              ₹{invoice.total.toFixed(2)}
                            </p>
                            <div className="flex items-center gap-1.5 text-xs font-semibold">
                              {invoice.balance <= 0 ? (
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold">
                                  Paid: ₹{invoice.total.toFixed(2)}
                                </span>
                              ) : (
                                <>
                                  {invoice.paid > 0 ? (
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      Paid: ₹{invoice.paid.toFixed(2)}
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 font-bold uppercase text-[10px]">
                                      Unpaid
                                    </span>
                                  )}
                                  <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 font-bold">
                                    Due: ₹{invoice.balance.toFixed(2)}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          {invoice.balance > 0 && (
                            <Button
                              size="sm"
                              onClick={() => {
                                const id = (invoice as any).id || (invoice as any)._id || invoice.invoiceNo;
                                setSelectedPaymentInvoiceId(id);
                                setPaymentForm(prev => ({
                                  ...prev,
                                  amount: invoice.balance,
                                  paymentMethod: (
                                    (invoice.saleType || invoice.paymentMethod) &&
                                    String(invoice.saleType || invoice.paymentMethod).toLowerCase() !== 'credit'
                                      ? String(invoice.saleType || invoice.paymentMethod).toLowerCase()
                                      : 'cash'
                                  )
                                }));
                                setIsRecordPaymentOpen(true);
                              }}
                              className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              Pay
                            </Button>
                          )}
                          {isDraftInvoice(invoice) && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                editHistoryInvoice(invoice);
                              }}
                              className="rounded-full border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 font-bold flex items-center gap-1.5 shadow-sm"
                            >
                              <Edit className="h-3.5 w-3.5" />
                              Continue Draft
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              const id = (invoice as any).id || (invoice as any)._id || invoice.invoiceNo;
                              if (invoice.type === "purchase") {
                                window.open(`/purchase-invoice/view/${id}`, "_blank");
                              } else {
                                window.open(`/invoice/view/${id}`, "_blank");
                              }                            }}
                            className="rounded-full border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            title="View / Print"
                          >
                            <Printer className="mr-1.5 h-4 w-4" />
                            Print
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => shareOnWhatsApp(invoice)}
                            className="rounded-full border-green-200 bg-green-50 text-green-700 hover:bg-green-100"
                          >
                            <MessageCircle className="mr-1.5 h-4 w-4" />
                            WhatsApp
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              const id = (invoice as any).id || (invoice as any)._id || invoice.invoiceNo;
                              if (invoice.type === 'purchase') {
                                window.open(`/purchase-invoice/view/${id}?download=true`, '_blank');
                              } else {
                                window.open(`/invoice/view/${id}?download=true`, '_blank');
                              }
                            }}
                            className="rounded-full border-amber-200 bg-amber-50/50 text-amber-800 hover:bg-amber-100"
                            title="Download PDF"
                          >
                            <Download className="mr-1.5 h-4 w-4" />
                            PDF
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setInvoiceToDelete(invoice)}
                            className="rounded-full border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="mr-1.5 h-4 w-4" />
                            Delete
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-16">
                  <FileText className="h-16 w-16 text-slate-400 mx-auto mb-4" />
                  <p className="text-slate-800 text-lg">No invoices found</p>
                  <p className="text-slate-600 text-sm">Create your first invoice to see it here</p>
                </div>
              )}
            </Card>
          </div>
        )}
      </main>

      <div className="mt-8 text-center">
        <p className="text-slate-500 text-sm backdrop-blur-md inline-block px-6 py-2 rounded-full border border-white/40 bg-white/30">
          Powered by SHREE ANDAL AI SOFTWARE SOLUTIONS (OPC) PRIVATE LIMITED ✨
        </p>
      </div>

      {isAddCustomerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-[32px] border border-slate-100 shadow-2xl p-6 w-full max-w-lg animate-in fade-in zoom-in duration-200">
            <div className="flex justify-between items-center pb-4 border-b border-slate-100">
              <h3 className="text-xl font-bold text-slate-900">Add New Customer</h3>
              <button onClick={() => setIsAddCustomerOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-6 w-6" />
              </button>
            </div>
            <div className="mt-4 space-y-4 max-h-[70vh] overflow-y-auto pr-1">
              <div className="space-y-1.5">
                <Label className="text-slate-800 text-sm font-semibold">Customer Name *</Label>
                <Input
                  value={newCustomerForm.name}
                  onChange={(e) => setNewCustomerForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="Search or enter name"
                  className="rounded-xl border-slate-200 text-slate-900"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-slate-800 text-sm font-semibold">Phone No.</Label>
                <Input
                  value={newCustomerForm.phone}
                  onChange={(e) => setNewCustomerForm(prev => ({ ...prev, phone: e.target.value }))}
                  placeholder="Phone number"
                  className="rounded-xl border-slate-200 text-slate-900"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-slate-800 text-sm font-semibold">Customer Email</Label>
                <Input
                  value={newCustomerForm.email}
                  onChange={(e) => setNewCustomerForm(prev => ({ ...prev, email: e.target.value }))}
                  placeholder="customer@example.com"
                  className="rounded-xl border-slate-200 text-slate-900"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-slate-800 text-sm font-semibold">Customer GSTIN</Label>
                <Input
                  value={newCustomerForm.gstin}
                  onChange={(e) => setNewCustomerForm(prev => ({ ...prev, gstin: e.target.value.toUpperCase() }))}
                  placeholder="Enter GSTIN"
                  className="rounded-xl border-slate-200 text-slate-900 uppercase"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-slate-800 text-sm font-semibold">Customer Address</Label>
                <Input
                  value={newCustomerForm.billingAddress}
                  onChange={(e) => setNewCustomerForm(prev => ({ ...prev, billingAddress: e.target.value }))}
                  placeholder="Billing Address"
                  className="rounded-xl border-slate-200 text-slate-900"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
              <Button variant="outline" onClick={() => setIsAddCustomerOpen(false)} className="rounded-full">Cancel</Button>
              <Button onClick={handleCreateCustomer} className="rounded-full bg-slate-950 text-white hover:bg-slate-850">Create Customer</Button>
            </div>
          </div>
        </div>
      )}

      {isRecordPaymentOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-[32px] border border-slate-100 shadow-2xl p-6 w-full max-w-md animate-in fade-in zoom-in duration-200">
            <div className="flex justify-between items-center pb-4 border-b border-slate-100">
              <h3 className="text-xl font-bold text-slate-900">Record Payment</h3>
              <button onClick={() => setIsRecordPaymentOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-6 w-6" />
              </button>
            </div>
            <div className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <Label className="text-slate-800 text-sm font-semibold">Payment Amount *</Label>
                  {paymentForm.paymentMethod === 'credit' && (
                    <span className="text-[11px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                      Credit Sale (Unpaid: ₹0 Paid)
                    </span>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm">₹</span>
                  <ZeroClearInput
                    value={paymentForm.amount}
                    onChangeValue={(_, num) => setPaymentForm(prev => ({ ...prev, amount: num }))}
                    allowDecimals={true}
                    defaultZeroValue="0"
                    className="pl-8 rounded-xl border-slate-200 font-bold text-slate-900"
                    placeholder="0.00"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-slate-800 text-sm font-semibold">Payment Date</Label>
                  <Input
                    type="date"
                    value={paymentForm.paymentDate}
                    onChange={(e) => setPaymentForm(prev => ({ ...prev, paymentDate: e.target.value }))}
                    className="rounded-xl border-slate-200 text-xs text-slate-900"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-slate-800 text-sm font-semibold">Method</Label>
                  <Select
                    value={paymentForm.paymentMethod}
                    onValueChange={(val) => {
                      const isCred = val === 'credit';
                      setPaymentForm(prev => ({
                        ...prev,
                        paymentMethod: val,
                        amount: isCred ? 0 : (prev.amount === 0 ? (selectedPaymentInvoiceId ? (invoiceHistory.find(i => String(i.id || i._id) === String(selectedPaymentInvoiceId))?.balance || 0) : currentInvoice.total) : prev.amount)
                      }));
                    }}
                  >
                    <SelectTrigger className="rounded-xl border-slate-200 text-slate-900">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white text-slate-900 border-slate-200">
                      <SelectItem value="cash">Cash</SelectItem>
                      <SelectItem value="upi">UPI</SelectItem>
                      <SelectItem value="card">Card</SelectItem>
                      <SelectItem value="credit">Credit (Unpaid)</SelectItem>
                      <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                      <SelectItem value="credit_card">Credit Card</SelectItem>
                      <SelectItem value="cheque">Cheque</SelectItem>
                      <SelectItem value="netbanking">Netbanking</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-slate-800 text-sm font-semibold">Deposit To</Label>
                <Input
                  value={paymentForm.depositAccount}
                  onChange={(e) => setPaymentForm(prev => ({ ...prev, depositAccount: e.target.value }))}
                  placeholder="e.g. Cash/Bank"
                  className="rounded-xl border-slate-200 text-slate-900"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-slate-800 text-sm font-semibold">Reference Number</Label>
                <Input
                  value={paymentForm.referenceNumber}
                  onChange={(e) => setPaymentForm(prev => ({ ...prev, referenceNumber: e.target.value }))}
                  placeholder="Transaction/Cheque ID"
                  className="rounded-xl border-slate-200 text-slate-900"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-slate-800 text-sm font-semibold">Notes</Label>
                <textarea
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="Internal receipt description"
                  className="w-full p-2.5 text-sm rounded-xl border border-slate-200 text-slate-900 focus:outline-none"
                  rows={2}
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
              <Button variant="outline" onClick={() => setIsRecordPaymentOpen(false)} className="rounded-full">Cancel</Button>
              <Button onClick={handleRecordPaymentSubmit} className="rounded-full bg-slate-950 text-white hover:bg-slate-850">Apply Payment</Button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Invoice Confirmation Modal */}
      <AlertDialog open={!!invoiceToDelete} onOpenChange={(open) => { if (!open) setInvoiceToDelete(null); }}>
        <AlertDialogContent className="liquid-panel rounded-[28px] border-white/60 p-6 max-w-lg bg-white/95 backdrop-blur-xl shadow-2xl">
          <AlertDialogHeader>
            <div className="flex items-center gap-3 text-rose-600 mb-1">
              <div className="p-2.5 rounded-full bg-rose-100 text-rose-600">
                <Trash2 className="h-6 w-6" />
              </div>
              <AlertDialogTitle className="text-xl font-bold text-slate-900">
                Delete Invoice {invoiceToDelete?.invoiceNo || invoiceToDelete?.invoiceNumber}?
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-slate-600 space-y-3 pt-2">
              <p className="text-sm font-medium">
                Are you sure you want to delete this invoice? The following updates will be applied:
              </p>

              {invoiceToDelete && (
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2 text-xs">
                  <div className="flex justify-between items-center text-slate-700">
                    <span className="font-semibold">Customer / Party:</span>
                    <span className="font-bold text-slate-900">{invoiceToDelete.partyName || invoiceToDelete.customerName || 'Cash Customer'}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-700">
                    <span className="font-semibold">Total Amount:</span>
                    <span className="font-bold text-slate-900">₹{Number(invoiceToDelete.total || invoiceToDelete.grandTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between items-center text-emerald-700">
                    <span className="font-semibold">Paid Amount (Bookkeeping Income):</span>
                    <span className="font-bold">₹{Number(invoiceToDelete.paid !== undefined ? invoiceToDelete.paid : (invoiceToDelete.amountPaid || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between items-center text-rose-700">
                    <span className="font-semibold">Outstanding Due (Dashboard Receivables):</span>
                    <span className="font-bold">₹{Number(invoiceToDelete.balance !== undefined ? invoiceToDelete.balance : (invoiceToDelete.balanceDue || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>
              )}

              <ul className="text-xs space-y-1.5 list-disc pl-4 text-slate-600">
                <li>Permanently removes this invoice from history and database records.</li>
                <li>Deducts linked <strong>Sales Income (₹{Number(invoiceToDelete?.paid !== undefined ? invoiceToDelete?.paid : (invoiceToDelete?.amountPaid || 0)).toFixed(2)})</strong> from Bookkeeping.</li>
                <li>Recalculates and updates <strong>Total Receivables & Revenue</strong> on Dashboard.</li>
                <li className="text-rose-600 font-semibold">This action cannot be undone. Do you wish to proceed?</li>
              </ul>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 gap-2 sm:gap-2">
            <AlertDialogCancel
              disabled={isDeletingInvoice}
              onClick={() => setInvoiceToDelete(null)}
              className="rounded-full border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold"
            >
              Cancel
            </AlertDialogCancel>
            <Button
              disabled={isDeletingInvoice}
              onClick={confirmDeleteInvoice}
              className="rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-2 shadow-md shadow-rose-600/20"
            >
              {isDeletingInvoice ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4" />
                  Yes, Delete Invoice
                </>
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AutomationInvoice;

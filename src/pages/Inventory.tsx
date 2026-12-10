/* eslint-disable react-hooks/exhaustive-deps */
import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { VoiceButton } from "@/components/ui/VoiceButton";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ZeroClearInput } from "@/components/ui/zero-clear-input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { ArrowLeft, Plus, Trash2, Package, Search, Archive, ShoppingCart, Loader2, Shield, Mic, Save, FileText, Calculator, IndianRupee, AlertCircle, Download, Printer, Copy, MessageCircle, Share2, Layout, Check, Edit, Edit3, Star, Palette, Eye, Settings, Sliders, Building2, User, PenTool, FolderOpen, Image as ImageIcon, CheckCircle, Calendar, CreditCard, X } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { parseVoiceInventoryText } from "@/lib/voiceInventoryParser";
import { API_BASE_URL } from "@/lib/api";
import { generateTemplateInvoicePDF, getTemplateLayoutKey } from "@/components/invoice-templates";
import { STANDARD_PURCHASE_TEMPLATES, getPurchaseLayoutKey } from "./PurchaseInvoiceTemplates";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface InventoryItem {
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

interface SaleItem {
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

interface PurchaseItem {
    id: string;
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
    sgstRate: number;
    sgstAmount: number;
    cgstRate: number;
    cgstAmount: number;
    igstRate: number;
    igstAmount: number;
    isInterState: boolean;
    amount: number;
}

interface PurchaseInvoice {
    type: 'purchase';
    customerType: 'B2B' | 'B2C';
    customerName: string;
    customerPhone: string;
    customerGstin: string;
    supplierName: string;
    phone: string;
    gstin: string;
    billNo: string;
    billDate: string;
    paymentMethod: string;
    invoiceSize: 'A4' | 'A5';
    invoiceFormat: 'Supermarket' | 'Hotel' | 'Stationery Shop';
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

const BUSINESS_STATE = "Tamil Nadu";

const INDIAN_STATES = [
    "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar",
    "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa",
    "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka",
    "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur",
    "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan",
    "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"
];

const Inventory = () => {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState("items");
    const [activeSubTab, setActiveSubTab] = useState<"instock" | "sold">("instock");

    const [items, setItems] = useState<InventoryItem[]>([]);
    const [sales, setSales] = useState<SaleItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");

    // Custom Category State
    const [customCategories, setCustomCategories] = useState<{ _id: string, name: string }[]>([]);
    const [isAddingCategory, setIsAddingCategory] = useState(false);
    const [newCategoryName, setNewCategoryName] = useState("");
    const [isSavingCategory, setIsSavingCategory] = useState(false);
    const [categoryToDelete, setCategoryToDelete] = useState<string | null>(null);
    const [isCategoryDeleteDialogOpen, setIsCategoryDeleteDialogOpen] = useState(false);
    const [itemToDelete, setItemToDelete] = useState<string | null>(null);
    const [isItemDeleteDialogOpen, setIsItemDeleteDialogOpen] = useState(false);

    // Sell Dialog State
    const [isSellDialogOpen, setIsSellDialogOpen] = useState(false);
    const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
    const [sellQuantity, setSellQuantity] = useState("1");
    const [sellStateOfSupply, setSellStateOfSupply] = useState("");
    const [isSelling, setIsSelling] = useState(false);

    // GST Rate Options
    const GST_SLABS = ["0", "5", "12", "18", "28"];
    const UNITS = ["Pcs", "Kg", "Ltr", "Mtr", "Box", "Dozen", "Pair", "Set", "Nos"];
    const INVOICE_SIZES: PurchaseInvoice["invoiceSize"][] = ["A4", "A5"];
    const INVOICE_FORMATS: PurchaseInvoice["invoiceFormat"][] = ["Supermarket", "Hotel", "Stationery Shop"];

    // Form State
    const [formData, setFormData] = useState({
        itemName: "",
        sku: "",
        hsnCode: "",
        quantity: "",
        unit: "Pcs",
        price: "",
        category: "General",
        gstRate: "0",
        stateOfSupply: ""
    });

    // Full Purchase Invoice Template Config matching InvoiceTemplateEditor.tsx
    const DEFAULT_PURCHASE_CONFIG = {
        header: {
            showLogo: true,
            logoPosition: "left" as const,
            logoSize: "medium" as const,
            logoUrl: "",
            headerTitle: "TAX INVOICE / PURCHASE BILL",
            showCompanyName: true,
            showAddress: true,
            showPhone: true,
            showEmail: true
        },
        supplier: {
            showName: true,
            showPhone: true,
            showEmail: true,
            showGSTIN: true,
            showAddress: true
        },
        customer: {
            showName: true,
            showGSTIN: true,
            showPhone: true,
            showEmail: true,
            showBillingAddress: true,
            showShippingAddress: true,
            showPlaceOfSupply: true
        },
        invoiceInfo: {
            showInvoiceNumber: true,
            showInvoiceDate: true,
            showDueDate: true,
            showPaymentTerms: true,
            showOrderNumber: true,
            showSalesperson: true,
            labels: {
                invoiceNumber: "Bill No.",
                invoiceDate: "Bill Date",
                dueDate: "Due Date",
                paymentTerms: "Payment Terms",
                orderNumber: "Order No.",
                salespersonName: "Salesperson"
            }
        },
        items: {
            columns: ["item", "description", "hsn", "quantity", "rate", "tax", "amount"],
            labels: {
                item: "Item",
                description: "Description",
                sku: "SKU",
                hsn: "HSN/SAC",
                quantity: "Qty",
                rate: "Price/Unit",
                tax: "Tax",
                amount: "Amount"
            }
        },
        tax: {
            showSummary: true,
            showCGST: true,
            showSGST: true,
            showIGST: true,
            showTaxableAmount: true,
            showTotalTax: true
        },
        banking: {
            show: true,
            label: "Banking Details"
        },
        payment: {
            showPaidAmount: true,
            showBalance: true,
            showPaymentMethod: true
        },
        notes: {
            show: true,
            label: "Purchase Notes",
            defaultText: "Goods received in good condition."
        },
        terms: {
            show: true,
            label: "Terms & Conditions",
            defaultText: "Payment terms as per vendor agreement."
        },
        signature: {
            show: false,
            name: "Authorized Signatory",
            designation: "Store Manager",
            imageUrl: ""
        },
        footer: {
            show: true,
            text: "Powered by SHREE ANDAL AI SOFTWARE SOLUTIONS (OPC) PRIVATE LIMITED ✨"
        },
        design: {
            primaryColor: "#d97706",
            secondaryColor: "#fffbeb",
            textColor: "#0f172a",
            backgroundColor: "#ffffff",
            borderColor: "#cbd5e1",
            fontFamily: "Inter",
            fontSize: 12,
            headingSize: 18,
            bodySize: 12,
            borderStyle: "light" as const,
            cornerRadius: 8,
            invoiceSize: "A4" as const,
            invoiceFormat: "Supermarket" as const
        },
        sectionsOrder: [
            "header",
            "supplier",
            "customer",
            "invoiceInfo",
            "items",
            "tax",
            "payment",
            "banking",
            "notes",
            "terms",
            "signature",
            "footer"
        ]
    };

    const DEFAULT_PURCHASE_TEMPLATE_ITEM = {
        _id: "default-amber-purchase-template",
        name: "Amber Gold Purchase Bill (Default)",
        description: "Standard warm gold purchase invoice layout for retail & supermarket inventory.",
        status: "active",
        isDefault: true,
        config: DEFAULT_PURCHASE_CONFIG
    };

    const [userTemplates, setUserTemplates] = useState<any[]>(STANDARD_PURCHASE_TEMPLATES);
    const [selectedTemplateId, setSelectedTemplateId] = useState<string>(STANDARD_PURCHASE_TEMPLATES[0]._id);

    const [isPurchaseTemplateModalOpen, setIsPurchaseTemplateModalOpen] = useState(false);
    const [isEditingPurchaseTemplate, setIsEditingPurchaseTemplate] = useState(false);
    const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
    const [purchaseTemplateName, setPurchaseTemplateName] = useState("");
    const [purchaseTemplateDesc, setPurchaseTemplateDesc] = useState("");
    const [purchaseTemplateStatus, setPurchaseTemplateStatus] = useState<"active" | "inactive">("active");
    const [purchaseConfig, setPurchaseConfig] = useState(DEFAULT_PURCHASE_CONFIG);
    const [editorTab, setEditorTab] = useState<"sections" | "ordering" | "styles">("sections");
    const [templateSearchTerm, setTemplateSearchTerm] = useState("");
    const [templateStatusFilter, setTemplateStatusFilter] = useState<"all" | "active" | "inactive">("all");
    const [isSavingPurchaseTemplate, setIsSavingPurchaseTemplate] = useState(false);

    const purchaseDragItem = useRef<number | null>(null);
    const purchaseDragOverItem = useRef<number | null>(null);

    const handlePurchaseSort = () => {
        if (purchaseDragItem.current === null || purchaseDragOverItem.current === null) return;
        const items = [...purchaseConfig.sectionsOrder];
        const draggedItemContent = items[purchaseDragItem.current];
        items.splice(purchaseDragItem.current, 1);
        items.splice(purchaseDragOverItem.current, 0, draggedItemContent);
        purchaseDragItem.current = null;
        purchaseDragOverItem.current = null;
        setPurchaseConfig(prev => ({ ...prev, sectionsOrder: items }));
    };

    const fetchUserTemplates = async () => {
        try {
            const token = localStorage.getItem("token");
            let list = [...STANDARD_PURCHASE_TEMPLATES];
            if (token) {
                const res = await fetch(`${API_BASE_URL}/purchase-templates`, {
                    headers: { "Authorization": `Bearer ${token}` }
                });
                if (res.ok) {
                    const result = await res.json();
                    if (result.data && result.data.length > 0) {
                        const loadedNames = new Set(result.data.map((t: any) => (t.name || "").toLowerCase()));
                        const missing = STANDARD_PURCHASE_TEMPLATES.filter(st => !loadedNames.has(st.name.toLowerCase()));
                        list = [...result.data, ...missing];
                    }
                }
            }
            setUserTemplates(list);
            const def = list.find((t: any) => t.isDefault);
            if (def) {
                setSelectedTemplateId(def._id);
            } else if (list.length > 0) {
                setSelectedTemplateId(list[0]._id);
            }
        } catch (err) {
            console.error("Error loading purchase templates:", err);
            setUserTemplates(STANDARD_PURCHASE_TEMPLATES);
            setSelectedTemplateId(STANDARD_PURCHASE_TEMPLATES[0]._id);
        }
    };

    const handleOpenNewPurchaseTemplate = () => {
        setEditingTemplateId(null);
        setPurchaseTemplateName("Amber Gold Purchase Layout");
        setPurchaseTemplateDesc("Professional warm gold purchase bill layout for supplier invoices and stock receipt.");
        setPurchaseTemplateStatus("active");
        setPurchaseConfig(DEFAULT_PURCHASE_CONFIG);
        setEditorTab("sections");
        setIsEditingPurchaseTemplate(true);
    };

    const handleEditPurchaseTemplate = (tpl: any) => {
        setEditingTemplateId(tpl._id);
        setPurchaseTemplateName(tpl.name || "");
        setPurchaseTemplateDesc(tpl.description || "");
        setPurchaseTemplateStatus(tpl.status || "active");
        const cfg = tpl.config || {};
        setPurchaseConfig({
            ...DEFAULT_PURCHASE_CONFIG,
            ...cfg,
            header: { ...DEFAULT_PURCHASE_CONFIG.header, ...cfg.header },
            supplier: { ...DEFAULT_PURCHASE_CONFIG.supplier, ...cfg.supplier },
            customer: { ...DEFAULT_PURCHASE_CONFIG.customer, ...cfg.customer },
            invoiceInfo: {
                ...DEFAULT_PURCHASE_CONFIG.invoiceInfo,
                ...cfg.invoiceInfo,
                labels: { ...DEFAULT_PURCHASE_CONFIG.invoiceInfo.labels, ...cfg.invoiceInfo?.labels }
            },
            items: {
                ...DEFAULT_PURCHASE_CONFIG.items,
                ...cfg.items,
                labels: { ...DEFAULT_PURCHASE_CONFIG.items.labels, ...cfg.items?.labels }
            },
            tax: { ...DEFAULT_PURCHASE_CONFIG.tax, ...cfg.tax },
            banking: {
            show: true,
            label: "Banking Details"
        },
        payment: { ...DEFAULT_PURCHASE_CONFIG.payment, ...cfg.payment },
            notes: { ...DEFAULT_PURCHASE_CONFIG.notes, ...cfg.notes },
            terms: { ...DEFAULT_PURCHASE_CONFIG.terms, ...cfg.terms },
            signature: { ...DEFAULT_PURCHASE_CONFIG.signature, ...cfg.signature },
            footer: { ...DEFAULT_PURCHASE_CONFIG.footer, ...cfg.footer },
            design: { ...DEFAULT_PURCHASE_CONFIG.design, ...cfg.design },
            sectionsOrder: cfg.sectionsOrder || DEFAULT_PURCHASE_CONFIG.sectionsOrder
        });
        setEditorTab("sections");
        setIsEditingPurchaseTemplate(true);
    };

    const handleDuplicatePurchaseTemplate = async (id: string) => {
        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`${API_BASE_URL}/purchase-templates/${id}/duplicate`, {
                method: "POST",
                headers: { "Authorization": `Bearer ${token}` }
            });
            if (res.ok) {
                toast.success("Purchase template duplicated successfully!");
                fetchUserTemplates();
            } else {
                const data = await res.json();
                toast.error(data.error?.message || "Failed to duplicate template");
            }
        } catch (err) {
            toast.error("Connection error duplicating template");
        }
    };

    const handleSetDefaultPurchaseTemplate = async (id: string) => {
        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`${API_BASE_URL}/purchase-templates/${id}/set-default`, {
                method: "POST",
                headers: { "Authorization": `Bearer ${token}` }
            });
            if (res.ok) {
                toast.success("Default purchase template updated!");
                fetchUserTemplates();
            } else {
                const data = await res.json();
                toast.error(data.error?.message || "Failed to set default template");
            }
        } catch (err) {
            toast.error("Error setting default template");
        }
    };

    const handleDeletePurchaseTemplate = async (id: string) => {
        if (!window.confirm("Are you sure you want to delete this purchase template?")) return;
        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`${API_BASE_URL}/purchase-templates/${id}`, {
                method: "DELETE",
                headers: { "Authorization": `Bearer ${token}` }
            });
            if (res.ok) {
                toast.success("Purchase template deleted!");
                fetchUserTemplates();
            } else {
                const data = await res.json();
                toast.error(data.error?.message || "Failed to delete purchase template");
            }
        } catch (err) {
            toast.error("Error deleting template");
        }
    };

    const handleSavePurchaseTemplate = async () => {
        if (!purchaseTemplateName.trim()) {
            toast.error("Please enter a purchase template name");
            return;
        }

        setIsSavingPurchaseTemplate(true);
        try {
            const token = localStorage.getItem("token");
            const payload = {
                name: purchaseTemplateName.trim(),
                description: purchaseTemplateDesc.trim(),
                status: purchaseTemplateStatus,
                config: purchaseConfig
            };

            const url = editingTemplateId
                ? `${API_BASE_URL}/purchase-templates/${editingTemplateId}`
                : `${API_BASE_URL}/purchase-templates`;
            const method = editingTemplateId ? "PUT" : "POST";

            const res = await fetch(url, {
                method,
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                toast.success(editingTemplateId ? "Purchase template updated!" : "Purchase template created!");
                fetchUserTemplates();
                setIsEditingPurchaseTemplate(false);
            } else {
                const data = await res.json();
                toast.error(data.error?.message || "Failed to save purchase template");
            }
        } catch (err) {
            toast.error("Error saving purchase template");
        } finally {
            setIsSavingPurchaseTemplate(false);
        }
    };

    const updatePurchaseSubConfig = (section: string, field: string, value: any) => {
        setPurchaseConfig(prev => ({
            ...prev,
            [section]: {
                ...(prev[section as keyof typeof prev] as object),
                [field]: value
            }
        }));
    };

    const updatePurchaseLabel = (section: 'invoiceInfo' | 'items', field: string, value: string) => {
        setPurchaseConfig(prev => {
            const sectionConfig = prev[section] as any;
            return {
                ...prev,
                [section]: {
                    ...sectionConfig,
                    labels: {
                        ...sectionConfig.labels,
                        [field]: value
                    }
                }
            };
        });
    };

    const [purchaseInvoices, setPurchaseInvoices] = useState<PurchaseInvoice[]>([]);
    const [isPaymentRecorded, setIsPaymentRecorded] = useState(false);
    const [isRecordPaymentOpen, setIsRecordPaymentOpen] = useState(false);
    const [selectedPaymentInvoiceId, setSelectedPaymentInvoiceId] = useState<string | null>(null);
    const [paymentForm, setPaymentForm] = useState({
        amount: 0,
        paymentDate: new Date().toISOString().split('T')[0],
        paymentMethod: 'cash',
        notes: '',
        referenceNumber: '',
        depositAccount: 'Cash/Bank'
    });

    const handleRecordPaymentSubmit = async () => {
        const isPayingFromHistory = Boolean(selectedPaymentInvoiceId);
        const targetId = isPayingFromHistory ? selectedPaymentInvoiceId : null;
        const isCredit = paymentForm.paymentMethod === 'credit';

        const targetInvoice = isPayingFromHistory ? purchaseInvoices.find((inv: any) =>
            targetId && (
                String(inv.id) === String(targetId) ||
                String(inv._id) === String(targetId) ||
                inv.billNo === targetId
            )
        ) : null;

        const prevPaid = isPayingFromHistory
            ? Number(targetInvoice?.paid ?? (targetInvoice as any)?.amountPaid ?? 0)
            : Number(purchaseInvoice.paid || 0);

        const grandTotal = isPayingFromHistory
            ? Number(targetInvoice?.total ?? (targetInvoice as any)?.grandTotal ?? 0)
            : Number(purchaseInvoice.total || 0);

        const currentBalance = isPayingFromHistory
            ? (targetInvoice ? Number(targetInvoice.balance ?? Math.max(0, grandTotal - prevPaid)) : 0)
            : Math.max(0, grandTotal - prevPaid);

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

        const actualAmount = Math.max(0, enteredAmount);

        // If paying from history (existing saved purchase invoice)
        if (isPayingFromHistory && targetId) {
            try {
                const token = localStorage.getItem("token");
                const res = await fetch(`${API_BASE_URL}/purchase-invoice/${encodeURIComponent(targetId)}/payment`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        amount: actualAmount,
                        amountPaid: actualAmount,
                        paymentMethod: paymentForm.paymentMethod,
                        paymentDate: paymentForm.paymentDate,
                        referenceNumber: paymentForm.referenceNumber,
                        depositAccount: paymentForm.depositAccount,
                        notes: paymentForm.notes,
                        isCredit: isCredit && actualAmount === 0
                    })
                });

                if (res.ok) {
                    const data = await res.json();
                    if (data.invoice) {
                        setPurchaseInvoices(prev => prev.map(inv => {
                            if (String(inv._id) === String(targetId) || String((inv as any).id) === String(targetId) || inv.billNo === targetId) {
                                return {
                                    ...inv,
                                    paid: data.invoice.paid,
                                    balance: data.invoice.balance,
                                    status: data.invoice.status,
                                    paymentMethod: data.invoice.paymentMethod || paymentForm.paymentMethod
                                };
                            }
                            return inv;
                        }));
                    }
                }
            } catch (err) {
                console.warn("Error posting payment to backend:", err);
            }

            const newPaid = Math.min(grandTotal, Math.round((prevPaid + actualAmount) * 100) / 100);
            const newBalance = Math.max(0, Math.round((grandTotal - newPaid) * 100) / 100);
            const newStatus = isCredit && newPaid === 0 ? 'completed' : (newBalance <= 0 && grandTotal > 0 ? 'paid' : 'completed');

            setPurchaseInvoices(prev => prev.map(inv => {
                if (String(inv._id) === String(targetId) || String((inv as any).id) === String(targetId) || inv.billNo === targetId) {
                    return {
                        ...inv,
                        paid: newPaid,
                        balance: newBalance,
                        status: newStatus as any,
                        paymentMethod: paymentForm.paymentMethod
                    };
                }
                return inv;
            }));

            toast.success(
                newPaid === 0
                    ? `Purchase #${targetInvoice?.billNo || targetId} updated as Credit (Unpaid)!`
                    : (newBalance <= 0
                        ? `Payment of ₹${actualAmount.toFixed(2)} recorded! Purchase invoice is now FULLY PAID.`
                        : `Payment of ₹${actualAmount.toFixed(2)} recorded! Paid: ₹${newPaid.toFixed(2)}, Due: ₹${newBalance.toFixed(2)}.`)
            );
            setIsRecordPaymentOpen(false);
            return;
        }

        // Paying for active invoice in editor before saving
        let newPaid: number;
        let newBalance: number;

        if (isCredit && actualAmount === 0) {
            newPaid = 0;
            newBalance = grandTotal;
        } else {
            newPaid = Math.min(grandTotal, actualAmount);
            newBalance = Math.max(0, Math.round((grandTotal - newPaid) * 100) / 100);
        }

        setPurchaseInvoice(prev => ({
            ...prev,
            paid: newPaid,
            balance: newBalance,
            paymentMethod: paymentForm.paymentMethod
        }));
        setIsPaymentRecorded(true);

        toast.success(
            newPaid === 0
                ? "Recorded as Credit (Unpaid). You can now click Save Invoice."
                : `Payment of ₹${newPaid.toFixed(2)} recorded! You can now click Save Invoice.`
        );
        setIsRecordPaymentOpen(false);
    };

    const generatePurchaseNo = (invoicesList: PurchaseInvoice[] = purchaseInvoices) => {
        const prefix = 'PUR';
        let next = 1;
        if (invoicesList && invoicesList.length > 0) {
            const matchingNos = invoicesList
                .filter(inv => inv.billNo && inv.billNo.startsWith(`${prefix}-`))
                .map(inv => {
                    const parts = inv.billNo.split('-');
                    const numStr = parts[parts.length - 1];
                    const num = parseInt(numStr, 10);
                    return isNaN(num) ? 0 : num;
                });
            if (matchingNos.length > 0) {
                next = Math.max(...matchingNos) + 1;
            }
        }
        return `${prefix}-${String(next).padStart(5, '0')}`;
    };

    const fetchPurchaseInvoices = async () => {
        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`${API_BASE_URL}/purchase-invoice/all`, {
                headers: { "Authorization": `Bearer ${token}` }
            });
            if (res.ok) {
                const data = await res.json();
                const fetched = data.invoices || [];
                setPurchaseInvoices(fetched);
                setPurchaseInvoice(prev => {
                    if (!prev.billNo || prev.billNo.startsWith('INV-')) {
                        return { ...prev, billNo: generatePurchaseNo(fetched) };
                    }
                    return prev;
                });
                return fetched;
            }
        } catch (error) {
            console.error("Error fetching purchase invoices:", error);
        }
        return [];
    };

    const [purchaseInvoice, setPurchaseInvoice] = useState<PurchaseInvoice>({
        type: 'purchase',
        customerType: 'B2C',
        customerName: '',
        customerPhone: '',
        customerGstin: '',
        supplierName: '',
        phone: '',
        gstin: '',
        billNo: '',
        billDate: new Date().toISOString().split('T')[0],
        paymentMethod: '',
        invoiceSize: 'A4',
        invoiceFormat: 'Supermarket',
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
        bankName: '',
        accountType: 'Current',
        accountNumber: '',
        ifscCode: '',
    });

    const [purchaseNewItem, setPurchaseNewItem] = useState<Partial<PurchaseItem>>({
        itemName: '',
        itemCode: '',
        codeType: 'HSN',
        hsnCode: '',
        quantity: 1,
        unit: 'Pcs',
        pricePerUnit: 0,
        priceWithTax: false,
        discountPercent: 0,
        taxPercent: 18,
    });

    const [isPurchaseSaving, setIsPurchaseSaving] = useState(false);
    const [lastSavedPurchaseId, setLastSavedPurchaseId] = useState<string | null>(null);
    const [purchaseSearchTerm, setPurchaseSearchTerm] = useState("");
    const [profileBuyerDefaults, setProfileBuyerDefaults] = useState({
        customerType: 'B2C' as 'B2B' | 'B2C',
        customerName: '',
        customerPhone: '',
        customerGstin: '',
        businessState: BUSINESS_STATE,
        bankName: '',
        accountType: 'Current',
        accountNumber: '',
        ifscCode: '',
    });

    const fetchUserProfile = async () => {
        try {
            const token = localStorage.getItem("token");
            if (!token) return;

            const res = await fetch(`${API_BASE_URL}/user`, {
                headers: { "Authorization": `Bearer ${token}` }
            });
            if (res.ok) {
                const data = await res.json();
                const cleanGstin = (data.sellerGSTIN || "").trim().toUpperCase();
                const inferredType: 'B2B' | 'B2C' = cleanGstin.length > 0 ? 'B2B' : 'B2C';
                const defaults = {
                    customerType: inferredType,
                    customerName: data.sellerName || "",
                    customerPhone: data.sellerPhone || "",
                    customerGstin: cleanGstin,
                    businessState: data.sellerState || BUSINESS_STATE,
                    bankName: data.bankName || "",
                    accountType: data.accountType || "Current",
                    accountNumber: data.accountNumber || "",
                    ifscCode: data.ifscCode || "",
                };
                setProfileBuyerDefaults(defaults);
                setPurchaseInvoice(prev => ({
                    ...prev,
                    customerName: prev.customerName || defaults.customerName,
                    customerPhone: prev.customerPhone || defaults.customerPhone,
                    customerGstin: prev.customerGstin || defaults.customerGstin,
                    customerType: prev.customerName
                        ? prev.customerType
                        : (defaults.customerGstin ? 'B2B' : prev.customerType),
                    businessState: prev.businessState || defaults.businessState,
                    bankName: prev.bankName || defaults.bankName,
                    accountType: prev.accountType || defaults.accountType,
                    accountNumber: prev.accountNumber || defaults.accountNumber,
                    ifscCode: prev.ifscCode || defaults.ifscCode,
                }));
            }
        } catch (err) {
            console.error("Error loading user profile details:", err);
        }
    };

    interface AccountCustomer {
        _id?: string;
        name: string;
        phone?: string;
        gstin?: string;
        customerType?: 'B2B' | 'B2C';
        email?: string;
        address?: string;
        source?: string;
    }

    const [accountCustomers, setAccountCustomers] = useState<AccountCustomer[]>([]);
    const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
    const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false);
    const [newCustomerForm, setNewCustomerForm] = useState({
        customerType: "B2C" as "B2B" | "B2C",
        name: "",
        phone: "",
        gstin: "",
    });
    const customerDropdownRef = useRef<HTMLDivElement>(null);

    const handleCreateCustomer = async () => {
        const cleanName = newCustomerForm.name.trim();
        if (!cleanName) {
            toast.error("Customer name is required");
            return;
        }
        if (newCustomerForm.customerType === "B2B" && !newCustomerForm.gstin.trim()) {
            toast.error("GSTIN is required for B2B customer");
            return;
        }
        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`${API_BASE_URL}/customers`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({
                    name: cleanName,
                    phone: newCustomerForm.phone.trim(),
                    gstin: newCustomerForm.gstin.trim().toUpperCase(),
                    placeOfSupply: purchaseInvoice.stateOfSupply || "Tamil Nadu",
                })
            });
            if (res.ok) {
                const data = await res.json();
                toast.success("Customer created successfully!");
                const savedCust = data.customer || {};
                setPurchaseInvoice(prev => ({
                    ...prev,
                    customerName: savedCust.name || cleanName,
                    customerPhone: savedCust.phone || newCustomerForm.phone.trim(),
                    customerGstin: (savedCust.gstin || newCustomerForm.gstin.trim()).toUpperCase(),
                    customerType: newCustomerForm.customerType,
                }));
                setNewCustomerForm({
                    customerType: "B2C",
                    name: "",
                    phone: "",
                    gstin: "",
                });
                setIsAddCustomerOpen(false);
                fetchAccountCustomers();
            } else {
                const data = await res.json();
                toast.error(data.message || "Failed to create customer");
            }
        } catch (error) {
            console.error("Error creating customer:", error);
            toast.error("Failed to create customer");
        }
    };

    const fetchAccountCustomers = async () => {
        try {
            const token = localStorage.getItem("token");
            if (!token) return;
            const headers = { "Authorization": `Bearer ${token}` };

            const [customersRes, purchaseRes, salesRes] = await Promise.allSettled([
                fetch(`${API_BASE_URL}/customers`, { headers }),
                fetch(`${API_BASE_URL}/purchase-invoice/all`, { headers }),
                fetch(`${API_BASE_URL}/invoice/all?limit=50`, { headers })
            ]);

            const customerMap = new Map<string, AccountCustomer>();

            const addOrMerge = (c: {
                _id?: string;
                name: string;
                phone?: string;
                gstin?: string;
                customerType?: 'B2B' | 'B2C';
                email?: string;
                address?: string;
                source?: string;
            }) => {
                const name = (c.name || '').trim();
                if (!name) return;
                const key = name.toLowerCase();
                const existing = customerMap.get(key);
                if (!existing) {
                    customerMap.set(key, { ...c, name });
                } else {
                    customerMap.set(key, {
                        ...existing,
                        _id: existing._id || c._id,
                        phone: c.phone || existing.phone || '',
                        gstin: c.gstin || existing.gstin || '',
                        customerType: c.gstin ? 'B2B' : (c.customerType || existing.customerType || 'B2C'),
                        email: c.email || existing.email || '',
                        address: c.address || existing.address || '',
                    });
                }
            };

            // 1. From registered customers in customer master
            if (customersRes.status === "fulfilled" && customersRes.value.ok) {
                const data = await customersRes.value.json();
                if (Array.isArray(data)) {
                    data.forEach((c: any) => addOrMerge({
                        _id: c._id,
                        name: c.name,
                        phone: c.phone || '',
                        gstin: c.gstin || '',
                        customerType: c.gstin ? 'B2B' : 'B2C',
                        email: c.email || '',
                        address: c.billingAddress || '',
                        source: 'saved'
                    }));
                }
            }

            // 2. From recent purchase invoices
            if (purchaseRes.status === "fulfilled" && purchaseRes.value.ok) {
                const pData = await purchaseRes.value.json();
                const list = pData.invoices || [];
                list.forEach((inv: any) => addOrMerge({
                    _id: inv._id,
                    name: inv.customerName,
                    phone: inv.customerPhone || '',
                    gstin: inv.customerGstin || '',
                    customerType: inv.customerType || (inv.customerGstin ? 'B2B' : 'B2C'),
                    source: 'purchase'
                }));
            }

            // 3. From recent sales invoices
            if (salesRes.status === "fulfilled" && salesRes.value.ok) {
                const sData = await salesRes.value.json();
                const list = sData.invoices || [];
                list.forEach((inv: any) => addOrMerge({
                    _id: inv._id,
                    name: inv.customerName || inv.partyName,
                    phone: inv.customerPhone || inv.phoneNo || '',
                    gstin: inv.customerGSTIN || inv.gstin || '',
                    customerType: inv.transactionType || (inv.customerGSTIN ? 'B2B' : 'B2C'),
                    email: inv.customerEmail || '',
                    address: inv.customerAddress || '',
                    source: 'sales'
                }));
            }

            setAccountCustomers(Array.from(customerMap.values()));
        } catch (err) {
            console.error("Error loading account customers for purchase invoice:", err);
        }
    };

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (customerDropdownRef.current && !customerDropdownRef.current.contains(event.target as Node)) {
                setIsCustomerDropdownOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const deletePurchaseInvoice = async (invoiceId: string) => {
        if (!invoiceId) {
            toast.error("Invalid purchase invoice ID");
            return;
        }
        if (!confirm("Are you sure you want to delete this purchase invoice?")) return;
        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`${API_BASE_URL}/purchase-invoice/${encodeURIComponent(invoiceId)}`, {
                method: "DELETE",
                headers: { "Authorization": `Bearer ${token}` }
            });
            if (res.ok) {
                toast.success("Purchase invoice deleted successfully!");
                setPurchaseInvoices(prev => prev.filter(inv => String(inv._id) !== String(invoiceId) && String(inv.billNo) !== String(invoiceId)));
                if (lastSavedPurchaseId && String(lastSavedPurchaseId) === String(invoiceId)) {
                    setLastSavedPurchaseId(null);
                    setIsPaymentRecorded(false);
                }
                fetchPurchaseInvoices();
                fetchItems();
                window.dispatchEvent(new Event("storage"));
            } else {
                const data = await res.json().catch(() => ({}));
                if (res.status === 404) {
                    setPurchaseInvoices(prev => prev.filter(inv => String(inv._id) !== String(invoiceId) && String(inv.billNo) !== String(invoiceId)));
                    fetchPurchaseInvoices();
                    window.dispatchEvent(new Event("storage"));
                }
                toast.error(data.message || "Failed to delete purchase invoice");
            }
        } catch (error) {
            console.error("Error deleting purchase invoice:", error);
            toast.error("Error deleting purchase invoice");
        }
    };

    const isInterStatePurchase = (): boolean => {
        const supplierState = purchaseInvoice.stateOfSupply;
        return supplierState !== '' && BUSINESS_STATE !== '' && supplierState !== BUSINESS_STATE;
    };

    const findInventoryMatch = (itemName = '', itemCode = '') => {
        const normalizedName = itemName.trim().toLowerCase();
        const normalizedCode = itemCode.trim().toLowerCase();

        return items.find(item => {
            const itemSku = item.sku?.trim().toLowerCase();
            const existingName = item.itemName?.trim().toLowerCase();
            return (normalizedCode && itemSku === normalizedCode) || (normalizedName && existingName === normalizedName);
        });
    };

    const applyHsnSacAutomation = (field: 'itemName' | 'itemCode', value: string) => {
        setPurchaseNewItem(prev => {
            const next = { ...prev, [field]: value };
            const matchedItem = findInventoryMatch(
                field === 'itemName' ? value : next.itemName,
                field === 'itemCode' ? value : next.itemCode
            );

            if (matchedItem?.hsnCode && !next.hsnCode) {
                next.hsnCode = matchedItem.hsnCode;
                next.codeType = 'HSN';
            }

            if (matchedItem?.gstRate !== undefined && matchedItem.gstRate !== null) {
                next.taxPercent = matchedItem.gstRate;
            }

            if (matchedItem?.unit) {
                next.unit = matchedItem.unit;
            }

            return next;
        });
    };

    const calculatePurchaseItemAmounts = (item: Partial<PurchaseItem>): Partial<PurchaseItem> => {
        const qty = item.quantity || 0;
        const price = item.pricePerUnit || 0;
        const discountPct = item.discountPercent || 0;
        const taxPct = item.taxPercent || 0;
        const priceWithTax = item.priceWithTax || false;

        const baseAmount = qty * price;
        const discountAmount = (baseAmount * discountPct) / 100;
        const afterDiscount = baseAmount - discountAmount;

        const isInterState = isInterStatePurchase();

        let sgstRate = 0, cgstRate = 0, igstRate = 0;
        let sgstAmount = 0, cgstAmount = 0, igstAmount = 0;
        let taxAmount = 0;
        let finalAmount = 0;

        if (isInterState) {
            igstRate = taxPct;
            if (priceWithTax) {
                const taxMultiplier = 1 + (igstRate / 100);
                const preTaxAmount = afterDiscount / taxMultiplier;
                igstAmount = afterDiscount - preTaxAmount;
                finalAmount = afterDiscount;
            } else {
                igstAmount = (afterDiscount * igstRate) / 100;
                finalAmount = afterDiscount + igstAmount;
            }
            taxAmount = igstAmount;
        } else {
            sgstRate = taxPct / 2;
            cgstRate = taxPct / 2;
            if (priceWithTax) {
                const taxMultiplier = 1 + (taxPct / 100);
                const preTaxAmount = afterDiscount / taxMultiplier;
                taxAmount = afterDiscount - preTaxAmount;
                sgstAmount = taxAmount / 2;
                cgstAmount = taxAmount / 2;
                finalAmount = afterDiscount;
            } else {
                sgstAmount = (afterDiscount * sgstRate) / 100;
                cgstAmount = (afterDiscount * cgstRate) / 100;
                taxAmount = sgstAmount + cgstAmount;
                finalAmount = afterDiscount + taxAmount;
            }
        }

        return {
            ...item,
            discountAmount: Math.round(discountAmount * 100) / 100,
            taxAmount: Math.round(taxAmount * 100) / 100,
            sgstRate: Math.round(sgstRate * 100) / 100,
            sgstAmount: Math.round(sgstAmount * 100) / 100,
            cgstRate: Math.round(cgstRate * 100) / 100,
            cgstAmount: Math.round(cgstAmount * 100) / 100,
            igstRate: Math.round(igstRate * 100) / 100,
            igstAmount: Math.round(igstAmount * 100) / 100,
            isInterState,
            amount: Math.round(finalAmount * 100) / 100,
        };
    };

    const getPurchaseInvoiceBalance = (inv: any) => {
        if (!inv) return 0;
        const total = Number(inv.total || inv.grandTotal || 0);
        const paid = Number(inv.paid !== undefined ? inv.paid : (inv.amountPaid || 0));
        if (inv.balance !== undefined && inv.balance !== null && !isNaN(Number(inv.balance))) {
            return Math.max(0, Number(inv.balance));
        }
        if (inv.balanceDue !== undefined && inv.balanceDue !== null && !isNaN(Number(inv.balanceDue))) {
            return Math.max(0, Number(inv.balanceDue));
        }
        return Math.max(0, total - paid);
    };

    const calculatePurchaseTotals = (items: PurchaseItem[]) => {
        const subtotal = items.reduce((sum, i) => sum + (i.quantity * i.pricePerUnit) - i.discountAmount, 0);
        const totalSgst = items.reduce((sum, i) => sum + i.sgstAmount, 0);
        const totalCgst = items.reduce((sum, i) => sum + i.cgstAmount, 0);
        const totalIgst = items.reduce((sum, i) => sum + i.igstAmount, 0);
        const totalTax = totalSgst + totalCgst + totalIgst;
        const total = items.reduce((sum, i) => sum + i.amount, 0);
        return {
            subtotal: Math.round(subtotal * 100) / 100,
            totalSgst: Math.round(totalSgst * 100) / 100,
            totalCgst: Math.round(totalCgst * 100) / 100,
            totalIgst: Math.round(totalIgst * 100) / 100,
            totalTax: Math.round(totalTax * 100) / 100,
            total: Math.round(total * 100) / 100,
        };
    };

    const addPurchaseItem = () => {
        if (!purchaseNewItem.itemName || !purchaseNewItem.pricePerUnit) {
            toast.error("Please enter item name and price");
            return;
        }
        if (!purchaseInvoice.stateOfSupply) {
            toast.error("Please select State of Supply for GST calculation");
            return;
        }

        const calculatedItem = calculatePurchaseItemAmounts(purchaseNewItem);
        const item: PurchaseItem = {
            id: `pur-item-${Date.now()}`,
            itemName: purchaseNewItem.itemName || '',
            itemCode: purchaseNewItem.itemCode || '',
            codeType: purchaseNewItem.codeType || 'HSN',
            hsnCode: purchaseNewItem.hsnCode || '',
            quantity: purchaseNewItem.quantity || 1,
            unit: purchaseNewItem.unit || 'Pcs',
            pricePerUnit: purchaseNewItem.pricePerUnit || 0,
            priceWithTax: purchaseNewItem.priceWithTax || false,
            discountPercent: purchaseNewItem.discountPercent || 0,
            discountAmount: calculatedItem.discountAmount || 0,
            taxPercent: purchaseNewItem.taxPercent || 0,
            taxAmount: calculatedItem.taxAmount || 0,
            sgstRate: calculatedItem.sgstRate || 0,
            sgstAmount: calculatedItem.sgstAmount || 0,
            cgstRate: calculatedItem.cgstRate || 0,
            cgstAmount: calculatedItem.cgstAmount || 0,
            igstRate: calculatedItem.igstRate || 0,
            igstAmount: calculatedItem.igstAmount || 0,
            isInterState: calculatedItem.isInterState || false,
            amount: calculatedItem.amount || 0,
        };

        const updatedItems = [...purchaseInvoice.items, item];
        const totals = calculatePurchaseTotals(updatedItems);

        setPurchaseInvoice(prev => ({
            ...prev,
            items: updatedItems,
            ...totals,
            balance: totals.total - prev.paid,
        }));

        setPurchaseNewItem({
            itemName: '',
            itemCode: '',
            codeType: 'HSN',
            hsnCode: '',
            quantity: 1,
            unit: 'Pcs',
            pricePerUnit: 0,
            priceWithTax: false,
            discountPercent: 0,
            taxPercent: 18,
        });

        toast.success("Item added to purchase invoice");
    };

    const removePurchaseItem = (itemId: string) => {
        const updatedItems = purchaseInvoice.items.filter(i => i.id !== itemId);
        const totals = calculatePurchaseTotals(updatedItems);
        setPurchaseInvoice(prev => ({
            ...prev,
            items: updatedItems,
            ...totals,
            balance: totals.total - prev.paid,
        }));
    };

    const savePurchaseInvoice = async (status: string = 'completed') => {
        if (purchaseInvoice.items.length === 0) {
            toast.error("Please add at least one item");
            return;
        }
        if (!purchaseInvoice.supplierName.trim()) {
            toast.error("Please enter supplier name");
            return;
        }
        if (!purchaseInvoice.customerName.trim()) {
            toast.error("Please enter customer name for Bill To");
            return;
        }
        if (purchaseInvoice.customerType === 'B2B' && !purchaseInvoice.customerGstin.trim()) {
            toast.error("Please enter customer GSTIN for B2B invoice");
            return;
        }

        setIsPurchaseSaving(true);
        try {
            const token = localStorage.getItem("token");
            const activeTemplate = userTemplates.find((t: any) => t._id === selectedTemplateId) || STANDARD_PURCHASE_TEMPLATES[0];
            const resolvedLayout = getPurchaseLayoutKey(activeTemplate);
            const effectivePaid = Number(purchaseInvoice.paid || 0);
            const effectiveBalance = Math.max(0, Math.round((purchaseInvoice.total - effectivePaid) * 100) / 100);
            const effectiveStatus = status === 'draft' ? 'draft' : (effectiveBalance <= 0 && purchaseInvoice.total > 0 ? 'paid' : 'completed');

            const payload = {
                ...purchaseInvoice,
                paid: effectivePaid,
                balance: effectiveBalance,
                status: effectiveStatus,
                paymentMethod: purchaseInvoice.paymentMethod || (status === 'draft' ? '' : 'Cash'),
                isCredit: String(purchaseInvoice.paymentMethod || '').toLowerCase() === 'credit' && effectivePaid === 0,
                templateId: selectedTemplateId || activeTemplate._id,
                templateName: activeTemplate.name,
                templateLayout: resolvedLayout,
                templateSnapshot: {
                    ...(activeTemplate.config || {}),
                    name: activeTemplate.name,
                    layout: resolvedLayout
                },
            };

            const targetId = lastSavedPurchaseId || (purchaseInvoice as any)._id;
            const url = targetId 
                ? `${API_BASE_URL}/purchase-invoice/${targetId}`
                : `${API_BASE_URL}/purchase-invoice/create`;
            const method = targetId ? 'PUT' : 'POST';

            const res = await fetch(url, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify(payload),
            });

            if (res.ok) {
                const data = await res.json();
                const stockUpdates = data.stockUpdates || [];
                const added = stockUpdates.filter((s: { action: string }) => s.action === 'created').length;
                const updated = stockUpdates.filter((s: { action: string }) => s.action === 'updated').length;

                let msg = status === 'draft' ? "Purchase invoice drafted! You can continue from History." : "Purchase invoice saved!";
                if (added > 0) msg += ` ${added} new item(s) added to stock.`;
                if (updated > 0) msg += ` ${updated} item(s) stock updated.`;

                toast.success(msg);
                setLastSavedPurchaseId(data.invoice?._id || null);
                setIsPaymentRecorded(true);
                fetchItems(); // Refresh inventory items list
                fetchPurchaseInvoices(); // Refresh purchase invoices list to update sequence
                fetchAccountCustomers(); // Refresh customer suggestions with newly saved customer
                
                // Note: The history list is already on the same page (bottom of purchase tab)
            } else {
                const data = await res.json();
                toast.error(data.message || "Failed to save purchase invoice");
            }
        } catch (error) {
            console.error("Error saving purchase invoice:", error);
            toast.error("Error saving purchase invoice");
        } finally {
            setIsPurchaseSaving(false);
        }
    };

    const resetPurchaseForm = () => {
        setPurchaseInvoice({
            type: 'purchase',
            customerType: profileBuyerDefaults.customerType,
            customerName: profileBuyerDefaults.customerName,
            customerPhone: profileBuyerDefaults.customerPhone,
            customerGstin: profileBuyerDefaults.customerGstin,
            supplierName: '',
            phone: '',
            gstin: '',
            billNo: generatePurchaseNo(),
            billDate: new Date().toISOString().split('T')[0],
            paymentMethod: '',
            invoiceSize: 'A4',
            invoiceFormat: 'Supermarket',
            stateOfSupply: '',
            businessState: profileBuyerDefaults.businessState || BUSINESS_STATE,
            items: [],
            subtotal: 0,
            totalSgst: 0,
            totalCgst: 0,
            totalIgst: 0,
            totalTax: 0,
            total: 0,
            paid: 0,
            balance: 0,
            bankName: profileBuyerDefaults.bankName,
            accountType: profileBuyerDefaults.accountType,
            accountNumber: profileBuyerDefaults.accountNumber,
            ifscCode: profileBuyerDefaults.ifscCode,
        });
        setLastSavedPurchaseId(null);
        setIsPaymentRecorded(false);
        setPaymentForm({
            amount: 0,
            paymentDate: new Date().toISOString().split('T')[0],
            paymentMethod: 'cash',
            notes: '',
            referenceNumber: '',
            depositAccount: 'Cash/Bank'
        });
    };

    const continuePurchaseDraft = (inv: any) => {
        setPurchaseInvoice({
            type: inv.type || 'purchase',
            customerType: inv.customerType || (inv.customerGstin ? 'B2B' : profileBuyerDefaults.customerType),
            customerName: inv.customerName || profileBuyerDefaults.customerName,
            customerPhone: inv.customerPhone || profileBuyerDefaults.customerPhone,
            customerGstin: inv.customerGstin || (inv.customerName ? '' : profileBuyerDefaults.customerGstin),
            supplierName: inv.supplierName || '',
            phone: inv.phone || '',
            gstin: inv.gstin || '',
            billNo: inv.billNo || inv.invoiceNo || generatePurchaseNo(),
            billDate: inv.billDate || inv.invoiceDate || new Date().toISOString().split('T')[0],
            paymentMethod: inv.paymentMethod || '',
            invoiceSize: inv.invoiceSize || 'A4',
            invoiceFormat: inv.invoiceFormat || 'Supermarket',
            stateOfSupply: inv.stateOfSupply || '',
            businessState: inv.businessState || BUSINESS_STATE,
            items: inv.items || [],
            subtotal: inv.subtotal || 0,
            totalSgst: inv.totalSgst || 0,
            totalCgst: inv.totalCgst || 0,
            totalIgst: inv.totalIgst || 0,
            totalTax: inv.totalTax || 0,
            total: inv.total || 0,
            paid: inv.paid || 0,
            balance: inv.balance || 0,
            status: 'draft',
            bankName: inv.bankName || '',
            accountType: inv.accountType || 'Current',
            accountNumber: inv.accountNumber || '',
            ifscCode: inv.ifscCode || ''
        });
        setLastSavedPurchaseId(inv.id || inv._id);
        setIsPaymentRecorded(Number(inv.paid || 0) > 0 || String(inv.paymentMethod || '').toLowerCase() === 'credit');
        setActiveTab('purchase');
        setTimeout(() => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }, 50);
        toast.success(`Draft #${inv.billNo || inv.invoiceNo || ''} loaded for editing.`);
    };

    // Export purchase invoice as CSV
    const exportPurchaseCSV = () => {
        if (purchaseInvoice.items.length === 0) {
            toast.error("No items to export. Please add items first.");
            return;
        }

        const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
        const items = purchaseInvoice.items;
        const anyTax = items.some(i => i.taxAmount > 0);
        const anyDiscount = items.some(i => i.discountAmount > 0);
        const anyCode = items.some(i => i.itemCode);
        const anyHSN = items.some(i => i.hsnCode);

        // Header — only non-empty fields
        let csvContent = "PURCHASE INVOICE DETAILS\n";
        if (purchaseInvoice.billNo) csvContent += `Bill No,${purchaseInvoice.billNo}\n`;
        if (purchaseInvoice.billDate) csvContent += `Bill Date,${purchaseInvoice.billDate}\n`;
        csvContent += `Invoice Size,${purchaseInvoice.invoiceSize}\n`;
        csvContent += `Invoice Format,${purchaseInvoice.invoiceFormat}\n`;
        if (purchaseInvoice.paymentMethod) csvContent += `Payment Method,${purchaseInvoice.paymentMethod}\n`;
        csvContent += `Customer Type,${purchaseInvoice.customerType}\n`;
        if (purchaseInvoice.customerName) csvContent += `Customer Name,${esc(purchaseInvoice.customerName)}\n`;
        if (purchaseInvoice.customerPhone) csvContent += `Customer Phone,${purchaseInvoice.customerPhone}\n`;
        if (purchaseInvoice.customerType === 'B2B' && purchaseInvoice.customerGstin) csvContent += `Customer GSTIN,${purchaseInvoice.customerGstin}\n`;
        if (purchaseInvoice.supplierName) csvContent += `Supplier Name,${esc(purchaseInvoice.supplierName)}\n`;
        if (purchaseInvoice.phone) csvContent += `Phone,${purchaseInvoice.phone}\n`;
        if (purchaseInvoice.gstin) csvContent += `Supplier GSTIN,${purchaseInvoice.gstin}\n`;
        if (purchaseInvoice.stateOfSupply) csvContent += `State of Supply,${purchaseInvoice.stateOfSupply}\n`;
        if (purchaseInvoice.businessState) csvContent += `Business State,${purchaseInvoice.businessState}\n`;
        csvContent += "\n";

        // Items — dynamic columns, no 6 GST columns
        csvContent += "ITEMS\n";
        const cols: string[] = ['Item Name'];
        if (anyCode) cols.push('Item Code');
        if (anyHSN) cols.push('Code Type', 'HSN/SAC Code');
        cols.push('Quantity', 'Unit', 'Price');
        if (anyDiscount) cols.push('Discount');
        if (anyTax) cols.push('Tax %', 'Tax Amt');
        cols.push('Line Total');
        csvContent += cols.join(',') + '\n';

        items.forEach(item => {
            const row: string[] = [esc(item.itemName)];
            if (anyCode) row.push(esc(item.itemCode || ''));
            if (anyHSN) row.push(item.codeType || 'HSN', esc(item.hsnCode || ''));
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

        // Summary — recalculate from items, only non-zero values
        csvContent += "\nSUMMARY\n";
        const subtotal = items.reduce((sum, i) => sum + (i.quantity * i.pricePerUnit) - i.discountAmount, 0);
        const totalTax = items.reduce((sum, i) => sum + i.taxAmount, 0);
        const grandTotal = items.reduce((sum, i) => sum + i.amount, 0);

        if (subtotal > 0) csvContent += `Subtotal,${Math.round(subtotal * 100) / 100}\n`;
        if (anyDiscount) {
            const discTotal = items.reduce((sum, i) => sum + i.discountAmount, 0);
            if (discTotal > 0) csvContent += `Total Discount,${Math.round(discTotal * 100) / 100}\n`;
        }
        if (totalTax > 0) csvContent += `Total Tax,${Math.round(totalTax * 100) / 100}\n`;
        csvContent += `Grand Total,${Math.round(grandTotal * 100) / 100}\n`;
        if (purchaseInvoice.paid > 0) csvContent += `Amount Paid,${purchaseInvoice.paid}\n`;
        const balance = grandTotal - purchaseInvoice.paid;
        if (balance > 0) csvContent += `Balance Due,${Math.round(balance * 100) / 100}\n`;

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `purchase_invoice_${purchaseInvoice.billNo}_${purchaseInvoice.billDate}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
        toast.success("Purchase invoice exported to CSV!");
    };

    // Export all purchase history invoices to CSV
    const exportPurchaseHistoryToCSV = () => {
        if (!purchaseInvoices || purchaseInvoices.length === 0) {
            toast.error("No purchase bills found in history to export.");
            return;
        }

        const esc = (s: any) => `"${String(s || '').replace(/"/g, '""')}"`;

        const headers = [
            "Bill No",
            "Bill Date",
            "Supplier Name",
            "Phone No",
            "Supplier GSTIN",
            "Customer Type",
            "Payment Method",
            "Items Count",
            "Items Breakdown",
            "Grand Total (INR)",
            "Amount Paid (INR)",
            "Balance Due (INR)"
        ];

        let csvContent = headers.join(",") + "\n";

        purchaseInvoices.forEach(inv => {
            const itemsSummary = (inv.items || [])
                .map((item: any) => `${item.itemName || 'Item'} (${item.quantity || 1} ${item.unit || 'Pcs'} @ ₹${item.pricePerUnit || 0})`)
                .join("; ");

            const grandTotal = inv.total || 0;
            const paid = inv.paid || 0;
            const balance = inv.balance ?? (grandTotal - paid);

            const row = [
                esc(inv.billNo),
                esc(inv.billDate),
                esc(inv.supplierName || inv.partyName),
                esc(inv.phone || inv.phoneNo),
                esc(inv.gstin || inv.sellerGSTIN || ''),
                esc(inv.customerType || 'B2C'),
                esc(inv.paymentMethod || inv.saleType || 'CASH'),
                inv.items?.length || 0,
                esc(itemsSummary),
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
        a.download = `purchase_history_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
        toast.success(`Exported ${purchaseInvoices.length} purchase bill(s) to CSV!`);
    };

    // Export all inventory items to CSV
    const exportInventoryItemsToCSV = () => {
        if (!filteredItems || filteredItems.length === 0) {
            toast.error("No inventory items to export.");
            return;
        }
        const esc = (s: any) => `"${String(s || '').replace(/"/g, '""')}"`;
        const headers = ["Item Name", "Category", "Quantity", "Price (INR)", "Status", "Low Stock Alert"];
        let csvContent = headers.join(",") + "\n";
        filteredItems.forEach(item => {
            const row = [
                esc(item.name),
                esc(item.category || 'General'),
                item.quantity,
                item.price,
                esc(item.quantity <= 0 ? 'Out of Stock' : item.quantity <= (item.lowStockThreshold || 5) ? 'Low Stock' : 'In Stock'),
                item.quantity <= (item.lowStockThreshold || 5) ? 'Yes' : 'No'
            ];
            csvContent += row.join(",") + "\n";
        });
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `inventory_items_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
        toast.success(`Exported ${filteredItems.length} inventory item(s) to CSV!`);
    };

    // Export all sales history records to CSV
    const exportSalesHistoryToCSV = () => {
        if (!sales || sales.length === 0) {
            toast.error("No sales history to export.");
            return;
        }
        const esc = (s: any) => `"${String(s || '').replace(/"/g, '""')}"`;
        const headers = ["Date", "Item Name", "Quantity Sold", "Total Amount (INR)", "Payment Method"];
        let csvContent = headers.join(",") + "\n";
        sales.forEach((sale: any) => {
            const rawDate = sale.saleDate || sale.date;
            const qty = sale.quantitySold ?? sale.quantity ?? 1;
            const total = Number(sale.grandTotal ?? sale.totalAmount ?? sale.amount ?? 0);
            const row = [
                esc(rawDate ? new Date(rawDate).toLocaleDateString() : ''),
                esc(sale.itemName || sale.productName || 'Item'),
                qty,
                total.toFixed(2),
                esc(sale.paymentMethod || 'Cash')
            ];
            csvContent += row.join(",") + "\n";
        });
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `sales_history_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
        toast.success(`Exported ${sales.length} sales history record(s) to CSV!`);
    };

    // Print purchase invoice - open public view in new tab
    const printPurchaseInvoice = () => {
        if (!lastSavedPurchaseId) {
            toast.error("Please save the invoice first before printing.");
            return;
        }
        const url = `${window.location.origin}/purchase-invoice/view/${lastSavedPurchaseId}?print=true`;
        window.open(url, '_blank');
    };

    // Copy purchase invoice details to clipboard
    const copyPurchaseDetails = () => {
        const itemsList = purchaseInvoice.items.map(item =>
            `- ${item.itemName}: ${item.quantity} ${item.unit} x ${item.pricePerUnit} = ${item.amount}`
        ).join('\n');

        const details = `Purchase Invoice: ${purchaseInvoice.billNo}
Date: ${purchaseInvoice.billDate}
Format: ${purchaseInvoice.invoiceSize} - ${purchaseInvoice.invoiceFormat}
Payment Method: ${purchaseInvoice.paymentMethod ? purchaseInvoice.paymentMethod.replace(/_/g, ' ') : 'Not Recorded'}
Bill To: ${purchaseInvoice.customerName}
Customer Type: ${purchaseInvoice.customerType}
Customer Phone: ${purchaseInvoice.customerPhone || '-'}
${purchaseInvoice.customerType === 'B2B' ? `Customer GSTIN: ${purchaseInvoice.customerGstin || '-'}\n` : ''}Supplier: ${purchaseInvoice.supplierName}
Phone: ${purchaseInvoice.phone}
GSTIN: ${purchaseInvoice.gstin}

Items:
${itemsList}

Total: ${purchaseInvoice.total.toFixed(2)}
Paid: ${purchaseInvoice.paid.toFixed(2)}
Balance: ${purchaseInvoice.balance.toFixed(2)}`;

        navigator.clipboard.writeText(details)
            .then(() => toast.success("Purchase invoice details copied to clipboard!"))
            .catch(() => toast.error("Failed to copy to clipboard"));
    };

    // Share purchase invoice on WhatsApp
    const sharePurchaseOnWhatsApp = () => {
        if (purchaseInvoice.items.length === 0) {
            toast.error("Add items before sharing");
            return;
        }

        if (!lastSavedPurchaseId) {
            toast.error("Please save the invoice first before sharing.");
            return;
        }

        const customerName = purchaseInvoice.customerName || 'Valued Customer';
        const sellerName = purchaseInvoice.supplierName || 'SHREE ANDAL AI SOFTWARE SOLUTIONS (OPC) PRIVATE LIMITED';
        const shareLink = `${window.location.origin}/purchase-invoice/view/${lastSavedPurchaseId}`;

        let message = `*PURCHASE INVOICE: ${purchaseInvoice.billNo}*\n`;
        message += `__________________________\n\n`;
        message += `Dear *${customerName}*,\n\n`;
        message += `A new invoice has been generated for your recent transaction with *${sellerName}*.\n\n`;
        message += `*Bill Summary:*\n`;
        message += `• Invoice ID: #${purchaseInvoice.billNo}\n`;
        message += `• Date: ${purchaseInvoice.billDate}\n`;
        message += `• Total Amount: ₹${purchaseInvoice.total.toFixed(2)}\n\n`;
        message += `You can view, download, or pay your invoice online using the secure link below:\n`;
        message += `🔗 ${shareLink}\n\n`;
        message += `If you have any questions regarding this invoice, please feel free to reach out to us.\n\n`;
        message += `Best regards,\n`;
        message += `*${sellerName}*\n`;
        message += `__________________________\n`;
        message += `_Powered by Sri Andal Financial Automation_`;

        const encodedMessage = encodeURIComponent(message);
        window.open(`https://wa.me/?text=${encodedMessage}`, '_blank');
    };

    // Share specific history purchase invoice on WhatsApp
    const shareHistoryPurchaseOnWhatsApp = (inv: any) => {
        if (!inv || !inv._id) {
            toast.error("Invalid invoice details");
            return;
        }

        const customerName = inv.customerName || 'Valued Customer';
        const sellerName = inv.supplierName || 'SHREE ANDAL AI SOFTWARE SOLUTIONS (OPC) PRIVATE LIMITED';
        const billNo = inv.billNo || 'N/A';
        const billDate = inv.billDate || (inv.createdAt ? new Date(inv.createdAt).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN'));
        const totalAmount = (inv.total || 0).toFixed(2);
        const shareLink = `${window.location.origin}/purchase-invoice/view/${inv._id}`;

        let message = `*PURCHASE INVOICE: ${billNo}*\n`;
        message += `__________________________\n\n`;
        message += `Dear *${customerName}*,\n\n`;
        message += `A new invoice has been generated for your recent transaction with *${sellerName}*.\n\n`;
        message += `*Bill Summary:*\n`;
        message += `• Invoice ID: #${billNo}\n`;
        message += `• Date: ${billDate}\n`;
        message += `• Total Amount: ₹${totalAmount}\n\n`;
        message += `You can view, download, or pay your invoice online using the secure link below:\n`;
        message += `🔗 ${shareLink}\n\n`;
        message += `If you have any questions regarding this invoice, please feel free to reach out to us.\n\n`;
        message += `Best regards,\n`;
        message += `*${sellerName}*\n`;
        message += `__________________________\n`;
        message += `_Powered by Sri Andal Financial Automation_`;

        const encodedMessage = encodeURIComponent(message);
        window.open(`https://wa.me/?text=${encodedMessage}`, '_blank');
    };

    // Direct PDF download for Purchase Invoice matching selected template layout
    const downloadPurchaseInvoicePDF = (inv: any) => {
        const targetId = inv?._id || lastSavedPurchaseId;
        if (targetId) {
            const url = `${window.location.origin}/purchase-invoice/view/${targetId}?download=true`;
            window.open(url, '_blank');
            return;
        }
        try {
            const billNo = inv.billNo || inv.invoiceNumber || 'bill';
            const activeTemplate = userTemplates.find((t: any) => t._id === inv.templateId) ||
                STANDARD_PURCHASE_TEMPLATES.find(t => t._id === inv.templateId || t.name === inv.templateName);
            const templateConfig = inv.templateSnapshot || activeTemplate?.config;
            const layoutKey = inv.templateSnapshot?.layout || (activeTemplate ? getPurchaseLayoutKey(activeTemplate) : undefined);

            generateTemplateInvoicePDF(inv, templateConfig, layoutKey, {
                action: 'save',
                filename: `Purchase_Invoice_${billNo}.pdf`
            });

            toast.success(`Purchase Invoice #${billNo} PDF downloaded successfully!`);
        } catch (error) {
            console.error("PDF generation failed:", error);
            toast.error("Opening invoice print view...");
            window.open(`/purchase-invoice/view/${inv._id}?download=true`, '_blank');
        }
    };

    // Save and create new purchase invoice
    const saveAndNewPurchase = async () => {
        await savePurchaseInvoice();
        resetPurchaseForm();
    };

    // Voice State
    const [transcript, setTranscript] = useState("");
    const [isProcessingVoice, setIsProcessingVoice] = useState(false);

    useEffect(() => {
        if (isPurchaseTemplateModalOpen) {
            fetchUserTemplates();
        }
    }, [isPurchaseTemplateModalOpen]);

    // Fetch Items
    useEffect(() => {
        fetchCustomCategories();
        fetchUserTemplates();
        fetchAccountCustomers();
        fetchUserProfile();
        if (activeTab === "items") {
            if (activeSubTab === "instock") {
                fetchItems();
            } else {
                fetchSales();
            }
        } else if (activeTab === "purchase") {
            fetchPurchaseInvoices();
            fetchAccountCustomers();
        }
    }, [activeTab, activeSubTab]);

    const fetchCustomCategories = async () => {
        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`${API_BASE_URL}/inventory/categories`, {
                headers: { "Authorization": `Bearer ${token}` }
            });
            if (res.ok) {
                const data = await res.json();
                setCustomCategories(data.categories || []);
            }
        } catch (error) {
            console.error("Error fetching categories:", error);
        }
    };

    const handleAddCategory = async () => {
        if (!newCategoryName.trim()) return;
        setIsSavingCategory(true);
        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`${API_BASE_URL}/inventory/categories`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({ name: newCategoryName.trim() })
            });
            if (res.ok) {
                const data = await res.json();
                setCustomCategories(prev => [...prev, data.category]);
                setFormData(prev => ({ ...prev, category: data.category.name }));
                setNewCategoryName("");
                setIsAddingCategory(false);
                toast.success("Category added successfully");
            } else {
                const data = await res.json();
                toast.error(data.message || "Failed to add category");
            }
        } catch (error) {
            toast.error("Error adding category");
        } finally {
            setIsSavingCategory(false);
        }
    };

    const handleDeleteCategory = (id: string) => {
        setCategoryToDelete(id);
        setIsCategoryDeleteDialogOpen(true);
    };

    const confirmDeleteCategory = async () => {
        if (!categoryToDelete) return;
        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`${API_BASE_URL}/inventory/categories/${categoryToDelete}`, {
                method: "DELETE",
                headers: { "Authorization": `Bearer ${token}` }
            });
            if (res.ok) {
                setCustomCategories(prev => prev.filter(cat => cat._id !== categoryToDelete));
                toast.success("Category deleted");
            } else {
                toast.error("Failed to delete category");
            }
        } catch (error) {
            toast.error("Error deleting category");
        } finally {
            setIsCategoryDeleteDialogOpen(false);
            setCategoryToDelete(null);
        }
    };

    const checkLowStock = (itemsToCheck: InventoryItem[]) => {
        itemsToCheck.forEach(item => {
            if (item.quantity > 0 && item.quantity < 10) {
                toast("Low Stock Alert", {
                    description: `${item.itemName} (SKU: ${item.sku}) has only ${item.quantity} units left.`,
                    icon: "⚠️",
                    duration: 5000,
                });
            }
        });
    };

    const fetchItems = async () => {
        setLoading(true);
        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`${API_BASE_URL}/inventory/all`, {
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            });
            if (res.ok) {
                const data = await res.json();
                setItems(data);
                // Check for low stock on load
                checkLowStock(data);
            }
        } catch (error) {
            console.error("Error fetching inventory:", error);
            toast.error("Failed to load inventory");
        } finally {
            setLoading(false);
        }
    };

    const fetchSales = async () => {
        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`${API_BASE_URL}/inventory/sales`, {
                headers: { "Authorization": `Bearer ${token}` }
            });
            if (res.ok) {
                const data = await res.json();
                setSales(data.sales || []);
            }
        } catch (error) {
            console.error("Error fetching sales:", error);
            toast.error("Error fetching sales history");
        } finally {
            setLoading(false);
        }
    };

    const handleVoiceApply = async () => {
        if (!transcript.trim()) {
            toast.error("Please provide voice transcript");
            return;
        }

        const parsedSales = parseVoiceInventoryText(transcript);
        if (parsedSales.length === 0) {
            toast.error("Could not find any sale commands. Try: 'Sell 5 units of [item name]'");
            return;
        }

        setIsProcessingVoice(true);
        let successCount = 0;
        let failCount = 0;

        for (const sale of parsedSales) {
            // Find item by name or SKU
            const item = items.find(i =>
                i.itemName.toLowerCase().includes(sale.itemNameOrSku.toLowerCase()) ||
                i.sku.toLowerCase() === sale.itemNameOrSku.toLowerCase()
            );

            if (!item) {
                toast.error(`Item "${sale.itemNameOrSku}" not found`);
                failCount++;
                continue;
            }

            if (item.quantity < sale.quantitySold) {
                toast.error(`Insufficient stock for "${item.itemName}"`);
                failCount++;
                continue;
            }

            try {
                const token = localStorage.getItem("token");
                const res = await fetch(`${API_BASE_URL}/inventory/sell/${item._id}`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        "Authorization": `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        quantitySold: sale.quantitySold
                    })
                });

                if (res.ok) {
                    successCount++;
                } else {
                    const data = await res.json();
                    toast.error(`Error selling ${item.itemName}: ${data.message}`);
                    failCount++;
                }
            } catch (error) {
                toast.error(`Error connecting for ${item.itemName}`);
                failCount++;
            }
        }

        if (successCount > 0) {
            toast.success(`Successfully processed ${successCount} sales!`);
            fetchItems();
            setTranscript("");
            setActiveTab("items");
            setActiveSubTab("sold");
        }

        if (failCount > 0) {
            toast.error(`Failed to process ${failCount} items.`);
        }

        setIsProcessingVoice(false);
    };

    const handleInputChange = (field: string, value: string) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    };

    const addItem = async () => {
        if (!formData.itemName || !formData.sku || !formData.quantity || !formData.price) {
            toast.error("Please fill in all required fields");
            return;
        }

        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`${API_BASE_URL}/inventory/add`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    ...formData,
                    quantity: Number(formData.quantity),
                    price: Number(formData.price)
                })
            });

            if (res.ok) {
                toast.success("Item added successfully!");
                setFormData({
                    itemName: "",
                    sku: "",
                    hsnCode: "",
                    quantity: "",
                    unit: "Pcs",
                    price: "",
                    category: "General",
                    gstRate: "0",
                    stateOfSupply: ""
                });
                fetchItems();
                setActiveTab("items");
            } else {
                toast.error("Failed to add item");
            }
        } catch (error) {
            console.error("Error adding item:", error);
            toast.error("Error adding item");
        }
    };

    const deleteItem = (id: string) => {
        setItemToDelete(id);
        setIsItemDeleteDialogOpen(true);
    };

    const confirmDeleteItem = async () => {
        if (!itemToDelete) return;

        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`${API_BASE_URL}/inventory/${itemToDelete}`, {
                method: 'DELETE',
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            });

            if (res.ok) {
                setItems(prev => prev.filter(item => item._id !== itemToDelete));
                toast.success("Item deleted");
                fetchPurchaseInvoices();
                fetchSales();
                fetchItems();
                window.dispatchEvent(new Event("storage"));
            } else {
                toast.error("Failed to delete item");
            }
        } catch (error) {
            console.error("Error deleting item:", error);
            toast.error("Error deleting item");
        } finally {
            setIsItemDeleteDialogOpen(false);
            setItemToDelete(null);
        }
    };

    const handleSellClick = (item: InventoryItem) => {
        setSelectedItem(item);
        setSellQuantity("1");
        setSellStateOfSupply(item.stateOfSupply || "");
        setIsSellDialogOpen(true);
    };

    const submitSell = async () => {
        if (!selectedItem || !sellQuantity) return;

        const qty = parseInt(sellQuantity);

        if (qty <= 0) {
            toast.error("Quantity must be greater than 0");
            return;
        }
        if (qty > selectedItem.quantity) {
            toast.error("Insufficient stock");
            return;
        }

        setIsSelling(true);
        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`${API_BASE_URL}/inventory/sell/${selectedItem._id}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    quantitySold: qty,
                    stateOfSupply: sellStateOfSupply
                })
            });

            if (res.ok) {
                const data = await res.json();
                toast.success(`Sold ${qty} units of ${selectedItem.itemName}`);
                setIsSellDialogOpen(false);

                // Check if remaining stock is low
                const remainingQty = selectedItem.quantity - qty;
                if (remainingQty > 0 && remainingQty < 10) {
                    toast("Low Stock Warning", {
                        description: `${selectedItem.itemName} is now at ${remainingQty} units.`,
                        icon: "🚨",
                        duration: 6000
                    });
                }

                fetchItems(); // Refresh items
            } else {
                const data = await res.json();
                toast.error(data.message || "Failed to sell item");
            }
        } catch (error) {
            console.error("Error selling item:", error);
            toast.error("Error selling item");
        } finally {
            setIsSelling(false);
        }
    };

    const filteredItems = items.filter(item =>
        (item.itemName.toLowerCase().includes(searchTerm.toLowerCase()) ||
            item.sku.toLowerCase().includes(searchTerm.toLowerCase())) &&
        item.quantity > 0
    );

    const filteredSales = sales.filter((sale: any) =>
        (sale.itemName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (sale.sku || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (sale.invoiceNumber || '').toLowerCase().includes(searchTerm.toLowerCase())
    );

    const handleBackToDashboard = () => {
        navigate("/dashboard");
    };

    return (
        <div className="liquid-page min-h-screen overflow-hidden text-slate-950">
            <div className="liquid-backdrop fixed inset-0 pointer-events-none" />

            {/* Header */}
            <header className="sticky top-0 z-20 border-b border-white/40 bg-white/24 backdrop-blur-2xl">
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
                            onClick={() => navigate("/inventory/purchase-templates")}
                            className="mb-4 rounded-full border border-white/60 bg-white/45 text-slate-700 hover:bg-white/70 hover:text-slate-950 flex items-center gap-1.5"
                        >
                            <Layout className="h-4 w-4 text-indigo-600" />
                            Purchase Invoice Templates
                        </Button>
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="liquid-icon flex h-16 w-16 items-center justify-center rounded-[22px]">
                            <Package className="h-8 w-8 text-slate-900" />
                        </div>
                        <div>
                            <h1 className="text-4xl font-semibold tracking-tight text-slate-950">
                                Inventory Management
                            </h1>
                            <p className="mt-1 text-slate-600">Track stock, manage items, and monitor assets</p>
                        </div>
                    </div>
                </div>
            </header>

            {/* Main Content */}
            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 relative z-10">
                <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-8">
                    {/* Tabs Navigation — exact match with Invoice Automation */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
                        {[
                            { id: "items", label: "Items", icon: Archive, desc: "Stock & sales history" },
                            { id: "add", label: "Add Item", icon: Plus, desc: "Register new stock" },
                            { id: "purchase", label: "Purchase", icon: ShoppingCart, desc: "Record purchase bill" },
                            { id: "voice", label: "Voice", icon: Mic, desc: "Dictate stock entry" },
                        ].map(({ id, label, icon: Icon, desc }) => (
                            <button
                                key={id}
                                type="button"
                                onClick={() => setActiveTab(id)}
                                className={`flex items-center justify-between p-4 md:p-6 rounded-[24px] border transition-all duration-300 ${
                                    activeTab === id
                                        ? "bg-slate-950 text-white border-slate-950 shadow-lg"
                                        : "bg-white/42 border-white/55 text-slate-700 hover:bg-white/70 hover:text-slate-950"
                                }`}
                            >
                                <div className="flex items-center gap-3">
                                    <div className={`p-2 md:p-3 rounded-[16px] ${activeTab === id ? "bg-white/10" : "bg-slate-100"}`}>
                                        <Icon className={`h-5 w-5 md:h-6 md:w-6 ${activeTab === id ? "text-white" : "text-slate-900"}`} />
                                    </div>
                                    <div className="text-left">
                                        <h3 className="text-sm md:text-xl font-bold">{label}</h3>
                                        <p className={`text-xs ${activeTab === id ? "text-white/70" : "text-slate-500"} hidden md:block`}>{desc}</p>
                                    </div>
                                </div>
                            </button>
                        ))}
                    </div>

                    <TabsContent value="items">
                        <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-8 shadow-sm">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                                <div>
                                    <h2 className="text-2xl font-semibold tracking-tight text-slate-950 flex items-center gap-3">
                                        {activeSubTab === "instock" ? (
                                            <Package className="h-6 w-6 text-slate-900" />
                                        ) : (
                                            <ShoppingCart className="h-6 w-6 text-slate-900" />
                                        )}
                                        {activeSubTab === "instock" ? "Inventory Items" : "Sales History"}
                                    </h2>
                                    <p className="text-slate-500 mt-1">
                                        {activeSubTab === "instock"
                                            ? `${items.filter(item => item.quantity > 0).length} items in stock`
                                            : `${sales.length} sales transactions recorded`}
                                    </p>
                                </div>
                                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setActiveSubTab("instock")}
                                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                                                activeSubTab === "instock"
                                                    ? "bg-slate-900 text-white shadow-sm"
                                                    : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                                            }`}
                                        >
                                            <Package className="h-3.5 w-3.5 inline-block mr-1.5" />
                                            In Stock
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setActiveSubTab("sold")}
                                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                                                activeSubTab === "sold"
                                                    ? "bg-slate-900 text-white shadow-sm"
                                                    : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                                            }`}
                                        >
                                            <ShoppingCart className="h-3.5 w-3.5 inline-block mr-1.5" />
                                            Sales History
                                        </button>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <div className="relative">
                                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                                            <Input
                                                placeholder="Search..."
                                                value={searchTerm}
                                                onChange={(e) => setSearchTerm(e.target.value)}
                                                className="pl-11 h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 w-full sm:w-64"
                                            />
                                        </div>
                                        <VoiceButton
                                            onTranscript={(text) => setSearchTerm(text)}
                                            onClear={() => setSearchTerm("")}
                                        />
                                        <Button
                                            onClick={activeSubTab === "instock" ? exportInventoryItemsToCSV : exportSalesHistoryToCSV}
                                            className="h-10 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-semibold flex items-center gap-2 shadow-sm transition-all"
                                        >
                                            <Download className="h-4 w-4" />
                                            Export CSV
                                        </Button>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-4">
                                {loading ? (
                                    <div className="text-center text-slate-500 py-12">
                                        <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-slate-900" />
                                        Loading data...
                                    </div>
                                ) : activeSubTab === "instock" ? (
                                    filteredItems.length > 0 ? (
                                        filteredItems.map((item) => (
                                            <div key={item._id} className="p-5 bg-white/80 border border-slate-200 rounded-[24px] hover:bg-white hover:border-slate-300 transition-all flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 shadow-sm">
                                                <div>
                                                    <div className="flex items-center gap-3">
                                                        <h3 className="text-lg font-semibold text-slate-950">{item.itemName}</h3>
                                                        <Badge variant="outline" className="border-slate-200 bg-slate-100 text-slate-700">{item.category}</Badge>
                                                    </div>
                                                    <p className="text-slate-500 text-sm mt-0.5">SKU: {item.sku}{item.hsnCode ? ` | HSN: ${item.hsnCode}` : ''}</p>
                                                </div>
                                                <div className="flex items-center justify-between sm:justify-end gap-6">
                                                    <div className="text-left sm:text-right">
                                                        <p className="text-slate-950 font-bold text-lg">₹{item.price}</p>
                                                        <p className="text-slate-500 text-sm">Qty: {item.quantity} {item.unit || 'Pcs'}</p>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => deleteItem(item._id!)}
                                                            className="rounded-xl border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 hover:text-rose-700"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    </div>
                                                </div>
                                            </div>
                                        ))
                                    ) : (
                                        <div className="text-center py-12 text-slate-500 bg-slate-50 rounded-[24px] border border-slate-200">
                                            No items found matching your search.
                                        </div>
                                    )
                                ) : (
                                    filteredSales.length > 0 ? (
                                        filteredSales.map((sale) => (
                                            <div key={sale._id} className="p-5 bg-white/80 border border-slate-200 rounded-[24px] hover:bg-white hover:border-slate-300 transition-all grid grid-cols-1 md:grid-cols-12 gap-4 items-center shadow-sm">
                                                <div className="md:col-span-4">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <h3 className="text-lg font-semibold text-slate-950">{sale.itemName}</h3>
                                                        <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200">Sold</Badge>
                                                        {(sale as any).invoiceNumber && (
                                                            <Badge variant="outline" className="border-indigo-200 bg-indigo-50 text-indigo-700 text-xs">
                                                                {(sale as any).invoiceNumber}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <p className="text-slate-500 text-sm mt-0.5">SKU: {sale.sku} • {new Date(sale.saleDate).toLocaleDateString()}</p>
                                                    {sale.stateOfSupply && (
                                                        <div className="flex items-center gap-1 mt-1">
                                                            <Shield className="h-3 w-3 text-slate-400" />
                                                            <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Supply: {sale.stateOfSupply}</span>
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="md:col-span-2 text-left md:text-right md:border-r border-slate-200 md:pr-4">
                                                    <p className="text-slate-500 text-xs uppercase font-medium">Quantity</p>
                                                    <p className="text-slate-900 font-semibold">{sale.quantitySold} x ₹{sale.unitPrice}</p>
                                                </div>
                                                <div className="md:col-span-2 text-left md:text-right md:border-r border-slate-200 md:pr-4">
                                                    <p className="text-slate-500 text-xs uppercase font-medium">Subtotal</p>
                                                    <p className="text-slate-900 font-semibold">₹{sale.subtotal.toFixed(2)}</p>
                                                </div>
                                                <div className="md:col-span-2 text-left md:text-right md:border-r border-slate-200 md:pr-4">
                                                    <p className="text-slate-500 text-xs uppercase font-medium">Tax Breakdown</p>
                                                    <div className="text-slate-700 text-xs space-y-0.5">
                                                        {sale.sgstRate > 0 && <p>SGST ({sale.sgstRate}%): ₹{sale.sgstAmount.toFixed(2)}</p>}
                                                        {sale.cgstRate > 0 && <p>CGST ({sale.cgstRate}%): ₹{sale.cgstAmount.toFixed(2)}</p>}
                                                        {sale.igstRate > 0 && <p>IGST ({sale.igstRate}%): ₹{sale.igstAmount.toFixed(2)}</p>}
                                                        {sale.gstRate > 0 && !(sale.sgstRate || sale.cgstRate || sale.igstRate) && (
                                                            <p>GST ({sale.gstRate}%): ₹{sale.gstAmount.toFixed(2)}</p>
                                                        )}
                                                        {sale.gstRate === 0 && <p className="text-slate-400 italic">No Tax</p>}
                                                    </div>
                                                </div>
                                                <div className="md:col-span-2 text-left md:text-right">
                                                    <p className="text-slate-500 text-xs uppercase font-medium">Grand Total</p>
                                                    <p className="text-emerald-600 font-bold text-lg">₹{sale.grandTotal.toFixed(2)}</p>
                                                </div>
                                            </div>
                                        ))
                                    ) : (
                                        <div className="text-center py-12 text-slate-500 bg-slate-50 rounded-[24px] border border-slate-200">
                                            No sales history found.
                                        </div>
                                    )
                                )}
                            </div>

                            <Dialog open={isSellDialogOpen} onOpenChange={setIsSellDialogOpen}>
                                <DialogContent className="bg-white border border-slate-200 text-slate-950 rounded-[28px]">
                                    <DialogHeader>
                                        <DialogTitle className="text-slate-950">Sell Item: {selectedItem?.itemName}</DialogTitle>
                                        <DialogDescription className="text-slate-500">
                                            Confirm sale details.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <div className="space-y-4 py-4">
                                        <div className="space-y-2">
                                            <Label className="text-slate-800 text-sm font-semibold">Quantity Sold</Label>
                                            <ZeroClearInput
                                                value={sellQuantity}
                                                onChangeValue={(val) => setSellQuantity(val)}
                                                allowDecimals={false}
                                                min={1}
                                                max={selectedItem?.quantity}
                                                defaultZeroValue="1"
                                                className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900"
                                                placeholder="1"
                                            />
                                            <div className="space-y-2 pt-2">
                                                <Label className="text-slate-800 text-sm font-semibold">State of Supply</Label>
                                                <Select value={sellStateOfSupply} onValueChange={setSellStateOfSupply}>
                                                    <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900">
                                                        <SelectValue placeholder="Select State" />
                                                    </SelectTrigger>
                                                    <SelectContent className="bg-white border border-slate-200 text-slate-900 max-h-[300px]">
                                                        {INDIAN_STATES.map(state => (
                                                            <SelectItem key={state} value={state}>{state}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <p className="text-xs text-slate-500">Stock: {selectedItem?.quantity}</p>
                                        </div>

                                        {/* Preview Calculation */}
                                        {(() => {
                                            const qty = parseInt(sellQuantity) || 0;
                                            const price = selectedItem?.price || 0;
                                            const subtotal = qty * price;
                                            const itemState = selectedItem?.stateOfSupply || "";
                                            const sellState = sellStateOfSupply;
                                            const isInterState = itemState && sellState && itemState !== sellState;

                                            const itemGstRate = selectedItem?.gstRate || ((selectedItem?.sgst || 0) + (selectedItem?.cgst || 0) + (selectedItem?.igst || 0));

                                            const igstRate = isInterState ? itemGstRate : 0;
                                            const sgstRate = isInterState ? 0 : itemGstRate / 2;
                                            const cgstRate = isInterState ? 0 : itemGstRate / 2;

                                            const igstAmount = (subtotal * igstRate) / 100;
                                            const sgstAmount = (subtotal * sgstRate) / 100;
                                            const cgstAmount = (subtotal * cgstRate) / 100;
                                            const totalTax = igstAmount + sgstAmount + cgstAmount;
                                            const grandTotal = subtotal + totalTax;

                                            return (
                                                <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-2 text-sm">
                                                    <div className="flex justify-between">
                                                        <span className="text-slate-600">Subtotal ({sellQuantity} x ₹{price})</span>
                                                        <span className="font-semibold text-slate-900">₹{subtotal.toFixed(2)}</span>
                                                    </div>

                                                    {itemState && sellState && (
                                                        <div className={`text-xs py-1 px-2 rounded ${isInterState ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>
                                                            {isInterState
                                                                ? `Inter-State Sale: ${itemState} → ${sellState} (IGST applies)`
                                                                : `Intra-State Sale: ${itemState} (SGST + CGST applies)`
                                                            }
                                                        </div>
                                                    )}

                                                    {sgstRate > 0 && (
                                                        <div className="flex justify-between text-slate-600">
                                                            <span>SGST ({sgstRate.toFixed(1)}%)</span>
                                                            <span>₹{sgstAmount.toFixed(2)}</span>
                                                        </div>
                                                    )}

                                                    {cgstRate > 0 && (
                                                        <div className="flex justify-between text-slate-600">
                                                            <span>CGST ({cgstRate.toFixed(1)}%)</span>
                                                            <span>₹{cgstAmount.toFixed(2)}</span>
                                                        </div>
                                                    )}

                                                    {igstRate > 0 && (
                                                        <div className="flex justify-between text-amber-700">
                                                            <span>IGST ({igstRate}%)</span>
                                                            <span>₹{igstAmount.toFixed(2)}</span>
                                                        </div>
                                                    )}

                                                    {itemGstRate === 0 && !isInterState && (
                                                        <div className="flex justify-between text-slate-400 italic">
                                                            <span>No Tax (0% GST)</span>
                                                            <span>₹0.00</span>
                                                        </div>
                                                    )}

                                                    <div className="border-t border-slate-200 pt-2 flex justify-between font-bold text-emerald-700">
                                                        <span>Grand Total</span>
                                                        <span>₹{grandTotal.toFixed(2)}</span>
                                                    </div>
                                                </div>
                                            );
                                        })()}
                                    </div>
                                    <DialogFooter>
                                        <Button variant="outline" onClick={() => setIsSellDialogOpen(false)} className="rounded-full border-slate-200 text-slate-700 hover:bg-slate-100">Cancel</Button>
                                        <Button onClick={submitSell} disabled={isSelling} className="rounded-full bg-slate-950 hover:bg-slate-800 text-white">
                                            {isSelling ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ShoppingCart className="h-4 w-4 mr-2" />}
                                            Confirm Sale
                                        </Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        </Card>
                    </TabsContent>

                    <TabsContent value="add">
                        <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-8 shadow-sm">
                            <div className="mb-6">
                                <h2 className="text-2xl font-semibold tracking-tight text-slate-950 flex items-center gap-3">
                                    <Plus className="h-6 w-6 text-slate-900" />
                                    Add New Item
                                </h2>
                                <p className="text-slate-500 mt-1">Add a new item to your inventory</p>
                            </div>
                            <div className="space-y-6">
                                <div className="space-y-2">
                                    <Label className="text-slate-800 text-sm font-semibold">Item Name</Label>
                                    <div className="flex items-center gap-2">
                                        <Input
                                            value={formData.itemName}
                                            onChange={(e) => handleInputChange("itemName", e.target.value)}
                                            className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-350"
                                            placeholder="e.g. Office Chair"
                                        />
                                        <VoiceButton
                                            onTranscript={(text) => handleInputChange("itemName", text)}
                                            onClear={() => handleInputChange("itemName", "")}
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <Label className="text-slate-800 text-sm font-semibold">SKU</Label>
                                        <div className="flex items-center gap-2">
                                            <Input
                                                value={formData.sku}
                                                onChange={(e) => handleInputChange("sku", e.target.value)}
                                                className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-350"
                                                placeholder="e.g. FURN-001"
                                            />
                                            <VoiceButton
                                                onTranscript={(text) => handleInputChange("sku", text)}
                                                onClear={() => handleInputChange("sku", "")}
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="text-slate-800 text-sm font-semibold">HSN Code</Label>
                                        <Input
                                            value={formData.hsnCode}
                                            onChange={(e) => handleInputChange("hsnCode", e.target.value)}
                                            className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-350"
                                            placeholder="e.g. 9403"
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <Label className="text-slate-800 text-sm font-semibold">Unit</Label>
                                        <Select value={formData.unit} onValueChange={(val) => handleInputChange("unit", val)}>
                                            <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900">
                                                <SelectValue placeholder="Select Unit" />
                                            </SelectTrigger>
                                            <SelectContent className="bg-white border border-slate-200 text-slate-900">
                                                {UNITS.map(unit => (
                                                    <SelectItem key={unit} value={unit}>{unit}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <div className="flex justify-between items-center">
                                            <Label className="text-slate-800 text-sm font-semibold">Category</Label>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setIsAddingCategory(!isAddingCategory)}
                                                className="h-6 text-indigo-600 hover:text-indigo-700 font-semibold"
                                            >
                                                {isAddingCategory ? "Cancel" : "+ Add New"}
                                            </Button>
                                        </div>

                                        {isAddingCategory ? (
                                            <div className="flex gap-2 animate-in fade-in slide-in-from-top-2 duration-300">
                                                <Input
                                                    value={newCategoryName}
                                                    onChange={(e) => setNewCategoryName(e.target.value)}
                                                    placeholder="Category name"
                                                    className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900"
                                                />
                                                <Button
                                                    onClick={handleAddCategory}
                                                    disabled={isSavingCategory || !newCategoryName.trim()}
                                                    className="bg-slate-950 hover:bg-slate-800 text-white h-10 px-4 rounded-[14px]"
                                                >
                                                    {isSavingCategory ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add"}
                                                </Button>
                                            </div>
                                        ) : (
                                            <Select value={formData.category} onValueChange={(val) => handleInputChange("category", val)}>
                                                <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900">
                                                    <SelectValue placeholder="Select Category" />
                                                </SelectTrigger>
                                                <SelectContent className="bg-white border border-slate-200 text-slate-900">
                                                    <SelectItem value="General">General</SelectItem>
                                                    <SelectItem value="Electronics">Electronics</SelectItem>
                                                    <SelectItem value="Furniture">Furniture</SelectItem>
                                                    <SelectItem value="Stationery">Stationery</SelectItem>
                                                    {customCategories.map(cat => (
                                                        <div key={cat._id} className="flex items-center justify-between px-2 hover:bg-slate-50 transition-colors">
                                                            <SelectItem value={cat.name} className="flex-1">{cat.name}</SelectItem>
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                onClick={(e) => {
                                                                    e.preventDefault();
                                                                    e.stopPropagation();
                                                                    handleDeleteCategory(cat._id);
                                                                }}
                                                                className="h-6 w-6 text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                                                            >
                                                                <Trash2 className="h-3 w-3" />
                                                            </Button>
                                                        </div>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        )}
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                    <div className="space-y-2">
                                        <Label className="text-slate-800 text-sm font-semibold">Price (₹)</Label>
                                        <div className="flex items-center gap-2">
                                            <ZeroClearInput
                                                value={formData.price}
                                                onChangeValue={(val) => handleInputChange("price", val)}
                                                allowDecimals={true}
                                                defaultZeroValue="0"
                                                className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900"
                                                placeholder="0.00"
                                            />
                                            <VoiceButton
                                                onTranscript={(text) => handleInputChange("price", text)}
                                                onClear={() => handleInputChange("price", "")}
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="text-slate-800 text-sm font-semibold">State of Supply</Label>
                                        <Select
                                            value={formData.stateOfSupply}
                                            onValueChange={(val) => handleInputChange("stateOfSupply", val)}
                                        >
                                            <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900">
                                                <SelectValue placeholder="Select State" />
                                            </SelectTrigger>
                                            <SelectContent className="bg-white border border-slate-200 text-slate-900 max-h-[300px]">
                                                {INDIAN_STATES.map(state => (
                                                    <SelectItem key={state} value={state}>{state}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="text-slate-800 text-sm font-semibold">Quantity</Label>
                                        <div className="flex items-center gap-2">
                                            <ZeroClearInput
                                                value={formData.quantity}
                                                onChangeValue={(val) => handleInputChange("quantity", val)}
                                                allowDecimals={false}
                                                defaultZeroValue="0"
                                                className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900"
                                                placeholder="0"
                                            />
                                            <VoiceButton
                                                onTranscript={(text) => handleInputChange("quantity", text)}
                                                onClear={() => handleInputChange("quantity", "")}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Tax Information Section */}
                                <div className="space-y-4 pt-4 border-t border-slate-200">
                                    <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                                        <Shield className="h-4 w-4 text-slate-800" /> GST Rate
                                    </h3>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div className="space-y-2">
                                            <Label className="text-slate-800 text-sm font-semibold">GST Slab (%)</Label>
                                            <Select
                                                value={formData.gstRate}
                                                onValueChange={(val) => handleInputChange("gstRate", val)}
                                            >
                                                <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900">
                                                    <SelectValue placeholder="Select GST Rate" />
                                                </SelectTrigger>
                                                <SelectContent className="bg-white border border-slate-200 text-slate-900">
                                                    {GST_SLABS.map(rate => (
                                                        <SelectItem key={rate} value={rate}>{rate}%</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-slate-600 text-sm font-semibold">Tax Split Preview</Label>
                                            <div className="bg-slate-50 border border-slate-200 rounded-[14px] p-3 text-sm">
                                                <p className="text-slate-700">
                                                    <span className="font-semibold text-slate-900">Intra-State:</span> SGST {(parseFloat(formData.gstRate) / 2).toFixed(1)}% + CGST {(parseFloat(formData.gstRate) / 2).toFixed(1)}%
                                                </p>
                                                <p className="text-slate-700 mt-1">
                                                    <span className="font-semibold text-slate-900">Inter-State:</span> IGST {formData.gstRate}%
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <Button onClick={addItem} className="w-full bg-slate-950 hover:bg-slate-800 text-white font-bold h-12 rounded-full mt-4 shadow-sm">
                                    Add Item
                                </Button>
                            </div>
                        </Card>
                    </TabsContent>

                    {/* Purchase Invoice Tab */}
                    <TabsContent value="purchase">
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                            {/* Left Column - Form & Items (2 cols) */}
                            <div className="lg:col-span-2 space-y-6">
                                {/* 1. Top Settings Card */}
                                <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-5 space-y-4">
                                    <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-3">
                                        <div className="space-y-2">
                                            <Label className="text-slate-800 text-sm font-semibold">Transaction Type</Label>
                                            <Select
                                                value={purchaseInvoice.customerType}
                                                onValueChange={(val: 'B2B' | 'B2C') => setPurchaseInvoice(prev => ({
                                                    ...prev,
                                                    customerType: val,
                                                    customerGstin: val === 'B2C' ? '' : prev.customerGstin,
                                                }))}
                                            >
                                                <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-350">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-white border border-slate-200 text-slate-900">
                                                    <SelectItem value="B2B">B2B</SelectItem>
                                                    <SelectItem value="B2C">B2C</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>
                                </Card>

                                {/* 2. Supplier Details */}
                                <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-5">
                                    <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                                        <Building2 className="h-5 w-5 text-slate-800" />
                                        Supplier Details
                                    </h2>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label className="text-slate-800 text-sm font-semibold">Supplier Name *</Label>
                                            <Input
                                                value={purchaseInvoice.supplierName}
                                                onChange={(e) => setPurchaseInvoice(prev => ({ ...prev, supplierName: e.target.value }))}
                                                className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-350"
                                                placeholder="Supplier name"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-slate-800 text-sm font-semibold">Phone</Label>
                                            <Input
                                                value={purchaseInvoice.phone}
                                                onChange={(e) => setPurchaseInvoice(prev => ({ ...prev, phone: e.target.value }))}
                                                className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-350"
                                                placeholder="Phone number"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-slate-800 text-sm font-semibold">GSTIN</Label>
                                            <Input
                                                value={purchaseInvoice.gstin}
                                                onChange={(e) => setPurchaseInvoice(prev => ({ ...prev, gstin: e.target.value }))}
                                                className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-350 uppercase"
                                                placeholder="Supplier GSTIN"
                                            />
                                        </div>
                                    </div>
                                </Card>

                                {/* 3. Banking Details */}
                                <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-5">
                                    <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                                        <CreditCard className="h-5 w-5 text-slate-800" />
                                        Banking Details
                                    </h2>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label className="text-slate-800 text-sm font-semibold">Bank Name</Label>
                                            <Input
                                                value={purchaseInvoice.bankName || ''}
                                                onChange={(e) => setPurchaseInvoice(prev => ({ ...prev, bankName: e.target.value }))}
                                                className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-400"
                                                placeholder="e.g. HDFC Bank"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-slate-800 text-sm font-semibold">Account Type</Label>
                                            <Select
                                                value={purchaseInvoice.accountType || 'Current'}
                                                onValueChange={(val) => setPurchaseInvoice(prev => ({ ...prev, accountType: val }))}
                                            >
                                                <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-400">
                                                    <SelectValue placeholder="Account Type" />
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
                                                value={purchaseInvoice.accountNumber || ''}
                                                onChange={(e) => setPurchaseInvoice(prev => ({ ...prev, accountNumber: e.target.value }))}
                                                className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-400"
                                                placeholder="Account Number"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-slate-800 text-sm font-semibold">IFSC Code</Label>
                                            <Input
                                                value={purchaseInvoice.ifscCode || ''}
                                                onChange={(e) => setPurchaseInvoice(prev => ({ ...prev, ifscCode: e.target.value }))}
                                                className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-400 uppercase"
                                                placeholder="IFSC Code"
                                            />
                                        </div>
                                    </div>
                                </Card>

                                {/* 4. Buyer / Customer Details */}
                                <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-5">
                                    <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                                        <User className="h-5 w-5 text-slate-800" />
                                        Buyer / Customer Details
                                    </h2>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {/* Row 1: Customer Name * & Phone Number */}
                                        <div className="space-y-2 relative" ref={customerDropdownRef}>
                                            <div className="flex items-center justify-between">
                                                <Label className="text-slate-800 text-sm font-semibold">Customer Name *</Label>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setIsCustomerDropdownOpen(false);
                                                        setNewCustomerForm({
                                                            customerType: purchaseInvoice.customerType || "B2C",
                                                            name: purchaseInvoice.customerName || "",
                                                            phone: purchaseInvoice.customerPhone || "",
                                                            gstin: purchaseInvoice.customerGstin || "",
                                                        });
                                                        setIsAddCustomerOpen(true);
                                                    }}
                                                    className="text-xs text-indigo-700 hover:text-indigo-900 font-bold hover:underline bg-transparent border-0 p-0 shadow-none outline-none ring-0 focus:outline-none focus:ring-0 cursor-pointer"
                                                    style={{ background: "transparent", border: "none", boxShadow: "none", padding: 0 }}
                                                >
                                                    + Add Customer
                                                </button>
                                            </div>
                                            <Input
                                                value={purchaseInvoice.customerName}
                                                onChange={(e) => {
                                                    setPurchaseInvoice(prev => ({ ...prev, customerName: e.target.value }));
                                                    setIsCustomerDropdownOpen(true);
                                                }}
                                                onFocus={() => setIsCustomerDropdownOpen(true)}
                                                className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-350"
                                                placeholder="Search or enter customer name"
                                                autoComplete="off"
                                            />
                                            {(() => {
                                                const filtered = accountCustomers.filter(cust =>
                                                    !purchaseInvoice.customerName ||
                                                    cust.name.toLowerCase().includes(purchaseInvoice.customerName.toLowerCase()) ||
                                                    (cust.phone && cust.phone.includes(purchaseInvoice.customerName)) ||
                                                    (cust.gstin && cust.gstin.toLowerCase().includes(purchaseInvoice.customerName.toLowerCase()))
                                                );

                                                if (!isCustomerDropdownOpen || filtered.length === 0) return null;

                                                return (
                                                    <div className="absolute z-50 left-0 right-0 top-full mt-1.5 max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-md p-1.5 space-y-1">
                                                        {filtered.map((cust, idx) => (
                                                            <div
                                                                key={cust._id || `${cust.name}-${idx}`}
                                                                onClick={() => {
                                                                    setPurchaseInvoice(prev => ({
                                                                        ...prev,
                                                                        customerName: cust.name,
                                                                        customerPhone: cust.phone || "",
                                                                        customerGstin: (cust.gstin || "").toUpperCase(),
                                                                        customerType: cust.gstin ? 'B2B' : (cust.customerType || 'B2C'),
                                                                    }));
                                                                    setIsCustomerDropdownOpen(false);
                                                                }}
                                                                className="p-2.5 rounded-lg hover:bg-slate-50 cursor-pointer flex justify-between items-center text-xs text-left transition-colors border border-transparent hover:border-slate-100"
                                                            >
                                                                <div className="flex-1 min-w-0 pr-2">
                                                                    <p className="font-semibold text-slate-900 truncate">{cust.name}</p>
                                                                    {cust.phone && <p className="text-[11px] text-slate-500">{cust.phone}</p>}
                                                                </div>
                                                                <div className="text-right flex-shrink-0">
                                                                    {cust.gstin ? (
                                                                        <span className="inline-block px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-700 border border-slate-200">
                                                                            GST: {cust.gstin}
                                                                        </span>
                                                                    ) : (
                                                                        <span className="inline-block px-1.5 py-0.5 text-[10px] rounded bg-slate-50 text-slate-500">
                                                                            B2C
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        ))}
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setIsCustomerDropdownOpen(false);
                                                            }}
                                                            className="w-full py-1 text-[11px] text-slate-500 hover:text-slate-700 border-t border-slate-100 mt-1 text-center font-medium"
                                                        >
                                                            Close
                                                        </button>
                                                    </div>
                                                );
                                            })()}
                                        </div>

                                        <div className="space-y-2">
                                            <Label className="text-slate-800 text-sm font-semibold">Phone Number</Label>
                                            <Input
                                                value={purchaseInvoice.customerPhone}
                                                onChange={(e) => setPurchaseInvoice(prev => ({ ...prev, customerPhone: e.target.value }))}
                                                className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-350"
                                                placeholder="Customer phone"
                                            />
                                        </div>

                                        {/* Row 2: GSTIN (optional) */}
                                        <div className="space-y-2 md:col-span-2">
                                            <Label className="text-slate-800 text-sm font-semibold">GSTIN {purchaseInvoice.customerType === 'B2B' ? '*' : '(optional)'}</Label>
                                            <Input
                                                value={purchaseInvoice.customerGstin}
                                                onChange={(e) => setPurchaseInvoice(prev => ({ ...prev, customerGstin: e.target.value.toUpperCase() }))}
                                                className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 uppercase focus:border-slate-350"
                                                placeholder={purchaseInvoice.customerType === 'B2B' ? "Customer GSTIN" : "Optional for B2C"}
                                            />
                                        </div>

                                        {/* Row 3: Bill No & Bill Date */}
                                        <div className="space-y-2">
                                            <Label className="text-slate-800 text-sm font-semibold">Bill No</Label>
                                            <Input
                                                value={purchaseInvoice.billNo}
                                                onChange={(e) => setPurchaseInvoice(prev => ({ ...prev, billNo: e.target.value }))}
                                                className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-350"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-slate-800 text-sm font-semibold">Bill Date</Label>
                                            <Input
                                                type="date"
                                                value={purchaseInvoice.billDate}
                                                onChange={(e) => setPurchaseInvoice(prev => ({ ...prev, billDate: e.target.value }))}
                                                className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-350"
                                            />
                                        </div>

                                        {/* Row 4: State of Supply * */}
                                        <div className="space-y-2 md:col-span-2">
                                            <Label className="text-slate-800 text-sm font-semibold">State of Supply *</Label>
                                            <Select
                                                value={purchaseInvoice.stateOfSupply}
                                                onValueChange={(val) => setPurchaseInvoice(prev => ({ ...prev, stateOfSupply: val }))}
                                            >
                                                <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-350">
                                                    <SelectValue placeholder="Select State" />
                                                </SelectTrigger>
                                                <SelectContent className="bg-white border border-slate-200 text-slate-900 max-h-[300px]">
                                                    {INDIAN_STATES.map(state => (
                                                        <SelectItem key={state} value={state}>{state}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>

                                    {purchaseInvoice.stateOfSupply && (
                                        <div className={`mt-4 flex items-center gap-2 text-xs font-medium py-2 px-3 rounded-[14px] border ${
                                            isInterStatePurchase()
                                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                        }`}>
                                            <AlertCircle className="h-3.5 w-3.5" />
                                            {isInterStatePurchase()
                                                ? `Inter-State: ${purchaseInvoice.stateOfSupply} → ${BUSINESS_STATE} (IGST)`
                                                : `Intra-State: ${BUSINESS_STATE} (SGST + CGST)`
                                            }
                                        </div>
                                    )}
                                </Card>

                                {/* 5. Add Item */}
                                <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-5">
                                    <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                                        <Package className="h-5 w-5 text-slate-800" />
                                        Add Item
                                    </h2>
                                    <div className="space-y-4">
                                        {/* Row 1: Item Name *, Item Code, HSN / SAC Code */}
                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                            <div className="col-span-2 space-y-2">
                                                <Label className="text-slate-800 text-sm font-semibold">Item Name *</Label>
                                                <Input
                                                    value={purchaseNewItem.itemName}
                                                    onChange={(e) => applyHsnSacAutomation('itemName', e.target.value)}
                                                    className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-300"
                                                    placeholder="Item name"
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label className="text-slate-800 text-sm font-semibold">Item Code</Label>
                                                <Input
                                                    value={purchaseNewItem.itemCode}
                                                    onChange={(e) => applyHsnSacAutomation('itemCode', e.target.value)}
                                                    className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-300"
                                                    placeholder="SKU / Code"
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label className="text-slate-800 text-sm font-semibold">HSN / SAC Code</Label>
                                                <div className="grid grid-cols-[88px_1fr] gap-2">
                                                    <Select
                                                        value={purchaseNewItem.codeType || 'HSN'}
                                                        onValueChange={(val: 'HSN' | 'SAC') => setPurchaseNewItem(prev => ({ ...prev, codeType: val }))}
                                                    >
                                                        <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent className="bg-white border border-slate-200 text-slate-900">
                                                            <SelectItem value="HSN">HSN</SelectItem>
                                                            <SelectItem value="SAC">SAC</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                    <Input
                                                        value={purchaseNewItem.hsnCode}
                                                        onChange={(e) => setPurchaseNewItem(prev => ({ ...prev, hsnCode: e.target.value }))}
                                                        className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400 focus:border-slate-300"
                                                        placeholder={purchaseNewItem.codeType === 'SAC' ? "SAC code" : "Auto/manual HSN"}
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Row 2: Qty *, Unit, Price/Unit *, Discount %, GST %, Price includes tax */}
                                        <div className="grid grid-cols-2 md:grid-cols-6 gap-3 items-end">
                                            <div className="space-y-2">
                                                <Label className="text-slate-800 text-sm font-semibold">Qty *</Label>
                                                <ZeroClearInput
                                                    value={purchaseNewItem.quantity}
                                                    onChangeValue={(_, num) => setPurchaseNewItem(prev => ({ ...prev, quantity: num }))}
                                                    allowDecimals={false}
                                                    defaultZeroValue="0"
                                                    className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-300"
                                                    placeholder="0"
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label className="text-slate-800 text-sm font-semibold">Unit</Label>
                                                <Select
                                                    value={purchaseNewItem.unit}
                                                    onValueChange={(val) => setPurchaseNewItem(prev => ({ ...prev, unit: val }))}
                                                >
                                                    <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-300">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent className="bg-white border border-slate-200 text-slate-900">
                                                        {UNITS.map(u => (
                                                            <SelectItem key={u} value={u}>{u}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div className="space-y-2">
                                                <Label className="text-slate-800 text-sm font-semibold">Price/Unit *</Label>
                                                <ZeroClearInput
                                                    value={purchaseNewItem.pricePerUnit}
                                                    onChangeValue={(_, num) => setPurchaseNewItem(prev => ({ ...prev, pricePerUnit: num }))}
                                                    allowDecimals={true}
                                                    defaultZeroValue="0"
                                                    className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-300"
                                                    placeholder="0.00"
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label className="text-slate-800 text-sm font-semibold">Discount %</Label>
                                                <ZeroClearInput
                                                    value={purchaseNewItem.discountPercent}
                                                    onChangeValue={(_, num) => setPurchaseNewItem(prev => ({ ...prev, discountPercent: num }))}
                                                    allowDecimals={true}
                                                    max={100}
                                                    defaultZeroValue="0"
                                                    className="h-10 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 focus:border-slate-300"
                                                    placeholder="0"
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label className="text-slate-800 text-sm font-semibold">GST %</Label>
                                                <Select
                                                    value={String(purchaseNewItem.taxPercent)}
                                                    onValueChange={(val) => setPurchaseNewItem(prev => ({ ...prev, taxPercent: Number(val) }))}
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
                                            <div className="flex items-center gap-2 h-10">
                                                <input
                                                    type="checkbox"
                                                    checked={purchaseNewItem.priceWithTax}
                                                    onChange={(e) => setPurchaseNewItem(prev => ({ ...prev, priceWithTax: e.target.checked }))}
                                                    className="rounded border-slate-300"
                                                />
                                                <Label className="text-slate-800 text-xs font-semibold leading-tight">Price includes tax</Label>
                                            </div>
                                        </div>

                                        {(purchaseNewItem.pricePerUnit || 0) > 0 && purchaseInvoice.stateOfSupply && (
                                            <div className="bg-slate-100 rounded-xl p-3 border border-slate-200 text-sm">
                                                {(() => {
                                                    const calc = calculatePurchaseItemAmounts(purchaseNewItem);
                                                    return (
                                                        <div className="flex flex-wrap gap-4 text-slate-700">
                                                            <span>Base: ₹{((purchaseNewItem.quantity || 0) * (purchaseNewItem.pricePerUnit || 0)).toFixed(2)}</span>
                                                            {(calc.discountAmount || 0) > 0 && <span>Disc: -₹{calc.discountAmount?.toFixed(2)}</span>}
                                                            {(calc.sgstAmount || 0) > 0 && <span>SGST: ₹{calc.sgstAmount?.toFixed(2)}</span>}
                                                            {(calc.cgstAmount || 0) > 0 && <span>CGST: ₹{calc.cgstAmount?.toFixed(2)}</span>}
                                                            {(calc.igstAmount || 0) > 0 && <span>IGST: ₹{calc.igstAmount?.toFixed(2)}</span>}
                                                            <span className="font-bold text-slate-950">Total: ₹{calc.amount?.toFixed(2)}</span>
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                        )}

                                        <Button
                                            onClick={addPurchaseItem}
                                            className="w-full h-11 bg-slate-950 hover:bg-slate-800 text-white font-bold rounded-full shadow-sm"
                                        >
                                            <Plus className="h-4 w-4 mr-2" /> Add Item
                                        </Button>
                                    </div>
                                </Card>

                                {/* Items Table */}
                                {purchaseInvoice.items.length > 0 && (
                                    <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-5">
                                        <h2 className="text-lg font-bold text-slate-900 mb-3">
                                            Items ({purchaseInvoice.items.length})
                                        </h2>
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-sm">
                                                <thead>
                                                    <tr className="border-b border-slate-200 text-slate-600 text-xs uppercase">
                                                        <th className="text-left py-2 px-2">#</th>
                                                        <th className="text-left py-2 px-2">Item</th>
                                                        <th className="text-right py-2 px-2">Qty</th>
                                                        <th className="text-right py-2 px-2">Price</th>
                                                        <th className="text-right py-2 px-2">Disc</th>
                                                        <th className="text-right py-2 px-2">Tax</th>
                                                        <th className="text-right py-2 px-2">Amount</th>
                                                        <th className="text-center py-2 px-2"></th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {purchaseInvoice.items.map((item, idx) => (
                                                        <tr key={item.id} className="border-b border-slate-100 hover:bg-slate-50/70">
                                                            <td className="py-2.5 px-2 text-slate-500">{idx + 1}</td>
                                                            <td className="py-2.5 px-2">
                                                                <div className="text-slate-950 font-semibold">{item.itemName}</div>
                                                                <div className="text-slate-500 text-xs">
                                                                    {item.itemCode && `${item.itemCode} • `}{item.hsnCode && `${item.codeType || 'HSN'}: ${item.hsnCode}`}
                                                                </div>
                                                            </td>
                                                            <td className="py-2.5 px-2 text-right text-slate-900">{item.quantity} {item.unit}</td>
                                                            <td className="py-2.5 px-2 text-right text-slate-900">₹{item.pricePerUnit.toFixed(2)}</td>
                                                            <td className="py-2.5 px-2 text-right text-slate-600">
                                                                {item.discountAmount > 0 ? `-₹${item.discountAmount.toFixed(2)}` : '-'}
                                                            </td>
                                                            <td className="py-2.5 px-2 text-right">
                                                                <div className="text-slate-700">₹{item.taxAmount.toFixed(2)}</div>
                                                                <div className="text-slate-500 text-xs">
                                                                    {item.isInterState
                                                                        ? `IGST ${item.igstRate}%`
                                                                        : `S${item.sgstRate}% C${item.cgstRate}%`
                                                                    }
                                                                </div>
                                                            </td>
                                                            <td className="py-2.5 px-2 text-right font-bold text-slate-950">₹{item.amount.toFixed(2)}</td>
                                                            <td className="py-2.5 px-2 text-center">
                                                                <Button
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    onClick={() => removePurchaseItem(item.id)}
                                                                    className="text-rose-500 hover:text-rose-700 hover:bg-rose-50 h-7 w-7 p-0"
                                                                >
                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                </Button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </Card>
                                )}
                            </div>

                            {/* 6. Right Column - Summary Panel (1 col) */}
                            <div className="lg:col-span-1 space-y-6">
                                <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-5 sticky top-6">
                                    <h2 className="text-xl font-bold text-slate-950 mb-6 flex items-center gap-3">
                                        <IndianRupee className="h-5 w-5 text-slate-900" />
                                        Summary
                                    </h2>

                                    <div className="space-y-3">
                                        <div className="flex justify-between items-center text-sm">
                                            <span className="text-slate-600">Subtotal</span>
                                            <span className="text-slate-900 font-medium">₹{purchaseInvoice.subtotal.toFixed(2)}</span>
                                        </div>

                                        {purchaseInvoice.totalSgst > 0 && (
                                            <div className="flex justify-between items-center text-sm">
                                                <span className="text-slate-600">SGST</span>
                                                <span className="text-slate-900">₹{purchaseInvoice.totalSgst.toFixed(2)}</span>
                                            </div>
                                        )}
                                        {purchaseInvoice.totalCgst > 0 && (
                                            <div className="flex justify-between items-center text-sm">
                                                <span className="text-slate-600">CGST</span>
                                                <span className="text-slate-900">₹{purchaseInvoice.totalCgst.toFixed(2)}</span>
                                            </div>
                                        )}
                                        {purchaseInvoice.totalIgst > 0 && (
                                            <div className="flex justify-between items-center text-sm">
                                                <span className="text-slate-600">IGST</span>
                                                <span className="text-slate-900">₹{purchaseInvoice.totalIgst.toFixed(2)}</span>
                                            </div>
                                        )}

                                        <div className="flex justify-between items-center text-sm border-t border-slate-200 pt-2">
                                            <span className="text-slate-600 font-semibold">Total Tax</span>
                                            <span className="text-slate-900">₹{purchaseInvoice.totalTax.toFixed(2)}</span>
                                        </div>

                                        <div className="flex justify-between items-center py-3 border-t border-slate-200">
                                            <span className="text-slate-900 font-bold text-lg">Total</span>
                                            <span className="text-2xl font-black text-slate-950">
                                                ₹{purchaseInvoice.total.toFixed(2)}
                                            </span>
                                        </div>

                                        <div className="flex justify-between items-center py-2 border-t border-slate-200">
                                            <span className="text-slate-600 font-semibold">Balance Due</span>
                                            <span className={`text-xl font-bold ${purchaseInvoice.balance > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                                                ₹{purchaseInvoice.balance.toFixed(2)}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Payment Action */}
                                    <div className="mt-4 pt-4 border-t border-slate-200 space-y-2">
                                        {purchaseInvoice.paid > 0 && (
                                            <div className="flex justify-between items-center text-sm mb-2">
                                                <span className="text-slate-600 font-semibold">Amount Paid</span>
                                                <span className="font-semibold text-emerald-600">₹{purchaseInvoice.paid.toFixed(2)}</span>
                                            </div>
                                        )}

                                        {purchaseInvoice.paymentMethod && (
                                            <div className="flex justify-between items-center text-xs text-slate-600 mb-2">
                                                <span>Payment Method</span>
                                                <span className="font-semibold uppercase tracking-wider text-slate-900">
                                                    {purchaseInvoice.paymentMethod.replace(/_/g, ' ')}
                                                </span>
                                            </div>
                                        )}

                                        <Button
                                            onClick={() => {
                                                if (purchaseInvoice.items.length === 0) {
                                                    toast.error("Please add at least one item before recording payment.");
                                                    return;
                                                }
                                                setSelectedPaymentInvoiceId(null);
                                                setPaymentForm(prev => ({
                                                    ...prev,
                                                    amount: purchaseInvoice.paid > 0 ? purchaseInvoice.paid : purchaseInvoice.total,
                                                    paymentMethod: (purchaseInvoice.paymentMethod || 'cash').toLowerCase()
                                                }));
                                                setIsRecordPaymentOpen(true);
                                            }}
                                            className={`w-full text-white rounded-xl py-6 font-bold shadow-sm transition-all flex items-center justify-center gap-2 ${
                                                isPaymentRecorded
                                                    ? "bg-emerald-600 hover:bg-emerald-700"
                                                    : "bg-slate-950 hover:bg-slate-800"
                                            }`}
                                        >
                                            <CreditCard className="h-5 w-5" />
                                            {isPaymentRecorded ? "Edit / Update Payment" : "Record Payment"}
                                        </Button>

                                        {lastSavedPurchaseId && (
                                            <Button onClick={() => downloadPurchaseInvoicePDF(purchaseInvoice)} variant="outline" className="w-full bg-white/60 border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl py-6 font-bold flex items-center justify-center gap-2">
                                                <Printer className="h-5 w-5" />
                                                Print Invoice
                                            </Button>
                                        )}
                                    </div>

                                    {/* Theme Template Section (moved right above bottom action buttons) */}
                                    <div className="mt-4 pt-4 border-t border-slate-200 space-y-1.5">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-slate-800 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                                                <Layout className="h-3.5 w-3.5 text-slate-800" />
                                                Theme Template
                                            </Label>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsEditingPurchaseTemplate(false);
                                                    setIsPurchaseTemplateModalOpen(true);
                                                }}
                                                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 underline"
                                            >
                                                Manage
                                            </button>
                                        </div>
                                        <Select
                                            value={selectedTemplateId}
                                            onValueChange={(val) => setSelectedTemplateId(val)}
                                        >
                                            <SelectTrigger className="h-10 rounded-[14px] border-slate-200 bg-white text-slate-900 focus:border-slate-350">
                                                <SelectValue placeholder="Select Template" />
                                            </SelectTrigger>
                                            <SelectContent className="bg-white border border-slate-200 text-slate-900 max-h-48 overflow-y-auto">
                                                {userTemplates.length === 0 ? (
                                                    <SelectItem value="none" disabled>Default Template</SelectItem>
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

                                    {/* Bottom Action Buttons */}
                                    <div className="mt-6 space-y-2">
                                        <div className="grid grid-cols-2 gap-2">
                                            <Button
                                                onClick={() => savePurchaseInvoice('draft')}
                                                disabled={isPurchaseSaving || (purchaseInvoice.status !== 'draft' && purchaseInvoice.status !== undefined)}
                                                variant="outline"
                                                className="h-12 rounded-xl bg-white border-slate-200 text-slate-900 font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                                            >
                                                Save Draft
                                            </Button>
                                            <Button
                                                onClick={() => {
                                                    if (!isPaymentRecorded && !lastSavedPurchaseId) {
                                                        toast.error("Please record payment before saving invoice.");
                                                        setSelectedPaymentInvoiceId(null);
                                                        setPaymentForm(prev => ({
                                                            ...prev,
                                                            amount: purchaseInvoice.total,
                                                            paymentMethod: (purchaseInvoice.paymentMethod || 'cash').toLowerCase()
                                                        }));
                                                        setIsRecordPaymentOpen(true);
                                                        return;
                                                    }
                                                    savePurchaseInvoice('completed');
                                                }}
                                                disabled={isPurchaseSaving || purchaseInvoice.items.length === 0 || (!isPaymentRecorded && !lastSavedPurchaseId)}
                                                className={`h-12 rounded-xl font-semibold transition-all duration-300 ${
                                                    !isPaymentRecorded && !lastSavedPurchaseId
                                                        ? "bg-slate-200 text-slate-400 cursor-not-allowed hover:bg-slate-200"
                                                        : "bg-slate-950 text-white hover:bg-slate-800"
                                                }`}
                                            >
                                                {isPurchaseSaving ? (
                                                    <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Saving...</>
                                                ) : (
                                                    <><Save className="h-4 w-4 mr-2" /> Save Invoice</>
                                                )}
                                            </Button>
                                        </div>

                                        {!isPaymentRecorded && !lastSavedPurchaseId && purchaseInvoice.items.length > 0 && (
                                            <div className="flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                                                <CreditCard className="h-3.5 w-3.5 text-amber-600" />
                                                <span>Record payment above to enable Save Invoice</span>
                                            </div>
                                        )}

                                        <div className="grid grid-cols-1 gap-2">
                                            <Button
                                                onClick={resetPurchaseForm}
                                                variant="outline"
                                                className="h-10 rounded-xl bg-white/60 border-slate-200 text-rose-700 hover:bg-rose-50 hover:border-rose-200 font-semibold"
                                            >
                                                <Trash2 className="h-4 w-4 mr-1.5" />
                                                Clear Form
                                            </Button>
                                        </div>

                                        <button
                                            onClick={sharePurchaseOnWhatsApp}
                                            className="w-full py-3 bg-[#25D366] text-white rounded-full font-bold hover:bg-[#20ba56] transition-all duration-300 flex items-center justify-center gap-2 shadow-sm"
                                        >
                                            <MessageCircle className="h-5 w-5" />
                                            Share on WhatsApp
                                        </button>
                                    </div>
                                </Card>
                            </div>

                            {/* Purchase Invoice History Section */}
                            <Card className="lg:col-span-3 mt-4 liquid-panel overflow-hidden rounded-[36px] border-white/55 p-8 shadow-sm">
                                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                                    <div>
                                        <h3 className="text-2xl font-semibold tracking-tight text-slate-950 flex items-center gap-3">
                                            <FileText className="h-6 w-6 text-slate-900" />
                                            Purchase Invoice History
                                        </h3>
                                        <p className="text-slate-500 text-sm mt-1">
                                            {purchaseInvoices.length} purchase bill{purchaseInvoices.length !== 1 ? 's' : ''} recorded
                                        </p>
                                    </div>
                                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
                                        <div className="relative w-full md:w-72">
                                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                                            <Input
                                                type="text"
                                                placeholder="Search by Bill No, Supplier..."
                                                value={purchaseSearchTerm}
                                                onChange={(e) => setPurchaseSearchTerm(e.target.value)}
                                                className="pl-11 h-11 rounded-[14px] border-slate-200 bg-white/80 text-slate-900 placeholder:text-slate-400"
                                            />
                                        </div>
                                        <Button
                                            onClick={exportPurchaseHistoryToCSV}
                                            className="h-11 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-semibold flex items-center gap-2 shadow-sm transition-all"
                                        >
                                            <Download className="h-4 w-4" />
                                            Export CSV
                                        </Button>
                                    </div>
                                </div>

                                {/* Summary Stats */}
                                {purchaseInvoices.length > 0 && (
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                                        <div className="bg-slate-50 border border-slate-200 rounded-[20px] p-4">
                                            <p className="text-xs text-slate-500 uppercase font-semibold">Total Bills</p>
                                            <p className="text-2xl font-bold text-slate-950 mt-1">{purchaseInvoices.length}</p>
                                        </div>
                                        <div className="bg-slate-50 border border-slate-200 rounded-[20px] p-4">
                                            <p className="text-xs text-slate-500 uppercase font-semibold">Total Purchased Value</p>
                                            <p className="text-2xl font-bold text-indigo-600 mt-1">
                                                ₹{purchaseInvoices.reduce((sum, inv) => sum + (inv.total || 0), 0).toFixed(2)}
                                            </p>
                                        </div>
                                        <div className="bg-slate-50 border border-slate-200 rounded-[20px] p-4">
                                            <p className="text-xs text-slate-500 uppercase font-semibold">Total Balance Due</p>
                                            <p className="text-2xl font-bold text-rose-600 mt-1">
                                                ₹{purchaseInvoices.reduce((sum, inv) => sum + getPurchaseInvoiceBalance(inv), 0).toFixed(2)}
                                            </p>
                                        </div>
                                    </div>
                                )}

                                {/* History List */}
                                {(() => {
                                    const query = purchaseSearchTerm.toLowerCase().trim();
                                    const filtered = purchaseInvoices.filter(inv => {
                                        if (!query) return true;
                                        return [
                                            inv.billNo,
                                            inv.supplierName,
                                            inv.phone,
                                            inv.gstin,
                                            inv.customerName,
                                            inv.stateOfSupply,
                                            inv.billDate
                                        ].some(v => String(v || '').toLowerCase().includes(query));
                                    });

                                    if (filtered.length === 0) {
                                        return (
                                            <div className="text-center py-12 text-slate-500 bg-slate-50 rounded-[24px] border border-slate-200">
                                                <FileText className="h-12 w-12 text-slate-400 mx-auto mb-3" />
                                                <p className="text-base font-semibold text-slate-800">No purchase invoices found</p>
                                                <p className="text-xs mt-1">Create your first purchase bill above to see history</p>
                                            </div>
                                        );
                                    }

                                    return (
                                        <div className="space-y-4 max-h-[600px] overflow-y-auto pr-1">
                                            {filtered.map((inv) => {
                                                const isPaid = (inv.balance || 0) <= 0;
                                                const isPartial = (inv.paid || 0) > 0 && (inv.balance || 0) > 0;
                                                return (
                                                    <div
                                                        key={inv._id}
                                                        className="bg-white/80 border border-slate-200 rounded-[24px] p-5 hover:bg-white hover:border-slate-300 transition-all shadow-sm"
                                                    >
                                                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                                            <div className="space-y-1">
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <span className="font-bold text-lg text-slate-950">{inv.billNo}</span>
                                                                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                                                                        PURCHASE BILL
                                                                    </span>
                                                                    {isPaid ? (
                                                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                            Paid
                                                                        </span>
                                                                    ) : isPartial ? (
                                                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                                                            Partial
                                                                        </span>
                                                                    ) : String(inv.paymentMethod || '').toLowerCase() === 'credit' ? (
                                                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                                                            Credit
                                                                        </span>
                                                                    ) : (
                                                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                                                                            Unpaid
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                <p className="text-sm font-medium text-slate-900">
                                                                    Supplier: <span className="text-slate-700 font-semibold">{inv.supplierName}</span>
                                                                    {inv.phone ? ` (${inv.phone})` : ''}
                                                                </p>
                                                                <p className="text-xs text-slate-500">
                                                                    Date: {inv.billDate} | State: {inv.stateOfSupply} | Payment: {String(inv.paymentMethod || 'Cash').replace(/_/g, ' ')}
                                                                    {inv.customerName ? ` | Customer: ${inv.customerName}` : ''}
                                                                </p>
                                                                <p className="text-xs text-slate-500 mt-1">
                                                                    {inv.items?.length || 0} {inv.items?.length === 1 ? 'item' : 'items'} included{Array.isArray(inv.items) && inv.items.length > 0 ? `: ${inv.items.map((it: any) => it.itemName).filter(Boolean).join(', ')}` : ''}
                                                                </p>
                                                            </div>

                                                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between lg:justify-end gap-4 border-t lg:border-t-0 border-slate-200 pt-3 lg:pt-0">
                                                                <div className="text-left sm:text-right">
                                                                    <p className="text-xl font-bold text-slate-950">₹{(inv.total || 0).toFixed(2)}</p>
                                                                    {getPurchaseInvoiceBalance(inv) > 0 ? (
                                                                        <p className="text-xs text-rose-600 font-semibold">Due: ₹{getPurchaseInvoiceBalance(inv).toFixed(2)}</p>
                                                                    ) : (
                                                                        <p className="text-xs text-emerald-600 font-medium">Fully Paid</p>
                                                                    )}
                                                                </div>

                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    {inv.status === 'draft' ? (
                                                                        <Button
                                                                            size="sm"
                                                                            variant="outline"
                                                                            onClick={() => continuePurchaseDraft(inv)}
                                                                            className="bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100 text-xs rounded-xl flex items-center px-3 py-1.5 font-medium transition-colors"
                                                                        >
                                                                            <Edit3 className="h-3.5 w-3.5 mr-1.5" />
                                                                            Continue Draft
                                                                        </Button>
                                                                    ) : (
                                                                        getPurchaseInvoiceBalance(inv) > 0 && (
                                                                            <Button
                                                                                size="sm"
                                                                                variant="outline"
                                                                                onClick={() => {
                                                                                    setSelectedPaymentInvoiceId(inv._id);
                                                                                    setPaymentForm(prev => ({
                                                                                        ...prev,
                                                                                        amount: getPurchaseInvoiceBalance(inv),
                                                                                        paymentMethod: (inv.paymentMethod && String(inv.paymentMethod).toLowerCase() !== 'credit'
                                                                                            ? String(inv.paymentMethod).toLowerCase()
                                                                                            : 'cash')
                                                                                    }));
                                                                                    setIsRecordPaymentOpen(true);
                                                                                }}
                                                                                className="bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100 text-xs rounded-xl flex items-center px-3 py-1.5 font-medium transition-colors"
                                                                            >
                                                                                <CreditCard className="h-3.5 w-3.5 mr-1.5" />
                                                                                Pay
                                                                            </Button>
                                                                        )
                                                                    )}

                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline"
                                                                        onClick={() => window.open(`/purchase-invoice/view/${inv._id}`, '_blank')}
                                                                        className="bg-white border-slate-200 text-slate-800 hover:bg-slate-50 text-xs rounded-xl flex items-center px-3 py-1.5 font-medium transition-colors"
                                                                    >
                                                                        <Printer className="h-3.5 w-3.5 mr-1.5 text-indigo-600" />
                                                                        View / Print
                                                                    </Button>

                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline"
                                                                        onClick={() => downloadPurchaseInvoicePDF(inv)}
                                                                        className="bg-white border-slate-200 text-slate-800 hover:bg-slate-50 text-xs rounded-xl flex items-center px-3 py-1.5 font-medium transition-colors"
                                                                    >
                                                                        <Download className="h-3.5 w-3.5 mr-1.5 text-slate-700" />
                                                                        Download PDF
                                                                    </Button>

                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline"
                                                                        onClick={() => shareHistoryPurchaseOnWhatsApp(inv)}
                                                                        className="bg-[#25D366]/10 border-[#25D366]/30 text-[#128C7E] hover:bg-[#25D366]/20 text-xs rounded-xl flex items-center px-3 py-1.5 font-medium transition-colors"
                                                                    >
                                                                        <Share2 className="h-3.5 w-3.5 mr-1.5" />
                                                                        Share
                                                                    </Button>

                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline"
                                                                        onClick={() => deletePurchaseInvoice(inv._id || inv.billNo)}
                                                                        className="bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100 text-xs rounded-xl flex items-center px-3 py-1.5 font-medium transition-colors"
                                                                    >
                                                                        <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                                                                        Delete
                                                                    </Button>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    );
                                })()}
                            </Card>
                        </div>
                    </TabsContent>

                    <TabsContent value="voice">
                        <Card className="liquid-panel overflow-hidden rounded-[36px] border-white/55 p-8 shadow-sm">
                            <h2 className="text-2xl font-semibold tracking-tight text-slate-950 mb-4 flex items-center gap-3">
                                <Mic className="h-6 w-6 text-slate-900" />
                                Voice Inventory Sales
                            </h2>
                            <p className="text-slate-600 mb-8">
                                Dictate sales to process them automatically (e.g., "Sell 5 units of [Item Name]")
                            </p>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                <div className="space-y-6">
                                    <div className="border border-slate-200 rounded-[24px] p-12 text-center bg-slate-50">
                                        <div className="flex flex-col items-center gap-6">
                                            <VoiceButton
                                                onTranscript={(text) => setTranscript(prev => prev + " " + text)}
                                                onClear={() => setTranscript("")}
                                                size="lg"
                                                className="scale-150 mb-4"
                                            />
                                            <div>
                                                <p className="text-xl font-bold text-slate-900 mb-2">Hold the mic to speak</p>
                                                <p className="text-sm text-slate-500">
                                                    Try: "Sell 2 MacBook Pro" or "Sell 10 units of Office Chairs"
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex gap-3">
                                        <button
                                            type="button"
                                            onClick={handleVoiceApply}
                                            disabled={isProcessingVoice || !transcript.trim()}
                                            className={`flex-1 h-14 rounded-full font-bold flex items-center justify-center gap-3 transition-all duration-300 ${
                                                isProcessingVoice || !transcript.trim()
                                                    ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                                                    : "bg-slate-950 text-white hover:bg-slate-800"
                                            }`}
                                        >
                                            {isProcessingVoice ? (
                                                <>
                                                    <Loader2 className="h-5 w-5 animate-spin" />
                                                    Processing Sales...
                                                </>
                                            ) : (
                                                <>
                                                    <Save className="h-5 w-5" />
                                                    Apply Voice Sales
                                                </>
                                            )}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setTranscript("")}
                                            className="px-6 py-4 bg-white border border-slate-200 text-slate-800 rounded-[24px] font-medium hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition-colors"
                                        >
                                            Clear
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <label className="block text-sm font-semibold text-slate-800">Live Transcript Preview</label>
                                    <div className="border border-slate-200 rounded-[24px] p-6 bg-slate-50 min-h-[300px]">
                                        <textarea
                                            value={transcript}
                                            onChange={(e) => setTranscript(e.target.value)}
                                            placeholder="Speak now or type commands here... e.g. 'Sell 2 MacBook Pro'"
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
                                <ul className="text-xs text-slate-700 space-y-1 ml-5 list-disc">
                                    <li>"Sell 10 units of Office Chairs"</li>
                                    <li>"Sale 5 MacBook Pro"</li>
                                    <li>"Sell 2 quantities of SKU-101"</li>
                                    <li>You can chain multiple commands by saying "and" or using dots.</li>
                                </ul>
                            </div>
                        </Card>
                    </TabsContent>
                </Tabs>
                <AlertDialog open={isItemDeleteDialogOpen} onOpenChange={setIsItemDeleteDialogOpen}>
                    <AlertDialogContent className="bg-white border border-slate-200 text-slate-950 max-w-md rounded-[28px] shadow-2xl">
                        <AlertDialogHeader>
                            <AlertDialogTitle className="text-2xl font-bold flex items-center gap-2 text-slate-950">
                                <Trash2 className="h-6 w-6 text-rose-600" />
                                Delete Item?
                            </AlertDialogTitle>
                            <AlertDialogDescription className="text-slate-600 text-base">
                                This action cannot be undone. This will permanently delete the item from your inventory.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter className="gap-3 mt-6">
                            <AlertDialogCancel className="bg-white border border-slate-200 text-slate-800 hover:bg-slate-100 rounded-full h-11 px-6">
                                Cancel
                            </AlertDialogCancel>
                            <AlertDialogAction
                                onClick={confirmDeleteItem}
                                className="bg-rose-600 hover:bg-rose-700 text-white border-0 rounded-full h-11 px-6 font-bold shadow-sm"
                            >
                                Delete Permanently
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>

                <AlertDialog open={isCategoryDeleteDialogOpen} onOpenChange={setIsCategoryDeleteDialogOpen}>
                    <AlertDialogContent className="bg-white border border-slate-200 text-slate-950 max-w-md rounded-[28px] shadow-2xl">
                        <AlertDialogHeader>
                            <AlertDialogTitle className="text-2xl font-bold flex items-center gap-2 text-slate-950">
                                <Trash2 className="h-6 w-6 text-rose-600" />
                                Delete Category?
                            </AlertDialogTitle>
                            <AlertDialogDescription className="text-slate-600 text-base">
                                Are you sure you want to delete this category? This action cannot be undone.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter className="gap-3 mt-6">
                            <AlertDialogCancel className="bg-white border border-slate-200 text-slate-800 hover:bg-slate-100 rounded-full h-11 px-6">
                                Cancel
                            </AlertDialogCancel>
                            <AlertDialogAction
                                onClick={confirmDeleteCategory}
                                className="bg-rose-600 hover:bg-rose-700 text-white border-0 rounded-full h-11 px-6 font-bold shadow-sm"
                            >
                                Delete Category
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>

                {/* Purchase Invoice Template Manager Studio Modal */}
                <Dialog open={isPurchaseTemplateModalOpen} onOpenChange={setIsPurchaseTemplateModalOpen}>
                    <DialogContent className="bg-slate-900/95 backdrop-blur-2xl border-amber-500/30 text-white w-[96vw] max-w-[1400px] h-[92vh] max-h-[92vh] rounded-3xl p-0 overflow-hidden z-50 flex flex-col">
                        
                        {/* Editor Header Toolbar when editing */}
                        {isEditingPurchaseTemplate ? (
                            <div className="bg-slate-950 border-b border-slate-800 h-16 px-6 flex items-center justify-between shrink-0">
                                <div className="flex items-center gap-4">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setIsEditingPurchaseTemplate(false)}
                                        className="rounded-xl h-9 border-slate-700 bg-white/5 text-slate-200 hover:bg-white/10"
                                    >
                                        <ArrowLeft className="h-4 w-4 mr-1" />
                                        Back to Templates
                                    </Button>
                                    <div>
                                        <h2 className="font-bold text-white text-base flex items-center gap-2">
                                            <Layout className="h-5 w-5 text-amber-400" />
                                            {editingTemplateId ? "Edit Purchase Invoice Design" : "Create Purchase Invoice Design"}
                                        </h2>
                                        <p className="text-xs text-slate-400 font-medium">Real-time A4 Studio Preview & Customization</p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-3">
                                    <Input
                                        value={purchaseTemplateName}
                                        onChange={(e) => setPurchaseTemplateName(e.target.value)}
                                        placeholder="Template Name..."
                                        className="h-9 w-52 rounded-xl border-slate-700 bg-white/5 text-white"
                                    />
                                    <Button
                                        onClick={handleSavePurchaseTemplate}
                                        disabled={isSavingPurchaseTemplate}
                                        className="h-9 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-bold rounded-xl px-4 flex items-center gap-1.5"
                                    >
                                        {isSavingPurchaseTemplate ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                        Save Design
                                    </Button>
                                </div>
                            </div>
                        ) : (
                            <div className="bg-slate-950 border-b border-slate-800 p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shrink-0">
                                <div className="flex items-center gap-3">
                                    <div className="p-2.5 bg-amber-500/20 rounded-2xl border border-amber-500/30">
                                        <Layout className="h-6 w-6 text-amber-400" />
                                    </div>
                                    <div>
                                        <h2 className="text-2xl font-bold text-white">Purchase Invoice Templates Studio</h2>
                                        <p className="text-xs text-slate-400">Design, customize, and set default bill layouts for inventory supplier receipts.</p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-3 w-full md:w-auto">
                                    <div className="relative flex-1 md:w-64">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                                        <Input
                                            value={templateSearchTerm}
                                            onChange={(e) => setTemplateSearchTerm(e.target.value)}
                                            placeholder="Search templates..."
                                            className="pl-9 h-9 text-xs rounded-xl border-slate-800 bg-white/5 text-white"
                                        />
                                    </div>
                                    <Button
                                        onClick={handleOpenNewPurchaseTemplate}
                                        className="h-9 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl px-4 flex items-center gap-1.5 shrink-0"
                                    >
                                        <Plus className="h-4 w-4" />
                                        Create Template
                                    </Button>
                                </div>
                            </div>
                        )}

                        {/* Main Modal Body */}
                        {isEditingPurchaseTemplate ? (
                            <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
                                
                                {/* Left Column: 3 Configuration Tabs */}
                                <div className="lg:col-span-4 bg-white text-slate-900 border-r border-slate-200 flex flex-col overflow-hidden h-full">
                                    {/* Tabs Navigation */}
                                    <div className="grid grid-cols-3 border-b border-slate-200 text-center font-bold text-xs bg-slate-50 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => setEditorTab("sections")}
                                            className={`py-3 flex flex-col items-center gap-1 transition-all ${
                                                editorTab === "sections" ? "border-b-2 border-amber-600 text-amber-700 bg-white" : "text-slate-600 hover:bg-slate-100"
                                            }`}
                                        >
                                            <FolderOpen className="h-4 w-4" />
                                            <span>Sections</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setEditorTab("ordering")}
                                            className={`py-3 flex flex-col items-center gap-1 transition-all ${
                                                editorTab === "ordering" ? "border-b-2 border-amber-600 text-amber-700 bg-white" : "text-slate-600 hover:bg-slate-100"
                                            }`}
                                        >
                                            <Sliders className="h-4 w-4" />
                                            <span>Layout</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setEditorTab("styles")}
                                            className={`py-3 flex flex-col items-center gap-1 transition-all ${
                                                editorTab === "styles" ? "border-b-2 border-amber-600 text-amber-700 bg-white" : "text-slate-600 hover:bg-slate-100"
                                            }`}
                                        >
                                            <Paintbrush className="h-4 w-4" />
                                            <span>Styles</span>
                                        </button>
                                    </div>

                                    {/* Config Content Panel */}
                                    <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs text-slate-800">
                                        {editorTab === "sections" && (
                                            <div className="space-y-4">
                                                {/* Header Details Card */}
                                                <Card className="p-3.5 border-slate-200 shadow-none">
                                                    <h3 className="font-bold text-xs text-slate-900 border-b border-slate-100 pb-2 mb-3 flex items-center gap-2">
                                                        <ImageIcon className="h-4 w-4 text-amber-600" />
                                                        Header & Logo Details
                                                    </h3>
                                                    <div className="space-y-2.5">
                                                        <div className="space-y-1">
                                                            <Label className="text-[10px] font-bold text-slate-500 uppercase">HEADER TITLE</Label>
                                                            <Input
                                                                value={purchaseConfig.header.headerTitle}
                                                                onChange={(e) => updatePurchaseSubConfig("header", "headerTitle", e.target.value)}
                                                                placeholder="TAX INVOICE / PURCHASE BILL"
                                                                className="h-8 text-xs bg-slate-50 border-slate-200"
                                                            />
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <Label className="font-semibold text-slate-700">Show Logo</Label>
                                                            <input
                                                                type="checkbox"
                                                                checked={purchaseConfig.header.showLogo}
                                                                onChange={(e) => updatePurchaseSubConfig("header", "showLogo", e.target.checked)}
                                                                className="h-4 w-4 accent-amber-600"
                                                            />
                                                        </div>
                                                        {purchaseConfig.header.showLogo && (
                                                            <>
                                                                <div className="space-y-1">
                                                                    <Label className="text-[10px] font-bold text-slate-500 uppercase">Logo URL</Label>
                                                                    <Input
                                                                        value={purchaseConfig.header.logoUrl}
                                                                        onChange={(e) => updatePurchaseSubConfig("header", "logoUrl", e.target.value)}
                                                                        placeholder="Paste logo image url"
                                                                        className="h-8 text-xs"
                                                                    />
                                                                </div>
                                                                <div className="space-y-1">
                                                                    <Label className="text-[10px] font-bold text-slate-500 uppercase">Logo Position</Label>
                                                                    <Select value={purchaseConfig.header.logoPosition} onValueChange={(val) => updatePurchaseSubConfig("header", "logoPosition", val)}>
                                                                        <SelectTrigger className="h-8 text-xs">
                                                                            <SelectValue />
                                                                        </SelectTrigger>
                                                                        <SelectContent className="bg-white border-slate-200 text-slate-900">
                                                                            <SelectItem value="left">Left</SelectItem>
                                                                            <SelectItem value="center">Center</SelectItem>
                                                                            <SelectItem value="right">Right</SelectItem>
                                                                        </SelectContent>
                                                                    </Select>
                                                                </div>
                                                                <div className="space-y-1">
                                                                    <Label className="text-[10px] font-bold text-slate-500 uppercase">Logo Size</Label>
                                                                    <Select value={purchaseConfig.header.logoSize} onValueChange={(val) => updatePurchaseSubConfig("header", "logoSize", val)}>
                                                                        <SelectTrigger className="h-8 text-xs">
                                                                            <SelectValue />
                                                                        </SelectTrigger>
                                                                        <SelectContent className="bg-white border-slate-200 text-slate-900">
                                                                            <SelectItem value="small">Small</SelectItem>
                                                                            <SelectItem value="medium">Medium</SelectItem>
                                                                            <SelectItem value="large">Large</SelectItem>
                                                                        </SelectContent>
                                                                    </Select>
                                                                </div>
                                                            </>
                                                        )}
                                                        <div className="flex items-center justify-between">
                                                            <Label className="font-semibold text-slate-700">Show Company Name</Label>
                                                            <input
                                                                type="checkbox"
                                                                checked={purchaseConfig.header.showCompanyName}
                                                                onChange={(e) => updatePurchaseSubConfig("header", "showCompanyName", e.target.checked)}
                                                                className="h-4 w-4 accent-amber-600"
                                                            />
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <Label className="font-semibold text-slate-700">Show Company Address</Label>
                                                            <input
                                                                type="checkbox"
                                                                checked={purchaseConfig.header.showAddress}
                                                                onChange={(e) => updatePurchaseSubConfig("header", "showAddress", e.target.checked)}
                                                                className="h-4 w-4 accent-amber-600"
                                                            />
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <Label className="font-semibold text-slate-700">Show Company Phone</Label>
                                                            <input
                                                                type="checkbox"
                                                                checked={purchaseConfig.header.showPhone}
                                                                onChange={(e) => updatePurchaseSubConfig("header", "showPhone", e.target.checked)}
                                                                className="h-4 w-4 accent-amber-600"
                                                            />
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <Label className="font-semibold text-slate-700">Show Company Email</Label>
                                                            <input
                                                                type="checkbox"
                                                                checked={purchaseConfig.header.showEmail}
                                                                onChange={(e) => updatePurchaseSubConfig("header", "showEmail", e.target.checked)}
                                                                className="h-4 w-4 accent-amber-600"
                                                            />
                                                        </div>
                                                    </div>
                                                </Card>

                                                {/* Supplier (Vendor) Details */}
                                                <Card className="p-3.5 border-slate-200 shadow-none">
                                                    <h3 className="font-bold text-xs text-slate-900 border-b border-slate-100 pb-2 mb-3 flex items-center gap-2">
                                                        <Building2 className="h-4 w-4 text-amber-600" />
                                                        Supplier (Vendor) Information
                                                    </h3>
                                                    <div className="space-y-2">
                                                        {Object.keys(purchaseConfig.supplier).map((field) => (
                                                            <div key={field} className="flex items-center justify-between text-xs">
                                                                <Label className="font-semibold text-slate-700 capitalize">{field.replace("show", "Show ")}</Label>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={(purchaseConfig.supplier as any)[field]}
                                                                    onChange={(e) => updatePurchaseSubConfig("supplier", field, e.target.checked)}
                                                                    className="h-4 w-4 accent-amber-600"
                                                                />
                                                            </div>
                                                        ))}
                                                    </div>
                                                </Card>

                                                {/* Customer (Bill To) Details */}
                                                <Card className="p-3.5 border-slate-200 shadow-none">
                                                    <h3 className="font-bold text-xs text-slate-900 border-b border-slate-100 pb-2 mb-3 flex items-center gap-2">
                                                        <User className="h-4 w-4 text-amber-600" />
                                                        Bill To (Customer) Details
                                                    </h3>
                                                    <div className="space-y-2">
                                                        {Object.keys(purchaseConfig.customer).map((field) => (
                                                            <div key={field} className="flex items-center justify-between text-xs">
                                                                <Label className="font-semibold text-slate-700 capitalize">{field.replace("show", "Show ")}</Label>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={(purchaseConfig.customer as any)[field]}
                                                                    onChange={(e) => updatePurchaseSubConfig("customer", field, e.target.checked)}
                                                                    className="h-4 w-4 accent-amber-600"
                                                                />
                                                            </div>
                                                        ))}
                                                    </div>
                                                </Card>

                                                {/* Purchase Bill Meta Info & Custom Labels */}
                                                <Card className="p-3.5 border-slate-200 shadow-none">
                                                    <h3 className="font-bold text-xs text-slate-900 border-b border-slate-100 pb-2 mb-3 flex items-center gap-2">
                                                        <FileText className="h-4 w-4 text-amber-600" />
                                                        Bill Info & Custom Labels
                                                    </h3>
                                                    <div className="space-y-3">
                                                        {[
                                                            { show: "showInvoiceNumber", label: "invoiceNumber", defaultLabel: "Bill Number" },
                                                            { show: "showInvoiceDate", label: "invoiceDate", defaultLabel: "Bill Date" },
                                                            { show: "showDueDate", label: "dueDate", defaultLabel: "Due Date" },
                                                            { show: "showPaymentTerms", label: "paymentTerms", defaultLabel: "Payment Terms" },
                                                            { show: "showOrderNumber", label: "orderNumber", defaultLabel: "PO / Ref No." },
                                                            { show: "showSalesperson", label: "salespersonName", defaultLabel: "Received By" }
                                                        ].map((item) => (
                                                            <div key={item.show} className="space-y-1 border-b border-slate-100 pb-2">
                                                                <div className="flex items-center justify-between">
                                                                    <Label className="font-semibold text-slate-700">{item.defaultLabel}</Label>
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={(purchaseConfig.invoiceInfo as any)[item.show]}
                                                                        onChange={(e) => updatePurchaseSubConfig("invoiceInfo", item.show, e.target.checked)}
                                                                        className="h-4 w-4 accent-amber-600"
                                                                    />
                                                                </div>
                                                                {(purchaseConfig.invoiceInfo as any)[item.show] && (
                                                                    <Input
                                                                        value={(purchaseConfig.invoiceInfo.labels as any)[item.label]}
                                                                        onChange={(e) => updatePurchaseLabel("invoiceInfo", item.label, e.target.value)}
                                                                        className="h-7 text-xs bg-slate-50"
                                                                        placeholder="Display Label"
                                                                    />
                                                                )}
                                                            </div>
                                                        ))}
                                                    </div>
                                                </Card>

                                                {/* Items Table Columns */}
                                                <Card className="p-3.5 border-slate-200 shadow-none">
                                                    <h3 className="font-bold text-xs text-slate-900 border-b border-slate-100 pb-2 mb-3 flex items-center gap-2">
                                                        <Package className="h-4 w-4 text-amber-600" />
                                                        Items Table Columns & Labels
                                                    </h3>
                                                    <div className="space-y-2.5">
                                                        {Object.keys(purchaseConfig.items.labels).map((col) => {
                                                            const isEnabled = purchaseConfig.items.columns.includes(col);
                                                            return (
                                                                <div key={col} className="space-y-1 border-b border-slate-100 pb-1.5">
                                                                    <div className="flex items-center justify-between">
                                                                        <Label className="font-semibold text-slate-700 capitalize">{col}</Label>
                                                                        <input
                                                                            type="checkbox"
                                                                            checked={isEnabled}
                                                                            onChange={(e) => {
                                                                                let cols = [...purchaseConfig.items.columns];
                                                                                if (e.target.checked) {
                                                                                    if (!cols.includes(col)) cols.push(col);
                                                                                } else {
                                                                                    cols = cols.filter(c => c !== col);
                                                                                }
                                                                                updatePurchaseSubConfig("items", "columns", cols);
                                                                            }}
                                                                            className="h-4 w-4 accent-amber-600"
                                                                        />
                                                                    </div>
                                                                    {isEnabled && (
                                                                        <Input
                                                                            value={(purchaseConfig.items.labels as any)[col]}
                                                                            onChange={(e) => updatePurchaseLabel("items", col, e.target.value)}
                                                                            className="h-7 text-xs bg-slate-50"
                                                                        />
                                                                    )}
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </Card>

                                                {/* Tax Breakdown Summary */}
                                                <Card className="p-3.5 border-slate-200 shadow-none">
                                                    <h3 className="font-bold text-xs text-slate-900 border-b border-slate-100 pb-2 mb-3 flex items-center gap-2">
                                                        <Calculator className="h-4 w-4 text-amber-600" />
                                                        Tax Summary Toggles
                                                    </h3>
                                                    <div className="space-y-2">
                                                        {Object.keys(purchaseConfig.tax).map((tField) => (
                                                            <div key={tField} className="flex items-center justify-between text-xs">
                                                                <Label className="font-semibold text-slate-700 capitalize">{tField.replace("show", "Show ")}</Label>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={(purchaseConfig.tax as any)[tField]}
                                                                    onChange={(e) => updatePurchaseSubConfig("tax", tField, e.target.checked)}
                                                                    className="h-4 w-4 accent-amber-600"
                                                                />
                                                            </div>
                                                        ))}
                                                    </div>
                                                </Card>

                                                {/* Payment Summary */}
                                                <Card className="p-3.5 border-slate-200 shadow-none">
                                                    <h3 className="font-bold text-xs text-slate-900 border-b border-slate-100 pb-2 mb-3 flex items-center gap-2">
                                                        <CheckCircle className="h-4 w-4 text-amber-600" />
                                                        Payment Status Toggles
                                                    </h3>
                                                    <div className="space-y-2">
                                                        {Object.keys(purchaseConfig.payment).map((pField) => (
                                                            <div key={pField} className="flex items-center justify-between text-xs">
                                                                <Label className="font-semibold text-slate-700 capitalize">{pField.replace("show", "Show ")}</Label>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={(purchaseConfig.payment as any)[pField]}
                                                                    onChange={(e) => updatePurchaseSubConfig("payment", pField, e.target.checked)}
                                                                    className="h-4 w-4 accent-amber-600"
                                                                />
                                                            </div>
                                                        ))}
                                                    </div>
                                                </Card>

                                                
                                                {/* Banking Details */}
                                                <Card className="p-3.5 border-slate-200 shadow-none">
                                                    <h3 className="font-bold text-xs text-slate-900 border-b border-slate-100 pb-2 mb-3 flex items-center gap-2">
                                                        <Building2 className="h-4 w-4 text-amber-600" />
                                                        Banking Details Toggles
                                                    </h3>
                                                    <div className="space-y-3">
                                                        <div className="flex items-center justify-between text-xs">
                                                            <Label className="font-semibold text-slate-700">Show Banking Section</Label>
                                                            <input
                                                                type="checkbox"
                                                                checked={purchaseConfig.banking.show}
                                                                onChange={(e) => updatePurchaseSubConfig("banking", "show", e.target.checked)}
                                                                className="h-4 w-4 accent-amber-600"
                                                            />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label className="text-xs font-semibold text-slate-700">Section Label</Label>
                                                            <Input 
                                                                value={purchaseConfig.banking.label}
                                                                onChange={(e) => updatePurchaseSubConfig("banking", "label", e.target.value)}
                                                                className="h-8 text-xs bg-white"
                                                            />
                                                        </div>
                                                    </div>
                                                </Card>

                                                {/* Notes & Terms */}
                                                <Card className="p-3.5 border-slate-200 shadow-none">
                                                    <h3 className="font-bold text-xs text-slate-900 border-b border-slate-100 pb-2 mb-3">
                                                        Notes & Terms Config
                                                    </h3>
                                                    <div className="space-y-3">
                                                        <div className="space-y-1.5 border-b border-slate-100 pb-2">
                                                            <div className="flex items-center justify-between">
                                                                <Label className="font-semibold text-slate-700">Show Notes</Label>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={purchaseConfig.notes.show}
                                                                    onChange={(e) => updatePurchaseSubConfig("notes", "show", e.target.checked)}
                                                                    className="h-4 w-4 accent-amber-600"
                                                                />
                                                            </div>
                                                            {purchaseConfig.notes.show && (
                                                                <>
                                                                    <Input
                                                                        value={purchaseConfig.notes.label}
                                                                        onChange={(e) => updatePurchaseSubConfig("notes", "label", e.target.value)}
                                                                        placeholder="Notes Title Label"
                                                                        className="h-7 text-xs bg-slate-50"
                                                                    />
                                                                    <Input
                                                                        value={purchaseConfig.notes.defaultText}
                                                                        onChange={(e) => updatePurchaseSubConfig("notes", "defaultText", e.target.value)}
                                                                        placeholder="Default Notes Content"
                                                                        className="h-8 text-xs bg-slate-50"
                                                                    />
                                                                </>
                                                            )}
                                                        </div>

                                                        <div className="space-y-1.5">
                                                            <div className="flex items-center justify-between">
                                                                <Label className="font-semibold text-slate-700">Show Terms & Conditions</Label>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={purchaseConfig.terms.show}
                                                                    onChange={(e) => updatePurchaseSubConfig("terms", "show", e.target.checked)}
                                                                    className="h-4 w-4 accent-amber-600"
                                                                />
                                                            </div>
                                                            {purchaseConfig.terms.show && (
                                                                <>
                                                                    <Input
                                                                        value={purchaseConfig.terms.label}
                                                                        onChange={(e) => updatePurchaseSubConfig("terms", "label", e.target.value)}
                                                                        placeholder="Terms Title Label"
                                                                        className="h-7 text-xs bg-slate-50"
                                                                    />
                                                                    <Input
                                                                        value={purchaseConfig.terms.defaultText}
                                                                        onChange={(e) => updatePurchaseSubConfig("terms", "defaultText", e.target.value)}
                                                                        placeholder="Default Terms Content"
                                                                        className="h-8 text-xs bg-slate-50"
                                                                    />
                                                                </>
                                                            )}
                                                        </div>
                                                    </div>
                                                </Card>

                                                {/* Signature Section */}
                                                <Card className="p-3.5 border-slate-200 shadow-none">
                                                    <h3 className="font-bold text-xs text-slate-900 border-b border-slate-100 pb-2 mb-3 flex items-center gap-2">
                                                        <PenTool className="h-4 w-4 text-amber-600" />
                                                        Authorized Signature & Stamp
                                                    </h3>
                                                    <div className="space-y-2.5">
                                                        <div className="flex items-center justify-between">
                                                            <Label className="font-semibold text-slate-700">Show Signature</Label>
                                                            <input
                                                                type="checkbox"
                                                                checked={purchaseConfig.signature.show}
                                                                onChange={(e) => updatePurchaseSubConfig("signature", "show", e.target.checked)}
                                                                className="h-4 w-4 accent-amber-600"
                                                            />
                                                        </div>
                                                        {purchaseConfig.signature.show && (
                                                            <>
                                                                <div className="space-y-1">
                                                                    <Label className="text-[10px] font-bold text-slate-500">SIGNATURE IMAGE URL</Label>
                                                                    <Input
                                                                        value={purchaseConfig.signature.imageUrl}
                                                                        onChange={(e) => updatePurchaseSubConfig("signature", "imageUrl", e.target.value)}
                                                                        placeholder="Paste signature PNG URL"
                                                                        className="h-7 text-xs"
                                                                    />
                                                                </div>
                                                                <div className="space-y-1">
                                                                    <Label className="text-[10px] font-bold text-slate-500">SIGNATORY NAME</Label>
                                                                    <Input
                                                                        value={purchaseConfig.signature.name}
                                                                        onChange={(e) => updatePurchaseSubConfig("signature", "name", e.target.value)}
                                                                        className="h-7 text-xs"
                                                                    />
                                                                </div>
                                                                <div className="space-y-1">
                                                                    <Label className="text-[10px] font-bold text-slate-500">DESIGNATION</Label>
                                                                    <Input
                                                                        value={purchaseConfig.signature.designation}
                                                                        onChange={(e) => updatePurchaseSubConfig("signature", "designation", e.target.value)}
                                                                        className="h-7 text-xs"
                                                                    />
                                                                </div>
                                                            </>
                                                        )}
                                                    </div>
                                                </Card>

                                                {/* Footer Text */}
                                                <Card className="p-3.5 border-slate-200 shadow-none">
                                                    <h3 className="font-bold text-xs text-slate-900 border-b border-slate-100 pb-2 mb-3">
                                                        Footer Section
                                                    </h3>
                                                    <div className="space-y-2.5">
                                                        <div className="flex items-center justify-between">
                                                            <Label className="font-semibold text-slate-700">Show Footer</Label>
                                                            <input
                                                                type="checkbox"
                                                                checked={purchaseConfig.footer.show}
                                                                onChange={(e) => updatePurchaseSubConfig("footer", "show", e.target.checked)}
                                                                className="h-4 w-4 accent-amber-600"
                                                            />
                                                        </div>
                                                        {purchaseConfig.footer.show && (
                                                            <Input
                                                                value={purchaseConfig.footer.text}
                                                                onChange={(e) => updatePurchaseSubConfig("footer", "text", e.target.value)}
                                                                placeholder="Footer copyright/tagline text"
                                                                className="h-8 text-xs bg-slate-50"
                                                            />
                                                        )}
                                                    </div>
                                                </Card>
                                            </div>
                                        )}

                                        {editorTab === "ordering" && (
                                            <div className="space-y-3">
                                                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-800 font-medium">
                                                    Drag and drop sections to change the sequence in which elements appear on the printed A4 purchase invoice.
                                                </div>
                                                <div className="space-y-2">
                                                    {purchaseConfig.sectionsOrder.map((sec, idx) => (
                                                        <div
                                                            key={sec}
                                                            draggable
                                                            onDragStart={() => { purchaseDragItem.current = idx; }}
                                                            onDragEnter={() => { purchaseDragOverItem.current = idx; }}
                                                            onDragEnd={handlePurchaseSort}
                                                            onDragOver={(e) => e.preventDefault()}
                                                            className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between cursor-move shadow-sm hover:border-amber-400 hover:shadow transition-all"
                                                        >
                                                            <span className="font-bold text-slate-800 text-xs capitalize flex items-center gap-2">
                                                                <span className="flex items-center justify-center bg-amber-100 rounded h-5 w-5 text-[10px] text-amber-800 font-extrabold">{idx + 1}</span>
                                                                {sec.replace(/([A-Z])/g, ' $1')}
                                                            </span>
                                                            <div className="space-y-0.5 opacity-60">
                                                                <div className="w-4 h-0.5 bg-slate-600"></div>
                                                                <div className="w-4 h-0.5 bg-slate-600"></div>
                                                                <div className="w-4 h-0.5 bg-slate-600"></div>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {editorTab === "styles" && (
                                            <div className="space-y-4">
                                                <Card className="p-3.5 border-slate-200 shadow-none">
                                                    <h3 className="font-bold text-xs text-slate-900 border-b border-slate-100 pb-2 mb-3 flex items-center gap-2">
                                                        <Palette className="h-4 w-4 text-amber-600" />
                                                        Color Theme Palette
                                                    </h3>
                                                    <div className="space-y-3">
                                                        <div className="space-y-1">
                                                            <Label className="font-semibold text-slate-700">Primary Color</Label>
                                                            <div className="flex gap-2">
                                                                <Input
                                                                    type="color"
                                                                    value={purchaseConfig.design.primaryColor}
                                                                    onChange={(e) => updatePurchaseSubConfig("design", "primaryColor", e.target.value)}
                                                                    className="h-8 w-12 p-0 border-slate-200 rounded cursor-pointer"
                                                                />
                                                                <Input
                                                                    type="text"
                                                                    value={purchaseConfig.design.primaryColor}
                                                                    onChange={(e) => updatePurchaseSubConfig("design", "primaryColor", e.target.value)}
                                                                    className="h-8 flex-1 text-xs"
                                                                />
                                                            </div>
                                                        </div>

                                                        <div className="space-y-1">
                                                            <Label className="font-semibold text-slate-700">Secondary / Row Accent Color</Label>
                                                            <div className="flex gap-2">
                                                                <Input
                                                                    type="color"
                                                                    value={purchaseConfig.design.secondaryColor}
                                                                    onChange={(e) => updatePurchaseSubConfig("design", "secondaryColor", e.target.value)}
                                                                    className="h-8 w-12 p-0 border-slate-200 rounded cursor-pointer"
                                                                />
                                                                <Input
                                                                    type="text"
                                                                    value={purchaseConfig.design.secondaryColor}
                                                                    onChange={(e) => updatePurchaseSubConfig("design", "secondaryColor", e.target.value)}
                                                                    className="h-8 flex-1 text-xs"
                                                                />
                                                            </div>
                                                        </div>

                                                        <div className="space-y-1">
                                                            <Label className="font-semibold text-slate-700">Text Color</Label>
                                                            <div className="flex gap-2">
                                                                <Input
                                                                    type="color"
                                                                    value={purchaseConfig.design.textColor}
                                                                    onChange={(e) => updatePurchaseSubConfig("design", "textColor", e.target.value)}
                                                                    className="h-8 w-12 p-0 border-slate-200 rounded cursor-pointer"
                                                                />
                                                                <Input
                                                                    type="text"
                                                                    value={purchaseConfig.design.textColor}
                                                                    onChange={(e) => updatePurchaseSubConfig("design", "textColor", e.target.value)}
                                                                    className="h-8 flex-1 text-xs"
                                                                />
                                                            </div>
                                                        </div>

                                                        <div className="flex flex-wrap gap-1.5 pt-1">
                                                            {[
                                                                { name: "Amber Gold", hex: "#d97706" },
                                                                { name: "Emerald Green", hex: "#059669" },
                                                                { name: "Slate Gray", hex: "#475569" },
                                                                { name: "Royal Indigo", hex: "#4f46e5" },
                                                                { name: "Crimson Red", hex: "#dc2626" },
                                                                { name: "Purple", hex: "#7c3aed" }
                                                            ].map((c) => (
                                                                <button
                                                                    key={c.hex}
                                                                    type="button"
                                                                    onClick={() => updatePurchaseSubConfig("design", "primaryColor", c.hex)}
                                                                    className="w-6 h-6 rounded-full border border-white shadow-sm transition-transform hover:scale-110"
                                                                    style={{ backgroundColor: c.hex }}
                                                                    title={c.name}
                                                                />
                                                            ))}
                                                        </div>
                                                    </div>
                                                </Card>

                                                <Card className="p-3.5 border-slate-200 shadow-none">
                                                    <h3 className="font-bold text-xs text-slate-900 border-b border-slate-100 pb-2 mb-3">Typography & Base Size</h3>
                                                    <div className="space-y-3">
                                                        <div className="space-y-1">
                                                            <Label className="font-semibold text-slate-700">Font Family</Label>
                                                            <Select value={purchaseConfig.design.fontFamily} onValueChange={(val) => updatePurchaseSubConfig("design", "fontFamily", val)}>
                                                                <SelectTrigger className="h-8 text-xs">
                                                                    <SelectValue />
                                                                </SelectTrigger>
                                                                <SelectContent className="bg-white text-slate-950 border-slate-200">
                                                                    {["Inter", "Roboto", "Poppins", "Open Sans", "Outfit", "Courier New"].map(font => (
                                                                        <SelectItem key={font} value={font}>{font}</SelectItem>
                                                                    ))}
                                                                </SelectContent>
                                                            </Select>
                                                        </div>

                                                        <div className="space-y-1">
                                                            <Label className="font-semibold text-slate-700">Base Font Size (px)</Label>
                                                            <Select value={String(purchaseConfig.design.fontSize)} onValueChange={(val) => updatePurchaseSubConfig("design", "fontSize", Number(val))}>
                                                                <SelectTrigger className="h-8 text-xs">
                                                                    <SelectValue />
                                                                </SelectTrigger>
                                                                <SelectContent className="bg-white text-slate-950 border-slate-200">
                                                                    <SelectItem value="10">10px (Compact)</SelectItem>
                                                                    <SelectItem value="12">12px (Regular)</SelectItem>
                                                                    <SelectItem value="14">14px (Large)</SelectItem>
                                                                </SelectContent>
                                                            </Select>
                                                        </div>
                                                    </div>
                                                </Card>

                                                <Card className="p-3.5 border-slate-200 shadow-none">
                                                    <h3 className="font-bold text-xs text-slate-900 border-b border-slate-100 pb-2 mb-3">Table Borders & Corners</h3>
                                                    <div className="space-y-3">
                                                        <div className="space-y-1">
                                                            <Label className="font-semibold text-slate-700">Border Style</Label>
                                                            <Select value={purchaseConfig.design.borderStyle} onValueChange={(val) => updatePurchaseSubConfig("design", "borderStyle", val)}>
                                                                <SelectTrigger className="h-8 text-xs">
                                                                    <SelectValue />
                                                                </SelectTrigger>
                                                                <SelectContent className="bg-white text-slate-950 border-slate-200">
                                                                    <SelectItem value="none">No Borders</SelectItem>
                                                                    <SelectItem value="light">Light Borders</SelectItem>
                                                                    <SelectItem value="medium">Medium Borders</SelectItem>
                                                                </SelectContent>
                                                            </Select>
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label className="font-semibold text-slate-700">Corner Radius (px)</Label>
                                                            <Select value={String(purchaseConfig.design.cornerRadius)} onValueChange={(val) => updatePurchaseSubConfig("design", "cornerRadius", Number(val))}>
                                                                <SelectTrigger className="h-8 text-xs">
                                                                    <SelectValue />
                                                                </SelectTrigger>
                                                                <SelectContent className="bg-white text-slate-950 border-slate-200">
                                                                    <SelectItem value="0">Square (0px)</SelectItem>
                                                                    <SelectItem value="4">Small (4px)</SelectItem>
                                                                    <SelectItem value="8">Medium (8px)</SelectItem>
                                                                    <SelectItem value="12">Large (12px)</SelectItem>
                                                                    <SelectItem value="16">Rounded (16px)</SelectItem>
                                                                </SelectContent>
                                                            </Select>
                                                        </div>
                                                    </div>
                                                </Card>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Right Column: Real-Time Live A4 Purchase Invoice Sheet Preview */}
                                <div className="lg:col-span-8 bg-slate-100 p-6 overflow-y-auto flex justify-center h-full no-print">
                                    <div
                                        id="purchase-a4-preview"
                                        className="w-[210mm] min-h-[297mm] bg-white p-10 shadow-2xl relative border border-slate-300 rounded-sm text-slate-900"
                                        style={{
                                            fontFamily: purchaseConfig.design.fontFamily,
                                            fontSize: `${purchaseConfig.design.fontSize}px`,
                                            color: purchaseConfig.design.textColor,
                                            lineHeight: "1.5"
                                        }}
                                    >
                                        {/* Dynamic Styled Sections from sectionsOrder */}
                                        {purchaseConfig.sectionsOrder.map((sectionName) => {
                                            if (sectionName === "header") {
                                                const pos = purchaseConfig.header.logoPosition;
                                                const sz = purchaseConfig.header.logoSize;
                                                const logoHeight = sz === 'small' ? 'h-8' : sz === 'large' ? 'h-16' : 'h-11';
                                                
                                                return (
                                                    <div
                                                        key="header"
                                                        className={`p-6 -mx-10 -mt-10 rounded-t-sm mb-6 flex text-white ${
                                                            pos === 'center' ? 'flex-col items-center text-center justify-center' : pos === 'right' ? 'flex-row-reverse justify-between items-start' : 'flex-row justify-between items-start'
                                                        }`}
                                                        style={{ backgroundColor: purchaseConfig.design.primaryColor }}
                                                    >
                                                        <div className={`flex items-center gap-4 ${pos === 'center' ? 'flex-col' : ''}`}>
                                                            {purchaseConfig.header.showLogo && (
                                                                purchaseConfig.header.logoUrl ? (
                                                                    <img src={purchaseConfig.header.logoUrl} alt="Logo" className={`${logoHeight} w-auto object-contain rounded bg-white/10 p-1`} />
                                                                ) : (
                                                                    <div className={`${logoHeight} w-24 bg-white/20 border border-dashed border-white/40 rounded flex items-center justify-center text-[10px] font-bold text-white`}>
                                                                        LOGO
                                                                    </div>
                                                                )
                                                            )}
                                                            <div>
                                                                <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">{purchaseConfig.header.headerTitle || "TAX INVOICE / PURCHASE BILL"}</p>
                                                                {purchaseConfig.header.showCompanyName && <h2 className="text-2xl font-black text-white">SHREE ANDAL TRADERS</h2>}
                                                                {purchaseConfig.header.showAddress && <p className="text-xs opacity-90 mt-0.5">123 Market Road, Wholesale Hub, Chennai, TN 600001</p>}
                                                                <p className="text-xs opacity-90">
                                                                    {purchaseConfig.header.showPhone && "Ph: +91 98765 43210"}
                                                                    {purchaseConfig.header.showPhone && purchaseConfig.header.showEmail && " | "}
                                                                    {purchaseConfig.header.showEmail && "Email: contact@shreeandal.ai"}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <div className={pos === 'center' ? 'mt-3 text-center' : 'text-right'}>
                                                            <p className="text-xs opacity-80 font-medium">
                                                                {purchaseConfig.invoiceInfo.labels?.invoiceNumber || "Bill No."}
                                                            </p>
                                                            <p className="text-xl font-black text-white">#PUR-2026-001</p>
                                                        </div>
                                                    </div>
                                                );
                                            }

                                            if (sectionName === "supplier" && purchaseConfig.supplier.showName) {
                                                return (
                                                    <div 
                                                        key="supplier" 
                                                        className="mb-5 p-4 border"
                                                        style={{ 
                                                            backgroundColor: purchaseConfig.design.secondaryColor || '#fffbeb',
                                                            borderColor: purchaseConfig.design.borderColor || '#cbd5e1',
                                                            borderRadius: `${purchaseConfig.design.cornerRadius}px`
                                                        }}
                                                    >
                                                        <h4 className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: purchaseConfig.design.primaryColor }}>Supplier (Vendor Details)</h4>
                                                        <p className="font-extrabold text-sm text-slate-950">Apex Wholesale Distributors Private Limited</p>
                                                        {purchaseConfig.supplier.showAddress && <p className="text-xs text-slate-600">Plot 45, Industrial Estate, Guindy, Chennai - 600032</p>}
                                                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 mt-1">
                                                            {purchaseConfig.supplier.showPhone && <span>Ph: +91 94433 22110</span>}
                                                            {purchaseConfig.supplier.showEmail && <span>Email: billing@apexwholesale.com</span>}
                                                            {purchaseConfig.supplier.showGSTIN && <span className="font-semibold text-slate-800">GSTIN: 33APEXD9182B1Z4</span>}
                                                        </div>
                                                    </div>
                                                );
                                            }

                                            if (sectionName === "customer" && purchaseConfig.customer.showName) {
                                                return (
                                                    <div key="customer" className="mb-5 p-4 border border-slate-200 rounded-xl bg-slate-50/50">
                                                        <h4 className="text-[10px] font-bold uppercase tracking-wider mb-1 text-slate-500">Bill To (Customer / Receiving Branch)</h4>
                                                        <p className="font-bold text-xs text-slate-900">SHREE ANDAL TRADERS - Central Warehouse</p>
                                                        {purchaseConfig.customer.showBillingAddress && <p className="text-xs text-slate-600">Main Bazaar Road, Madurai, TN 625001</p>}
                                                        <div className="flex flex-wrap gap-x-4 text-xs text-slate-600 mt-1">
                                                            {purchaseConfig.customer.showPhone && <span>Ph: +91 98765 43210</span>}
                                                            {purchaseConfig.customer.showGSTIN && <span className="font-semibold">GSTIN: 33ANDAL8271A1Z5</span>}
                                                        </div>
                                                    </div>
                                                );
                                            }

                                            if (sectionName === "invoiceInfo") {
                                                const info = purchaseConfig.invoiceInfo;
                                                return (
                                                    <div key="invoiceInfo" className="mb-5 grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
                                                        {info.showInvoiceNumber && (
                                                            <div>
                                                                <span className="text-[10px] text-slate-500 font-bold uppercase block">{info.labels?.invoiceNumber || "Bill No."}</span>
                                                                <span className="font-bold text-slate-900">PUR-2026-001</span>
                                                            </div>
                                                        )}
                                                        {info.showInvoiceDate && (
                                                            <div>
                                                                <span className="text-[10px] text-slate-500 font-bold uppercase block">{info.labels?.invoiceDate || "Bill Date"}</span>
                                                                <span className="font-semibold text-slate-800">12 Sep 2026</span>
                                                            </div>
                                                        )}
                                                        {info.showDueDate && (
                                                            <div>
                                                                <span className="text-[10px] text-slate-500 font-bold uppercase block">{info.labels?.dueDate || "Due Date"}</span>
                                                                <span className="font-semibold text-slate-800">27 Sep 2026</span>
                                                            </div>
                                                        )}
                                                        {info.showPaymentTerms && (
                                                            <div>
                                                                <span className="text-[10px] text-slate-500 font-bold uppercase block">{info.labels?.paymentTerms || "Terms"}</span>
                                                                <span className="font-semibold text-slate-800">Net 15 Days</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            }

                                            if (sectionName === "items") {
                                                const borderCls = purchaseConfig.design.borderStyle === "none" ? "border-none" : purchaseConfig.design.borderStyle === "medium" ? "border-2 border-slate-300" : "border border-slate-200";
                                                
                                                return (
                                                    <div key="items" className="mb-6 overflow-hidden" style={{ borderRadius: `${purchaseConfig.design.cornerRadius}px` }}>
                                                        <table className={`w-full text-left border-collapse ${borderCls}`}>
                                                            <thead>
                                                                <tr className="text-white text-xs font-bold" style={{ backgroundColor: purchaseConfig.design.primaryColor }}>
                                                                    <th className="py-2.5 px-3">#</th>
                                                                    {purchaseConfig.items.columns.map((col) => (
                                                                        <th key={col} className="py-2.5 px-3">
                                                                            {(purchaseConfig.items.labels as any)[col] || col}
                                                                        </th>
                                                                    ))}
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-slate-100 text-xs">
                                                                <tr>
                                                                    <td className="py-3 px-3">1</td>
                                                                    {purchaseConfig.items.columns.map((col) => {
                                                                        if (col === "item") return <td key={col} className="py-3 px-3 font-bold text-slate-950">Premium Rice Bag 25kg</td>;
                                                                        if (col === "description") return <td key={col} className="py-3 px-3 text-slate-500">Aromatic Superfine Grade</td>;
                                                                        if (col === "sku") return <td key={col} className="py-3 px-3 text-slate-600 font-mono text-[11px]">RICE-25KG-01</td>;
                                                                        if (col === "hsn") return <td key={col} className="py-3 px-3 text-slate-600">10063010</td>;
                                                                        if (col === "quantity") return <td key={col} className="py-3 px-3">10 Bags</td>;
                                                                        if (col === "rate") return <td key={col} className="py-3 px-3">₹1,400.00</td>;
                                                                        if (col === "tax") return <td key={col} className="py-3 px-3">5% GST</td>;
                                                                        if (col === "amount") return <td key={col} className="py-3 px-3 font-bold text-slate-950">₹14,700.00</td>;
                                                                        return <td key={col}>-</td>;
                                                                    })}
                                                                </tr>
                                                                <tr style={{ backgroundColor: purchaseConfig.design.secondaryColor || '#fffbeb' }}>
                                                                    <td className="py-3 px-3">2</td>
                                                                    {purchaseConfig.items.columns.map((col) => {
                                                                        if (col === "item") return <td key={col} className="py-3 px-3 font-bold text-slate-950">Refined Sunflower Oil 1L</td>;
                                                                        if (col === "description") return <td key={col} className="py-3 px-3 text-slate-500">Fortified Cooking Oil</td>;
                                                                        if (col === "sku") return <td key={col} className="py-3 px-3 text-slate-600 font-mono text-[11px]">OIL-1L-05</td>;
                                                                        if (col === "hsn") return <td key={col} className="py-3 px-3 text-slate-600">15121910</td>;
                                                                        if (col === "quantity") return <td key={col} className="py-3 px-3">24 Cartons</td>;
                                                                        if (col === "rate") return <td key={col} className="py-3 px-3">₹120.00</td>;
                                                                        if (col === "tax") return <td key={col} className="py-3 px-3">5% GST</td>;
                                                                        if (col === "amount") return <td key={col} className="py-3 px-3 font-bold text-slate-950">₹3,024.00</td>;
                                                                        return <td key={col}>-</td>;
                                                                    })}
                                                                </tr>
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                );
                                            }

                                            if (sectionName === "tax") {
                                                const taxCfg = purchaseConfig.tax;
                                                return (
                                                    <div key="tax" className="mb-6 flex justify-end">
                                                        <div className="w-72 space-y-1.5 text-xs">
                                                            {taxCfg.showTaxableAmount && <div className="flex justify-between text-slate-600"><span>Taxable Amount</span><span>₹16,880.00</span></div>}
                                                            {taxCfg.showCGST && <div className="flex justify-between text-slate-500 text-[11px]"><span>CGST (2.5%)</span><span>₹422.00</span></div>}
                                                            {taxCfg.showSGST && <div className="flex justify-between text-slate-500 text-[11px]"><span>SGST (2.5%)</span><span>₹422.00</span></div>}
                                                            {taxCfg.showTotalTax && <div className="flex justify-between text-slate-600 font-medium border-t border-slate-100 pt-1"><span>Total Tax</span><span>₹844.00</span></div>}
                                                            <div 
                                                                className="flex justify-between items-center py-2.5 px-3.5 text-white font-bold rounded-lg mt-2 shadow-sm"
                                                                style={{ 
                                                                    backgroundColor: purchaseConfig.design.primaryColor,
                                                                    borderRadius: `${purchaseConfig.design.cornerRadius}px`
                                                                }}
                                                            >
                                                                <span>Grand Total Amount</span>
                                                                <span className="text-base font-black">₹17,724.00</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            }

                                            if (sectionName === "payment" && (purchaseConfig.payment.showPaidAmount || purchaseConfig.payment.showBalance)) {
                                                return (
                                                    <div key="payment" className="mb-5 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex justify-between items-center text-xs">
                                                        {purchaseConfig.payment.showPaidAmount && <div><span className="text-slate-500 block text-[10px] font-bold uppercase">Amount Paid</span><span className="font-bold text-emerald-800 text-sm">₹10,000.00</span></div>}
                                                        {purchaseConfig.payment.showBalance && <div><span className="text-slate-500 block text-[10px] font-bold uppercase">Balance Due</span><span className="font-bold text-rose-700 text-sm">₹7,724.00</span></div>}
                                                        {purchaseConfig.payment.showPaymentMethod && <div><span className="text-slate-500 block text-[10px] font-bold uppercase">Payment Mode</span><span className="font-semibold text-slate-800">Bank Wire / NEFT</span></div>}
                                                    </div>
                                                );
                                            }

                                            
                                            const hasActiveBankInfo = Boolean(
                                                (purchaseInvoice.bankName && purchaseInvoice.bankName.trim()) ||
                                                (purchaseInvoice.accountNumber && purchaseInvoice.accountNumber.trim()) ||
                                                (purchaseInvoice.ifscCode && purchaseInvoice.ifscCode.trim())
                                            );
                                            if (sectionName === "banking" && purchaseConfig.banking?.show && hasActiveBankInfo) {
                                                return (
                                                    <div key="banking" className="mb-4 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
                                                        <p className="font-bold text-slate-800 uppercase tracking-wider text-[10px] mb-1">{purchaseConfig.banking.label || "Banking Details"}</p>
                                                        <div className="grid grid-cols-2 gap-2 text-slate-600">
                                                            {purchaseInvoice.bankName && <p><span className="font-medium text-slate-500">Bank Name:</span> {purchaseInvoice.bankName}</p>}
                                                            {purchaseInvoice.accountType && <p><span className="font-medium text-slate-500">Account Type:</span> {purchaseInvoice.accountType}</p>}
                                                            {purchaseInvoice.accountNumber && <p><span className="font-medium text-slate-500">Account Number:</span> {purchaseInvoice.accountNumber}</p>}
                                                            {purchaseInvoice.ifscCode && <p><span className="font-medium text-slate-500">IFSC Code:</span> {purchaseInvoice.ifscCode}</p>}
                                                        </div>
                                                    </div>
                                                );
                                            }

                                            if (sectionName === "notes" && purchaseConfig.notes.show) {
                                                return (
                                                    <div key="notes" className="mb-4 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
                                                        <p className="font-bold text-slate-800 uppercase tracking-wider text-[10px] mb-0.5">{purchaseConfig.notes.label || "Purchase Notes"}</p>
                                                        <p className="text-slate-600">{purchaseConfig.notes.defaultText}</p>
                                                    </div>
                                                );
                                            }

                                            if (sectionName === "terms" && purchaseConfig.terms.show) {
                                                return (
                                                    <div key="terms" className="mb-4 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
                                                        <p className="font-bold text-slate-800 uppercase tracking-wider text-[10px] mb-0.5">{purchaseConfig.terms.label || "Terms & Conditions"}</p>
                                                        <p className="text-slate-500">{purchaseConfig.terms.defaultText}</p>
                                                    </div>
                                                );
                                            }

                                            if (sectionName === "signature" && purchaseConfig.signature.show) {
                                                return (
                                                    <div key="signature" className="mt-8 flex justify-end">
                                                        <div className="text-center w-52">
                                                            {purchaseConfig.signature.imageUrl ? (
                                                                <img src={purchaseConfig.signature.imageUrl} alt="Signature" className="h-12 w-auto mx-auto object-contain mb-1" />
                                                            ) : (
                                                                <div className="h-10 border-b border-slate-400 mb-1"></div>
                                                            )}
                                                            <p className="font-extrabold text-xs text-slate-900">{purchaseConfig.signature.name || "Inventory Manager"}</p>
                                                            <p className="text-[10px] text-slate-500">{purchaseConfig.signature.designation || "Authorized Stock Receiver"}</p>
                                                        </div>
                                                    </div>
                                                );
                                            }

                                            if (sectionName === "footer" && purchaseConfig.footer.show) {
                                                return (
                                                    <div key="footer" className="mt-8 pt-4 border-t border-slate-200 text-center text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                                                        {purchaseConfig.footer.text}
                                                    </div>
                                                );
                                            }

                                            return null;
                                        })}
                                    </div>
                                </div>
                            </div>
                        ) : (
                            /* Template Cards List View */
                            <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-950">
                                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white/5 p-4 rounded-2xl border border-slate-800">
                                    <div className="flex items-center gap-2">
                                        <Sliders className="h-4 w-4 text-amber-400" />
                                        <span className="text-xs font-bold text-slate-300">Filter Templates:</span>
                                    </div>
                                    <div className="flex gap-2">
                                        {(["all", "active", "inactive"] as const).map((flt) => (
                                            <button
                                                key={flt}
                                                type="button"
                                                onClick={() => setTemplateStatusFilter(flt)}
                                                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize transition-all ${
                                                    templateStatusFilter === flt
                                                        ? "bg-amber-500 text-slate-950 shadow-md font-bold"
                                                        : "bg-white/5 border border-slate-800 text-slate-400 hover:bg-white/10 hover:text-white"
                                                }`}
                                            >
                                                {flt}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {userTemplates.length === 0 ? (
                                        <div className="col-span-3 py-16 text-center bg-white/5 rounded-3xl border border-slate-800">
                                            <Sliders className="h-12 w-12 text-slate-600 mx-auto mb-3" />
                                            <h3 className="text-base font-bold text-white">No Purchase Templates Found</h3>
                                            <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1">Get started by creating a customized purchase bill layout for your vendor invoices.</p>
                                            <Button onClick={handleOpenNewPurchaseTemplate} className="mt-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl">
                                                Create First Template
                                            </Button>
                                        </div>
                                    ) : (
                                        userTemplates
                                            .filter(t => {
                                                const matchName = t.name.toLowerCase().includes(templateSearchTerm.toLowerCase()) || (t.description || "").toLowerCase().includes(templateSearchTerm.toLowerCase());
                                                const matchStatus = templateStatusFilter === "all" || t.status === templateStatusFilter;
                                                return matchName && matchStatus;
                                            })
                                            .map((t) => {
                                                const cfg = t.config || {};
                                                const primaryColor = cfg.design?.primaryColor || "#d97706";
                                                const fontFamily = cfg.design?.fontFamily || "Inter";
                                                return (
                                                    <Card key={t._id} className="group overflow-hidden rounded-[24px] border border-slate-800 bg-slate-900 flex flex-col justify-between hover:border-amber-500/50 transition-all duration-300">
                                                        <div>
                                                            {/* Mock Thumbnail Preview */}
                                                            <div className="h-40 w-full relative flex items-center justify-center border-b border-slate-800 select-none overflow-hidden" style={{ backgroundColor: `${primaryColor}15` }}>
                                                                <div className="w-3/4 h-5/6 bg-white border border-slate-300 rounded-t-lg p-3 flex flex-col justify-between mt-3 shadow-md">
                                                                    <div className="flex justify-between items-start">
                                                                        <div className="h-3 w-10 rounded" style={{ backgroundColor: primaryColor }}></div>
                                                                        <div className="h-2 w-12 bg-slate-200 rounded"></div>
                                                                    </div>
                                                                    <div className="space-y-1 my-2">
                                                                        <div className="h-1.5 w-full bg-slate-100 rounded"></div>
                                                                        <div className="h-1.5 w-4/6 bg-slate-100 rounded"></div>
                                                                    </div>
                                                                    <div className="border-t border-slate-100 pt-1 flex justify-between items-center">
                                                                        <div className="h-2 w-8 bg-slate-200 rounded"></div>
                                                                        <div className="h-2.5 w-10 rounded" style={{ backgroundColor: primaryColor }}></div>
                                                                    </div>
                                                                </div>

                                                                <div className="absolute top-3 left-3 flex gap-1.5">
                                                                    {t.isDefault && (
                                                                        <span className="bg-amber-500 text-slate-950 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-sm">
                                                                            <Star className="h-3 w-3 fill-slate-950 stroke-slate-950" />
                                                                            DEFAULT
                                                                        </span>
                                                                    )}
                                                                    <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full shadow-sm ${
                                                                        t.status === "active"
                                                                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                                                                            : "bg-slate-800 text-slate-400"
                                                                    }`}>
                                                                        {(t.status || "active").toUpperCase()}
                                                                    </span>
                                                                </div>
                                                            </div>

                                                            {/* Meta Info */}
                                                            <div className="p-4 space-y-2">
                                                                <h3 className="text-base font-bold text-white group-hover:text-amber-400 transition-colors">{t.name}</h3>
                                                                <p className="text-xs text-slate-400 line-clamp-2 h-8">{t.description || "Custom purchase invoice design layout."}</p>
                                                                <div className="flex items-center gap-4 text-[11px] text-slate-400 pt-1">
                                                                    <span className="flex items-center gap-1"><Calendar className="h-3 w-3" /> {new Date(t.createdAt).toLocaleDateString()}</span>
                                                                    <span>Font: <span className="font-semibold text-slate-200">{fontFamily}</span></span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Actions Panel */}
                                                        <div className="p-3 border-t border-slate-800 bg-slate-950/60 grid grid-cols-4 gap-1.5">
                                                            <Button variant="outline" size="sm" onClick={() => handleEditPurchaseTemplate(t)} className="rounded-xl h-8 bg-white/5 text-slate-200 border-slate-800 hover:bg-white/10" title="Edit Design Studio">
                                                                <Edit3 className="h-3.5 w-3.5" />
                                                            </Button>
                                                            <Button variant="outline" size="sm" onClick={() => handleDuplicatePurchaseTemplate(t._id)} className="rounded-xl h-8 bg-white/5 text-slate-200 border-slate-800 hover:bg-white/10" title="Duplicate Template">
                                                                <Copy className="h-3.5 w-3.5" />
                                                            </Button>
                                                            <Button variant="outline" size="sm" disabled={t.isDefault} onClick={() => handleSetDefaultPurchaseTemplate(t._id)} className={`rounded-xl h-8 border-slate-800 ${t.isDefault ? "bg-amber-500/20 text-amber-300 border-amber-500/40" : "bg-white/5 text-slate-200 hover:bg-white/10"}`} title={t.isDefault ? "Default Template" : "Set as Default"}>
                                                                <Star className={`h-3.5 w-3.5 ${t.isDefault ? "fill-amber-400 stroke-amber-400" : ""}`} />
                                                            </Button>
                                                            <Button variant="outline" size="sm" disabled={t.isDefault} onClick={() => handleDeletePurchaseTemplate(t._id)} className="rounded-xl h-8 bg-rose-500/10 text-rose-300 border-rose-500/30 hover:bg-rose-500/20" title="Delete Template">
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </Button>
                                                        </div>
                                                    </Card>
                                                );
                                            })
                                    )}
                                </div>
                            </div>
                        )}
                    </DialogContent>
                </Dialog>
            </main>

            <div className="mt-8 text-center">
                <p className="text-slate-500 text-sm backdrop-blur-md inline-block px-6 py-2 rounded-full border border-white/40 bg-white/30">
                    Powered by SHREE ANDAL AI SOFTWARE SOLUTIONS (OPC) PRIVATE LIMITED ✨
                </p>
            </div>

            {isRecordPaymentOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
                    <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden border border-slate-100 animate-in fade-in zoom-in duration-200">
                        <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                            <div>
                                <h3 className="text-xl font-extrabold text-slate-900">Record Payment</h3>
                                <p className="text-slate-500 text-sm mt-0.5">Record a manual payment receipt.</p>
                            </div>
                            <Button variant="ghost" size="icon" onClick={() => setIsRecordPaymentOpen(false)} className="rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100">
                                <X className="h-5 w-5" />
                            </Button>
                        </div>
                        <div className="p-6">
                            <div className="space-y-5">
                                <div className="space-y-1.5">
                                    <Label className="text-slate-800 text-sm font-semibold">Payment Amount (₹)</Label>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 font-medium">₹</span>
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
                                                setPaymentForm(prev => {
                                                    const nextMethod = val;
                                                    let nextAmount = prev.amount;
                                                    if (nextMethod === 'credit' && (!prev.amount || prev.amount === purchaseInvoice.total)) {
                                                        nextAmount = 0;
                                                    } else if (nextMethod !== 'credit' && prev.amount === 0) {
                                                        nextAmount = selectedPaymentInvoiceId ? (prev.amount || 0) : purchaseInvoice.total;
                                                    }
                                                    return { ...prev, paymentMethod: nextMethod, amount: nextAmount };
                                                });
                                            }}
                                        >
                                            <SelectTrigger className="rounded-xl border-slate-200 text-slate-900">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent className="bg-white text-slate-900 border-slate-200">
                                                <SelectItem value="cash">Cash</SelectItem>
                                                <SelectItem value="upi">UPI</SelectItem>
                                                <SelectItem value="card">Card</SelectItem>
                                                <SelectItem value="credit">Credit</SelectItem>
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
                </div>
            )}
            {/* Add Customer Modal for Purchase Invoice */}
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
                                <Label className="text-slate-800 text-sm font-semibold">Customer Type</Label>
                                <Select
                                    value={newCustomerForm.customerType}
                                    onValueChange={(val: "B2B" | "B2C") => setNewCustomerForm(prev => ({
                                        ...prev,
                                        customerType: val,
                                        gstin: val === "B2C" ? "" : prev.gstin
                                    }))}
                                >
                                    <SelectTrigger className="rounded-xl border-slate-200 text-slate-900 bg-white">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="bg-white text-slate-900 border-slate-200">
                                        <SelectItem value="B2B">B2B</SelectItem>
                                        <SelectItem value="B2C">B2C</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-slate-800 text-sm font-semibold">Customer Name *</Label>
                                <Input
                                    value={newCustomerForm.name}
                                    onChange={(e) => setNewCustomerForm(prev => ({ ...prev, name: e.target.value }))}
                                    placeholder="Enter customer name"
                                    className="rounded-xl border-slate-200 text-slate-900"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-slate-800 text-sm font-semibold">Phone Number</Label>
                                <Input
                                    value={newCustomerForm.phone}
                                    onChange={(e) => setNewCustomerForm(prev => ({ ...prev, phone: e.target.value }))}
                                    placeholder="Customer phone"
                                    className="rounded-xl border-slate-200 text-slate-900"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-slate-800 text-sm font-semibold">
                                    GSTIN {newCustomerForm.customerType === 'B2B' ? '*' : '(optional)'}
                                </Label>
                                <Input
                                    value={newCustomerForm.gstin}
                                    onChange={(e) => setNewCustomerForm(prev => ({ ...prev, gstin: e.target.value.toUpperCase() }))}
                                    placeholder={newCustomerForm.customerType === 'B2B' ? "Customer GSTIN" : "Optional for B2C"}
                                    className="rounded-xl border-slate-200 text-slate-900 uppercase"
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
        </div>
    );
}
;

export default Inventory;

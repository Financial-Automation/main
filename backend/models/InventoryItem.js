import mongoose from "mongoose";

const inventorySchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  itemName: { type: String, required: true },
  sku: { type: String, required: true },
  quantity: { type: Number, required: true, default: 0 },
  price: { type: Number, required: true },
  costPrice: { type: Number },
  buyPrice: { type: Number },
  category: { type: String, default: "General" },
  gstRate: { type: Number, default: 0 },
  sgst: { type: Number, default: 0 },
  cgst: { type: Number, default: 0 },
  igst: { type: Number, default: 0 },
  stateOfSupply: { type: String, default: "" },
  minStockLevel: { type: Number, default: 5 },
  lastUpdated: { type: Date, default: Date.now },
});

inventorySchema.index({ userId: 1, lastUpdated: -1 });

const InventoryItem =
  mongoose.models.InventoryItem || mongoose.model("InventoryItem", inventorySchema);

export default InventoryItem;

import mongoose from "mongoose";

/*
 * A purchase of a marketplace product. After buying, the product waits
 * at the store for the buyer (status: "ready") until they pick it up,
 * or it goes out for delivery if they chose delivery at checkout.
 */
const orderSchema = new mongoose.Schema(
  {
    item: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MarketplaceItem",
      required: true,
    },
    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    // Snapshot of item details so history survives product edits/deletion
    itemName: { type: String, required: true },
    itemImage: { type: String, required: true },
    pricePaid: { type: Number, required: true, min: 0 },
    deliveryFeePaid: { type: Number, required: true, default: 0, min: 0 },

    // "pickup" = buyer collects at the store · "delivery" = sent to address
    fulfilment: {
      type: String,
      enum: ["pickup", "delivery"],
      required: true,
    },
    // Delivery address (only when fulfilment === "delivery")
    deliveryAddress: {
      type: String,
      default: "",
      trim: true,
      maxlength: 300,
    },
    // Where to collect (copied from the product at purchase time)
    pickupLocation: {
      type: String,
      default: "",
      trim: true,
      maxlength: 200,
    },

    /*
     * Lifecycle:
     *  "ready"     - paid, waiting at the store for the buyer (pickup)
     *  "preparing" - paid, store is preparing the delivery
     *  "delivering" - out for delivery to the buyer's address
     *  "completed" - buyer marked it as picked up / received
     *  "cancelled" - refunded / cancelled before handover
     */
    status: {
      type: String,
      enum: ["ready", "preparing", "delivering", "completed", "cancelled"],
      default: "ready",
    },
    pickupCode: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

// Newest first for "My Orders"
orderSchema.index({ buyer: 1, createdAt: -1 });

export default mongoose.model("Order", orderSchema);

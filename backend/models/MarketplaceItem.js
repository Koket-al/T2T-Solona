import mongoose from "mongoose";

const marketplaceItemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Product name is required"],
      trim: true,
      maxlength: 100,
    },
    price: {
      type: Number,
      required: [true, "Price in T2T tokens is required"],
      min: [1, "Price must be at least 1 T2T token"],
    },
    image: {
      type: String,
      required: [true, "Product image URL is required"],
    },
    stock: {
      type: Number,
      default: 0,
      min: 0,
    },
    // Where the buyer can collect the product in person (set by admin)
    pickupLocation: {
      type: String,
      default: "",
      trim: true,
      maxlength: 200,
    },
    // Extra T2T tokens charged if the buyer chooses home delivery (0 = free)
    deliveryFee: {
      type: Number,
      default: 0,
      min: [0, "Delivery fee cannot be negative"],
    },
    // How many units have ever been purchased. Once > 0, the product
    // has real sales history and its details are locked from editing.
    soldCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

// Helpful for sorting the shop by price
marketplaceItemSchema.index({ price: 1 });

export default mongoose.model("MarketplaceItem", marketplaceItemSchema);

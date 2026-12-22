
import mongoose from "mongoose";

const orderItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    image: {
      type: String,
      default: "",
    },
    shopName: {
      type: String,
      default: "",
    },
  },
  { _id: false }
);

const sellerFulfillmentSchema = new mongoose.Schema(
  {
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      enum: [
        "Pending",
        "Confirmed",
        "Processing",
        "Shipped",
        "Delivered",
        "Cancelled",
      ],
      default: "Pending",
    },
    updatedAt: {
  type: Date,
  default: Date.now,
},
stockRestored: {
  type: Boolean,
  default: false,
},
    stockRestored: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    customerName: {
      type: String,
      required: true,
    },
    phone: {
      type: String,
      required: true,
    },
    address: {
      type: String,
      required: true,
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items) => items.length > 0,
        message: "An order must contain at least one product",
      },
    },
    sellerFulfillments: {
      type: [sellerFulfillmentSchema],
      default: [],
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    paymentMethod: {
      type: String,
      enum: ["COD"],
      default: "COD",
    },
    deliveryMethod: {
      type: String,
      enum: ["Delivery", "Pickup"],
      default: "Delivery",
    },
    status: {
      type: String,
      enum: [
        "Pending",
        "Confirmed",
        "Processing",
        "Shipped",
        "Delivered",
        "Cancelled",
      ],
      default: "Pending",
    },
  },
  { timestamps: true }
);

// Create one independent fulfillment record for each seller.
orderSchema.pre("validate", function () {
  if (!this.sellerFulfillments?.length && this.items?.length) {
    const sellerIds = [
      ...new Set(this.items.map((item) => String(item.seller))),
    ];

    this.sellerFulfillments = sellerIds.map((sellerId) => ({
      seller: sellerId,
      status: this.status || "Pending",
      updatedAt: new Date(),
      stockRestored: false,
    }));
  }
});

export default mongoose.model("Order", orderSchema);

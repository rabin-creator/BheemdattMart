
import { Router } from "express";
import mongoose from "mongoose";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import SellerApplication from "../models/SellerApplication.js";
import requireAuth from "../middleware/requireAuth.js";

const router = Router();

const allowedStatuses = [
  "Pending",
  "Confirmed",
  "Processing",
  "Shipped",
  "Delivered",
  "Cancelled",
];

// Check approved seller
async function requireSeller(req, res, next) {
  try {
    if (req.user.role !== "seller") {
      return res.status(403).json({ message: "Seller access required" });
    }

    const application = await SellerApplication.findOne({
      owner: req.user.id,
      status: "Approved",
    });

    if (!application) {
      return res.status(403).json({ message: "Your shop is not approved" });
    }

    next();
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
}

// Create missing seller fulfillment records for older orders.
function ensureSellerFulfillments(order) {
  if (order.sellerFulfillments?.length) return;

  const sellerIds = [
    ...new Set(order.items.map((item) => String(item.seller))),
  ];

  order.sellerFulfillments = sellerIds.map((sellerId) => ({
    seller: sellerId,
    status: order.status || "Pending",
    updatedAt: new Date(),
  }));
}

// Calculate the overall customer-facing order status.
function updateOverallStatus(order) {
  const statuses = order.sellerFulfillments.map(
    (fulfillment) => fulfillment.status
  );

  if (!statuses.length) return;

  if (statuses.every((status) => status === "Cancelled")) {
    order.status = "Cancelled";
  } else if (statuses.every((status) => status === "Delivered")) {
    order.status = "Delivered";
  } else if (
    statuses.some((status) => ["Shipped", "Delivered"].includes(status))
  ) {
    order.status = "Shipped";
  } else if (statuses.some((status) => status === "Processing")) {
    order.status = "Processing";
  } else if (statuses.some((status) => status === "Confirmed")) {
    order.status = "Confirmed";
  } else {
    order.status = "Pending";
  }
}

// PLACE ORDER
router.post("/", requireAuth, async (req, res) => {
  const reservedProducts = [];

  try {
    const {
      customerName,
      phone,
      address,
      items,
      paymentMethod = "COD",
      deliveryMethod = "Delivery",
    } = req.body;

    if (!customerName || !phone || !address) {
      return res.status(400).json({
        message: "Customer name, phone and address are required",
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        message: "Your cart is empty",
      });
    }

    if (paymentMethod !== "COD") {
      return res.status(400).json({
        message: "Only Cash on Delivery is currently supported",
      });
    }

    if (!["Delivery", "Pickup"].includes(deliveryMethod)) {
      return res.status(400).json({
        message: "Invalid delivery method",
      });
    }

    const quantities = new Map();

    for (const item of items) {
      const productId = item.product || item.productId;
      const quantity = Number(item.quantity);

      if (
        !mongoose.isValidObjectId(productId) ||
        !Number.isInteger(quantity) ||
        quantity < 1
      ) {
        return res.status(400).json({
          message: "Invalid product or quantity",
        });
      }

      const id = String(productId);
      quantities.set(id, (quantities.get(id) || 0) + quantity);
    }

    const orderItems = [];
    let totalAmount = 0;

    for (const [productId, quantity] of quantities) {
      const product = await Product.findOneAndUpdate(
        {
          _id: productId,
          isActive: true,
          stock: { $gte: quantity },
        },
        { $inc: { stock: -quantity } },
        { new: true }
      );

      if (!product) {
        throw new Error(
          `Product unavailable or insufficient stock: ${productId}`
        );
      }

      reservedProducts.push({
        id: product._id,
        quantity,
      });

      orderItems.push({
        product: product._id,
        seller: product.seller,
        name: product.name,
        price: product.price,
        quantity,
        image: product.image,
        shopName: product.shopName,
      });

      totalAmount += product.price * quantity;
    }

    const order = await Order.create({
      customer: req.user.id,
      customerName,
      phone,
      address,
      items: orderItems,
      totalAmount,
      paymentMethod,
      deliveryMethod,
    });

    res.status(201).json({
      message: "Order placed successfully",
      order,
    });
  } catch (error) {
    for (const product of reservedProducts) {
      await Product.updateOne(
        { _id: product.id },
        { $inc: { stock: product.quantity } }
      );
    }

    res.status(400).json({ message: error.message });
  }
});

// CUSTOMER: GET MY ORDERS
router.get("/my-orders", requireAuth, async (req, res) => {
  try {
    const orders = await Order.find({
      customer: req.user.id,
    }).sort({ createdAt: -1 });

    res.json({ orders });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// SELLER: GET ONLY THEIR OWN PRODUCTS AND FULFILLMENT STATUS
router.get("/seller", requireAuth, requireSeller, async (req, res) => {
  try {
    const orders = await Order.find({
      "items.seller": req.user.id,
    }).sort({ createdAt: -1 });

    const sellerOrders = [];

    for (const order of orders) {
      ensureSellerFulfillments(order);

      const fulfillment = order.sellerFulfillments.find(
        (item) => String(item.seller) === String(req.user.id)
      );

      if (!fulfillment) continue;

      // Save newly created fulfillment records for older orders.
      if (order.isModified("sellerFulfillments")) {
        await order.save();
      }

      const sellerOrder = order.toObject();

      // Hide other sellers' products from this seller.
      sellerOrder.items = sellerOrder.items.filter(
        (item) => String(item.seller) === String(req.user.id)
      );

      sellerOrder.sellerFulfillments =
        sellerOrder.sellerFulfillments.filter(
          (item) => String(item.seller) === String(req.user.id)
        );

      // The seller dashboard sees its own fulfillment status.
      sellerOrder.status = fulfillment.status;

      sellerOrders.push(sellerOrder);
    }

    res.json({ orders: sellerOrders });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ADMIN: GET ALL ORDERS
router.get("/admin", requireAuth, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }

    const orders = await Order.find().sort({ createdAt: -1 });

    res.json({ orders });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// UPDATE ORDER STATUS
router.patch("/:id/status", requireAuth, async (req, res) => {
  try {
    const { status } = req.body;

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ message: "Invalid order status" });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid order ID" });
    }

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    if (req.user.role === "admin") {
      ensureSellerFulfillments(order);

      // Admin can update the entire order and all seller fulfillments.
      order.status = status;

      order.sellerFulfillments.forEach((fulfillment) => {
        fulfillment.status = status;
        fulfillment.updatedAt = new Date();
      });

      await order.save();

      return res.json({
        message: "Order status updated successfully",
        order,
      });
    }

    if (req.user.role === "seller") {
      const application = await SellerApplication.findOne({
        owner: req.user.id,
        status: "Approved",
      });

      if (!application) {
        return res.status(403).json({
          message: "Your shop is not approved",
        });
      }

      const ownsItems = order.items.some(
        (item) => String(item.seller) === String(req.user.id)
      );

      if (!ownsItems) {
        return res.status(403).json({
          message: "You cannot update this order",
        });
      }

      ensureSellerFulfillments(order);

      const fulfillment = order.sellerFulfillments.find(
        (item) => String(item.seller) === String(req.user.id)
      );

      if (!fulfillment) {
        return res.status(404).json({
          message: "Your seller order was not found",
        });
      }

      // Update only this seller's fulfillment.
      fulfillment.status = status;
      fulfillment.updatedAt = new Date();

      // Recalculate the overall status seen by the customer.
      updateOverallStatus(order);

      await order.save();

      const responseOrder = order.toObject();

      // Return this seller's status to the seller dashboard.
      responseOrder.status = fulfillment.status;

      return res.json({
        message: "Your order status updated successfully",
        order: responseOrder,
      });
    }

    return res.status(403).json({
      message: "You cannot update order status",
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;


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
    stockRestored: false,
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

// CUSTOMER: PLACE ORDER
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

// CUSTOMER: CANCEL AN ELIGIBLE ORDER AND RESTORE STOCK
router.patch("/:id/cancel", requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid order ID" });
  }

  const session = await mongoose.startSession();

  try {
    let cancelledOrder;

    await session.withTransaction(async () => {
      const order = await Order.findOne({
        _id: req.params.id,
        customer: req.user.id,
      }).session(session);

      if (!order) {
        const error = new Error("Order not found.");
        error.statusCode = 404;
        throw error;
      }

      ensureSellerFulfillments(order);

      const cancellableStatuses = ["Pending", "Confirmed"];

      const canCancel = order.sellerFulfillments.every(
        (fulfillment) =>
          cancellableStatuses.includes(fulfillment.status)
      );

      if (!canCancel || order.status === "Cancelled") {
        const error = new Error(
          "This order can no longer be cancelled. Orders can only be cancelled before processing or shipping."
        );
        error.statusCode = 400;
        throw error;
      }

      for (const fulfillment of order.sellerFulfillments) {
        if (fulfillment.stockRestored) continue;

        const sellerItems = order.items.filter(
          (item) =>
            String(item.seller) === String(fulfillment.seller)
        );

        for (const item of sellerItems) {
          const result = await Product.updateOne(
            { _id: item.product },
            { $inc: { stock: item.quantity } },
            { session }
          );

          if (result.matchedCount !== 1) {
            throw new Error(
              `Could not restore stock for product ${item.name}.`
            );
          }
        }

        fulfillment.stockRestored = true;
        fulfillment.status = "Cancelled";
        fulfillment.updatedAt = new Date();
      }

      order.status = "Cancelled";
      await order.save({ session });

      cancelledOrder = order;
    });

    return res.json({
      message: "Order cancelled successfully. Product stock has been restored.",
      order: cancelledOrder,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      message: error.message || "Could not cancel this order.",
    });
  } finally {
    await session.endSession();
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

      if (order.isModified("sellerFulfillments")) {
        await order.save();
      }

      const sellerOrder = order.toObject();

      sellerOrder.items = sellerOrder.items.filter(
        (item) => String(item.seller) === String(req.user.id)
      );

      sellerOrder.sellerFulfillments =
        sellerOrder.sellerFulfillments.filter(
          (item) => String(item.seller) === String(req.user.id)
        );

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

// UPDATE ORDER STATUS (ADMIN OR SELLER)
router.patch("/:id/status", requireAuth, async (req, res) => {
  try {
    const { status } = req.body;

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        message: "Invalid order status. Cancellation must use the customer cancellation route.",
      });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid order ID" });
    }

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    if (order.status === "Cancelled") {
      return res.status(400).json({
        message: "A cancelled order cannot be reopened.",
      });
    }

    if (req.user.role === "admin") {
      ensureSellerFulfillments(order);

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

      if (fulfillment.status === "Cancelled") {
        return res.status(400).json({
          message: "A cancelled seller order cannot be reopened.",
        });
      }

      fulfillment.status = status;
      fulfillment.updatedAt = new Date();

      updateOverallStatus(order);

      await order.save();

      const responseOrder = order.toObject();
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

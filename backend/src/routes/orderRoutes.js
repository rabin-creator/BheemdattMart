
import { Router } from "express";
import mongoose from "mongoose";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import SellerApplication from "../models/SellerApplication.js";
import requireAuth from "../middleware/requireAuth.js";
import requireAdmin from "../middleware/requireAdmin.js";

const router = Router();

const statusOrder = [
  "Pending",
  "Confirmed",
  "Processing",
  "Shipped",
  "Delivered",
];

const statusRank = Object.fromEntries(
  statusOrder.map((status, index) => [status, index])
);

async function requireSeller(req, res, next) {
  try {
    if (req.user.role !== "seller") {
      return res.status(403).json({
        message: "Seller access required.",
      });
    }

    const application = await SellerApplication.findOne({
      owner: req.user.id,
      status: "Approved",
    });

    if (!application) {
      return res.status(403).json({
        message: "Your shop is not approved.",
      });
    }

    next();
  } catch (error) {
    console.error("Seller verification error:", error.message);
    res.status(500).json({
      message: "Could not verify seller access.",
    });
  }
}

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

function validProgress(current, next) {
  return (
    statusRank[current] !== undefined &&
    statusRank[next] !== undefined &&
    statusRank[next] >= statusRank[current]
  );
}

// CUSTOMER: PLACE ORDER
router.post("/", requireAuth, async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const customerName = String(req.body?.customerName || "").trim();
    const phone = String(req.body?.phone || "").trim();
    const address = String(req.body?.address || "").trim();
    const items = req.body?.items;
    const paymentMethod = req.body?.paymentMethod || "COD";
    const deliveryMethod = req.body?.deliveryMethod || "Delivery";

    if (!customerName || customerName.length > 80) {
      return res.status(400).json({
        message: "Enter a valid customer name.",
      });
    }

    if (!/^\d{10}$/.test(phone)) {
      return res.status(400).json({
        message: "Enter a valid 10-digit phone number.",
      });
    }

    if (!address || address.length > 500) {
      return res.status(400).json({
        message: "Enter a valid delivery or pickup address.",
      });
    }

    if (!Array.isArray(items) || items.length === 0 || items.length > 30) {
      return res.status(400).json({
        message: "Your cart is empty or contains too many different products.",
      });
    }

    if (paymentMethod !== "COD") {
      return res.status(400).json({
        message: "Only Cash on Delivery is currently supported.",
      });
    }

    if (!["Delivery", "Pickup"].includes(deliveryMethod)) {
      return res.status(400).json({
        message: "Invalid delivery method.",
      });
    }

    const quantities = new Map();

    for (const item of items) {
      const productId = item?.product || item?.productId;
      const quantity = Number(item?.quantity);

      if (
        !mongoose.isValidObjectId(productId) ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 50
      ) {
        return res.status(400).json({
          message: "Invalid product or quantity.",
        });
      }

      const id = String(productId);
      quantities.set(id, (quantities.get(id) || 0) + quantity);

      if (quantities.get(id) > 50) {
        return res.status(400).json({
          message: "Maximum quantity per product is 50.",
        });
      }
    }

    let createdOrder;

    await session.withTransaction(async () => {
      const orderItems = [];
      let totalAmount = 0;

      for (const [productId, quantity] of quantities) {
        const product = await Product.findOneAndUpdate(
          {
            _id: productId,
            isActive: true,
            stock: { $gte: quantity },
          },
          {
            $inc: { stock: -quantity },
          },
          {
            new: true,
            session,
          }
        );

        if (!product) {
          const error = new Error(
            "A product is unavailable or does not have enough stock. Please refresh your cart."
          );
          error.statusCode = 409;
          throw error;
        }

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

      const created = await Order.create(
        [
          {
            customer: req.user.id,
            customerName,
            phone,
            address,
            items: orderItems,
            totalAmount,
            paymentMethod: "COD",
            deliveryMethod,
          },
        ],
        { session }
      );

      createdOrder = created[0];
    });

    return res.status(201).json({
      message: "Order placed successfully.",
      order: createdOrder,
    });
  } catch (error) {
    console.error("Place order error:", error.message);

    return res.status(error.statusCode || 400).json({
      message: error.message || "Could not place your order.",
    });
  } finally {
    await session.endSession();
  }
});

// CUSTOMER: GET MY ORDERS
router.get("/my-orders", requireAuth, async (req, res) => {
  try {
    const orders = await Order.find({
      customer: req.user.id,
    }).sort({ createdAt: -1 });

    return res.json({ orders });
  } catch (error) {
    console.error("Customer orders error:", error.message);
    return res.status(500).json({
      message: "Could not load your orders.",
    });
  }
});

// CUSTOMER: CANCEL ORDER AND RESTORE STOCK
router.patch("/:id/cancel", requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({
      message: "Invalid order ID.",
    });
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
          "This order can no longer be cancelled. Cancellation is only allowed before processing or shipping."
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
              `Could not restore stock for ${item.name}.`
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
      message: "Order cancelled. Product stock has been restored.",
      order: cancelledOrder,
    });
  } catch (error) {
    console.error("Cancel order error:", error.message);

    return res.status(error.statusCode || 500).json({
      message: error.message || "Could not cancel this order.",
    });
  } finally {
    await session.endSession();
  }
});

// SELLER: GET ONLY THEIR OWN ORDERS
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

    return res.json({ orders: sellerOrders });
  } catch (error) {
    console.error("Seller orders error:", error.message);
    return res.status(500).json({
      message: "Could not load seller orders.",
    });
  }
});

// ADMIN: GET ALL ORDERS
router.get("/admin", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const orders = await Order.find().sort({ createdAt: -1 });
    return res.json({ orders });
  } catch (error) {
    console.error("Admin orders error:", error.message);
    return res.status(500).json({
      message: "Could not load orders.",
    });
  }
});

// ADMIN OR SELLER: UPDATE ORDER STATUS
router.patch("/:id/status", requireAuth, async (req, res) => {
  try {
    const { status } = req.body || {};

    if (!statusOrder.includes(status)) {
      return res.status(400).json({
        message: "Invalid status. Use the customer cancellation route for cancellations.",
      });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid order ID.",
      });
    }

    if (!["admin", "seller"].includes(req.user.role)) {
      return res.status(403).json({
        message: "You cannot update order status.",
      });
    }

    if (req.user.role === "seller") {
      const application = await SellerApplication.findOne({
        owner: req.user.id,
        status: "Approved",
      });

      if (!application) {
        return res.status(403).json({
          message: "Your shop is not approved.",
        });
      }
    }

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        message: "Order not found.",
      });
    }

    if (order.status === "Cancelled") {
      return res.status(400).json({
        message: "A cancelled order cannot be reopened.",
      });
    }

    ensureSellerFulfillments(order);

    if (req.user.role === "admin") {
      const canAdvanceAll = order.sellerFulfillments.every(
        (fulfillment) => validProgress(fulfillment.status, status)
      );

      if (!canAdvanceAll) {
        return res.status(400).json({
          message: "Order status cannot move backwards.",
        });
      }

      order.status = status;

      for (const fulfillment of order.sellerFulfillments) {
        if (fulfillment.status === "Cancelled") {
          return res.status(400).json({
            message: "A cancelled seller order cannot be reopened.",
          });
        }

        fulfillment.status = status;
        fulfillment.updatedAt = new Date();
      }

      await order.save();

      return res.json({
        message: "Order status updated successfully.",
        order,
      });
    }

    const ownsItems = order.items.some(
      (item) => String(item.seller) === String(req.user.id)
    );

    if (!ownsItems) {
      return res.status(403).json({
        message: "You cannot update this order.",
      });
    }

    const fulfillment = order.sellerFulfillments.find(
      (item) => String(item.seller) === String(req.user.id)
    );

    if (!fulfillment) {
      return res.status(404).json({
        message: "Your seller order was not found.",
      });
    }

    if (
      fulfillment.status === "Cancelled" ||
      fulfillment.stockRestored
    ) {
      return res.status(400).json({
        message: "A cancelled seller order cannot be reopened.",
      });
    }

    if (!validProgress(fulfillment.status, status)) {
      return res.status(400).json({
        message: "Order status cannot move backwards.",
      });
    }

    fulfillment.status = status;
    fulfillment.updatedAt = new Date();

    updateOverallStatus(order);
    await order.save();

    const responseOrder = order.toObject();
    responseOrder.status = fulfillment.status;

    return res.json({
      message: "Your order status updated successfully.",
      order: responseOrder,
    });
  } catch (error) {
    console.error("Update order status error:", error.message);

    return res.status(500).json({
      message: "Could not update order status.",
    });
  }
});

export default router;


import { Router } from "express";
import mongoose from "mongoose";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import SellerApplication from "../models/SellerApplication.js";
import requireAuth from "../middleware/requireAuth.js";

const router = Router();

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

    // Combine duplicate products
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
        {
          $inc: { stock: -quantity },
        },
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
    // Restore stock if order creation fails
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

// SELLER: GET ORDERS CONTAINING THEIR PRODUCTS
router.get("/seller", requireAuth, requireSeller, async (req, res) => {
  try {
    const orders = await Order.find({
      "items.seller": req.user.id,
    }).sort({ createdAt: -1 });

    res.json({ orders });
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

    const allowedStatuses = [
      "Pending",
      "Confirmed",
      "Processing",
      "Shipped",
      "Delivered",
      "Cancelled",
    ];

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
      order.status = status;
    } else if (req.user.role === "seller") {
      const application = await SellerApplication.findOne({
        owner: req.user.id,
        status: "Approved",
      });

      if (!application) {
        return res.status(403).json({
          message: "Your shop is not approved",
        });
      }

      // Prevent a seller from changing a mixed-seller order
      const ownsAllItems = order.items.every(
        (item) => String(item.seller) === String(req.user.id)
      );

      if (!ownsAllItems) {
        return res.status(403).json({
          message: "You cannot update this multi-seller order",
        });
      }

      order.status = status;
    } else {
      return res.status(403).json({
        message: "You cannot update order status",
      });
    }

    await order.save();

    res.json({
      message: "Order status updated successfully",
      order,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;

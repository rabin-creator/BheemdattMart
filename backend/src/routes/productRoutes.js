
import { Router } from "express";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import SellerApplication from "../models/SellerApplication.js";
import requireAuth from "../middleware/requireAuth.js";
import upload from "../middleware/upload.js";
import cloudinary from "../config/cloudinary.js";

const router = Router();

// Check whether the logged-in user is an approved seller
async function requireSeller(req, res, next) {
  try {
    if (req.user.role !== "seller") {
      return res.status(403).json({
        message: "Only approved sellers can manage products",
      });
    }

    const application = await SellerApplication.findOne({
      owner: req.user.id,
      status: "Approved",
    });

    if (!application) {
      return res.status(403).json({
        message: "Your shop is not approved",
      });
    }

    req.shop = application;
    next();
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
}

// GET all active products
router.get("/", async (req, res) => {
  try {
    const products = await Product.find({ isActive: true })
      .populate("seller", "name phone")
      .sort({ createdAt: -1 });

    res.json({ products });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET logged-in seller's products
router.get("/my-products", requireAuth, requireSeller, async (req, res) => {
  try {
    const products = await Product.find({
      seller: req.user.id,
    }).sort({ createdAt: -1 });

    res.json({ products });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// UPLOAD product image to Cloudinary
router.post(
  "/upload-image",
  requireAuth,
  requireSeller,
  upload.single("image"),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          message: "Please select an image",
        });
      }

      const result = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: "bheemdattmart/products",
            resource_type: "image",
          },
          (error, uploadedImage) => {
            if (error) {
              reject(error);
            } else {
              resolve(uploadedImage);
            }
          }
        );

        stream.end(req.file.buffer);
      });

      res.status(201).json({
        message: "Image uploaded successfully",
        imageUrl: result.secure_url,
      });
    } catch (error) {
      res.status(500).json({
        message: error.message || "Image upload failed",
      });
    }
  }
);

// ADD product
router.post("/", requireAuth, requireSeller, async (req, res) => {
  try {
    const { name, description, price, oldPrice, category, image, stock } =
      req.body;

    if (!name || !description || price === undefined || !category) {
      return res.status(400).json({
        message: "Name, description, price and category are required",
      });
    }

    const product = await Product.create({
      name,
      description,
      price,
      oldPrice,
      category,
      image,
      stock,
      seller: req.user.id,
      shopName: req.shop.shopName,
    });

    res.status(201).json({
      message: "Product added successfully",
      product,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// UPDATE only allowed product fields
router.put("/:id", requireAuth, requireSeller, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid product ID" });
    }

    const allowedFields = [
      "name",
      "description",
      "price",
      "oldPrice",
      "category",
      "image",
      "stock",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: "No valid product fields provided",
      });
    }

    const product = await Product.findOneAndUpdate(
      {
        _id: req.params.id,
        seller: req.user.id,
      },
      { $set: updates },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!product) {
      return res.status(404).json({
        message: "Product not found or you do not own this product",
      });
    }

    res.json({
      message: "Product updated successfully",
      product,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// DELETE only seller's own product
router.delete("/:id", requireAuth, requireSeller, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid product ID" });
    }

    const product = await Product.findOneAndDelete({
      _id: req.params.id,
      seller: req.user.id,
    });

    if (!product) {
      return res.status(404).json({
        message: "Product not found or you do not own this product",
      });
    }

    res.json({
      message: "Product deleted successfully",
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;

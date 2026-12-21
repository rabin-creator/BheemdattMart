
import { Router } from "express";
import SellerApplication from "../models/SellerApplication.js";
import User from "../models/User.js";
import requireAuth from "../middleware/requireAuth.js";
import requireAdmin from "../middleware/requireAdmin.js";

const router = Router();

// Seller submits application
router.post("/apply", requireAuth, async (req, res) => {
  try {
    const { shopName, phone, location, description } = req.body;

    if (!shopName || !phone || !location || !description) {
      return res.status(400).json({
        message: "All shop application fields are required"
      });
    }

    const existing = await SellerApplication.findOne({
      owner: req.user.id,
      status: { $in: ["Pending", "Approved"] }
    });

    if (existing) {
      return res.status(409).json({
        message: "You already have a pending or approved application"
      });
    }

    const application = await SellerApplication.create({
      owner: req.user.id,
      shopName,
      phone,
      location,
      description
    });

    res.status(201).json({
      message: "Shop application submitted",
      application
    });
  } catch (error) {
    res.status(500).json({
      message: "Could not submit application"
    });
  }
});

// Seller checks own application
router.get("/my-application", requireAuth, async (req, res) => {
  const application = await SellerApplication.findOne({
    owner: req.user.id
  }).sort({ createdAt: -1 });

  res.json({ application });
});

// Admin views all applications
router.get("/admin/applications", requireAuth, requireAdmin, async (req, res) => {
  const applications = await SellerApplication.find()
    .populate("owner", "name phone")
    .sort({ createdAt: -1 });

  res.json({ applications });
});

// Admin approves or rejects application
router.patch("/admin/applications/:id/status", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;

    if (!["Approved", "Rejected"].includes(status)) {
      return res.status(400).json({
        message: "Invalid application status"
      });
    }

    const application = await SellerApplication.findById(req.params.id);

    if (!application) {
      return res.status(404).json({
        message: "Application not found"
      });
    }

    application.status = status;
    await application.save();

    await User.findByIdAndUpdate(application.owner, {
      role: status === "Approved" ? "seller" : "customer"
    });

    res.json({
      message: `Application ${status.toLowerCase()} successfully`,
      application
    });
  } catch (error) {
    res.status(500).json({
      message: "Could not update application"
    });
  }
});

export default router;

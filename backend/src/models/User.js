import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  phone: { type: String, required: true, unique: true, trim: true },
  password: { type: String, required: true, minlength: 8 },
  role: { type: String, enum: ["customer", "seller", "admin"], default: "customer" }
}, { timestamps: true });

export default mongoose.model("User", userSchema);
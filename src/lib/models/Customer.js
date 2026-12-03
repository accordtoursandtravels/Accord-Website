import mongoose from "mongoose";

const CustomerSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  phone: { type: String, required: true, unique: true, index: true, trim: true },
  email: { type: String, lowercase: true, trim: true, index: true, sparse: true },
  passwordHash: { type: String, required: true, select: false },
  temporaryPasswordRequired: { type: Boolean, default: false },
  kycEncrypted: { type: String, default: "", select: false },
  kycIv: { type: String, default: "", select: false },
  kycTag: { type: String, default: "", select: false },
  kycMimeType: { type: String, default: "" },
  resetRequestedAt: { type: Date, default: null },
  lastLoginAt: { type: Date, default: null },
}, { timestamps: true });

export default mongoose.models.Customer || mongoose.model("Customer", CustomerSchema);

import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import Customer from "@/lib/models/Customer";
import Booking from "@/lib/models/Booking";
import { requireAdmin } from "@/lib/requireAdmin";
export async function GET(_request, { params }) {
  const denied = await requireAdmin(); if (denied) return denied;
  await connectDB(); const { id } = await params;
  const customer = await Customer.findById(id).select("name phone email createdAt lastLoginAt");
  if (!customer) return NextResponse.json({ error: "Client not found" }, { status: 404 });
  const bookings = await Booking.find({ customer: id }).sort({ createdAt: -1 }).select("-kycData");
  return NextResponse.json({ customer, bookings });
}

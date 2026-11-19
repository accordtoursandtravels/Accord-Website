import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import Customer from "@/lib/models/Customer";
import Booking from "@/lib/models/Booking";
import { requireAdmin } from "@/lib/requireAdmin";
export async function GET() {
  const denied = await requireAdmin(); if (denied) return denied;
  await connectDB();
  const customers = await Customer.find().select("name phone email createdAt lastLoginAt").sort({ createdAt: -1 }).lean();
  const counts = await Booking.aggregate([{ $match: { customer: { $ne: null } } }, { $group: { _id: "$customer", bookings: { $sum: 1 }, latest: { $max: "$createdAt" } } }]);
  const lookup = new Map(counts.map((x) => [String(x._id), x]));
  return NextResponse.json({ clients: customers.map((c) => ({ ...c, bookingCount: lookup.get(String(c._id))?.bookings || 0, latestBooking: lookup.get(String(c._id))?.latest || null })) });
}

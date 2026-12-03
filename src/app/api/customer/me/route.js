import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import Customer from "@/lib/models/Customer";
import Booking from "@/lib/models/Booking";
import Invoice from "@/lib/models/Invoice";
import { getCustomerSession } from "@/lib/customer-auth";
export async function GET() {
  const session = await getCustomerSession();
  if (!session?.sub) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await connectDB();
  const customer = await Customer.findById(session.sub).select("name phone email temporaryPasswordRequired createdAt lastLoginAt");
  if (!customer) return NextResponse.json({ error: "Account not found" }, { status: 404 });
  const bookings = await Booking.find({ customer: customer._id }).sort({ createdAt: -1 }).select("-kycData");
  const invoices = await Invoice.find({ "client.phone": customer.phone }).sort({ createdAt: -1 }).select("invoiceNo total paymentStatus shareToken booking").lean();
  return NextResponse.json({ customer, bookings, invoices });
}

import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import Booking from "@/lib/models/Booking";
import { requireAdmin } from "@/lib/requireAdmin";
import { createPaymentLink } from "@/lib/payments";
import { sendDriverDetailsWhatsApp } from "@/lib/whatsapp";

const VEHICLES = {
  Sedan: ["Maruti Dzire", "Hyundai Aura", "Honda Amaze", "Toyota Etios"],
  SUV: ["Maruti Ertiga", "Kia Carens", "Toyota Innova", "Toyota Innova Crysta", "Maruti XL6"],
  "Premium SUV": ["Toyota Innova Hycross", "Kia Carnival", "MG Hector Plus", "Mahindra XUV700", "Toyota Fortuner"],
};

export async function POST(request, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;
  await connectDB();
  const { id } = await params;
  const body = await request.json();
  const { name, phone, vehicleNumber, vehicleCategory, vehicleName } = body;
  if (![name, phone, vehicleNumber, vehicleCategory, vehicleName].every((v) => String(v || "").trim())) {
    return NextResponse.json({ error: "Complete all driver and vehicle details." }, { status: 400 });
  }
  if (!VEHICLES[vehicleCategory]?.includes(vehicleName)) {
    return NextResponse.json({ error: "Choose a vehicle from the selected category." }, { status: 400 });
  }
  const booking = await Booking.findById(id);
  if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  if (booking.status !== "confirmed") return NextResponse.json({ error: "Confirm the booking before assigning a driver." }, { status: 409 });

  booking.driver = { name: name.trim(), phone: phone.trim(), vehicleNumber: vehicleNumber.trim().toUpperCase(), vehicleCategory, vehicleName, assignedAt: new Date() };
  const base = Number(booking.estimatedFare || 0);
  if (!Number.isFinite(base) || base < 2) return NextResponse.json({ error: "This booking has no usable estimated fare. Update the booking fare before assigning a driver." }, { status: 400 });
  const advance = Math.round(base * 0.5 * 100) / 100;
  if (advance > 0) {
    if (!booking.advancePaidAt) booking.advanceAmount = advance;
    if (!booking.advancePaidAt) {
      if (!booking.advancePaymentLink || !booking.advancePaymentLinkId) {
        const link = await createPaymentLink({
          amount: advance, referenceId: `${booking.bookingCode}-ADV`,
          description: `50% booking advance — ${booking.bookingCode}`,
          customer: { name: booking.name, phone: booking.phone, email: booking.email },
          notes: { bookingId: String(booking._id), stage: "advance" },
        });
        booking.advancePaymentLink = link.short_url;
        booking.advancePaymentLinkId = link.id;
      }
      booking.payment = { ...(booking.payment?.toObject?.() || booking.payment || {}), status: "pending", amount: advance, currency: "INR", gateway: "razorpay" };
    }
  }
  await booking.save();
  const wa = await sendDriverDetailsWhatsApp(booking);
  return NextResponse.json({ booking, whatsapp: wa, paymentLink: booking.advancePaymentLink });
}

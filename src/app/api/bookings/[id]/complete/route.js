import { NextResponse } from "next/server";
import crypto from "crypto";
import connectDB from "@/lib/db";
import Booking from "@/lib/models/Booking";
import Invoice from "@/lib/models/Invoice";
import { nextInvoiceNumber } from "@/lib/invoice/number";
import { requireAdmin } from "@/lib/requireAdmin";
import { createPaymentLink } from "@/lib/payments";
import { sendBalanceDueWhatsApp, sendPaymentReceiptWhatsApp, sendWhatsAppDocument } from "@/lib/whatsapp";
import { createInvoicePdf } from "@/lib/invoice/pdf";
import { sendInvoiceEmail, sendStatusUpdateToCustomer } from "@/lib/mailer";

export async function POST(request, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;
  await connectDB();
  const { id } = await params;
  const { totalBillAmount, additionalCharges = 0, description = "" } = await request.json();
  const total = Number(totalBillAmount);
  const extra = Number(additionalCharges || 0);
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(extra) || extra < 0) {
    return NextResponse.json({ error: "Enter a valid final bill and additional charges." }, { status: 400 });
  }
  const booking = await Booking.findById(id);
  if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  if (!booking.advancePaidAt) return NextResponse.json({ error: "The advance payment must be received before marking this trip complete." }, { status: 409 });
  if (total < Number(booking.advanceAmount || 0)) return NextResponse.json({ error: "Final bill cannot be less than the advance already paid." }, { status: 400 });

  if (!booking.paymentReceiptToken) booking.paymentReceiptToken = crypto.randomBytes(24).toString("hex");
  booking.totalBillAmount = total;
  booking.balanceAmount = Math.round((total - Number(booking.advanceAmount || 0)) * 100) / 100;
  booking.status = "completed";
  if (!booking.feedback?.token) booking.feedback.token = crypto.randomBytes(16).toString("hex");
  booking.fareBreakdown = { ...(booking.fareBreakdown || {}), additionalCharges: extra, additionalChargesDescription: String(description || "").slice(0, 500), finalBill: total };
  let invoice = await Invoice.findOne({ booking: booking._id });
  const subtotal = Math.round((total / 1.05) * 100) / 100;
  const taxAmount = Math.round((total - subtotal) * 100) / 100;
  if (!invoice) {
    invoice = await Invoice.create({
      invoiceNo: await nextInvoiceNumber(), booking: booking._id, bookingDate: booking.pickupDate,
      bookingSnapshot: booking.toObject(),
      client: { name: booking.name, phone: booking.phone, email: booking.email || "", address: booking.dropLocation || "" },
      details: { vehicleType: booking.driver?.vehicleName || booking.fleetName || "", hsnSac: "SAC 9966" },
      items: [
        { description: `Cab service — ${booking.tripType} (${booking.bookingCode})`, qty: 1, unit: "trip", rate: Math.max(0, subtotal - (extra > 0 ? extra / 1.05 : 0)), amount: Math.max(0, subtotal - (extra > 0 ? extra / 1.05 : 0)) },
        ...(extra > 0 ? [{ description: String(description || "Additional trip charges"), qty: 1, unit: "item", rate: extra / 1.05, amount: extra / 1.05 }] : []),
      ],
      subtotal, taxRate: 5, taxAmount, total, paymentStatus: "partial",
      notes: `Advance received: ₹${Number(booking.advanceAmount || 0).toFixed(2)}. Balance due: ₹${Number(booking.balanceAmount || 0).toFixed(2)}.`,
    });
  } else {
    invoice.total = total;
    invoice.subtotal = subtotal;
    invoice.taxAmount = taxAmount;
    invoice.taxRate = 5;
    invoice.paymentStatus = "partial";
    invoice.client = { name: booking.name, phone: booking.phone, email: booking.email || "", address: booking.dropLocation || "" };
    invoice.details = { ...(invoice.details?.toObject?.() || invoice.details || {}), vehicleType: booking.driver?.vehicleName || booking.fleetName || "", hsnSac: "SAC 9966" };
    invoice.items = [
      { description: `Cab service — ${booking.tripType} (${booking.bookingCode})`, qty: 1, unit: "trip", rate: Math.max(0, subtotal - (extra > 0 ? extra / 1.05 : 0)), amount: Math.max(0, subtotal - (extra > 0 ? extra / 1.05 : 0)) },
      ...(extra > 0 ? [{ description: String(description || "Additional trip charges"), qty: 1, unit: "item", rate: extra / 1.05, amount: extra / 1.05 }] : []),
    ];
    invoice.notes = `Advance received: ₹${Number(booking.advanceAmount || 0).toFixed(2)}. Balance due: ₹${Number(booking.balanceAmount || 0).toFixed(2)}.`;
    await invoice.save();
  }
  if (booking.balanceAmount > 0) {
    const link = await createPaymentLink({
      amount: booking.balanceAmount, referenceId: `${booking.bookingCode}-BAL`,
      description: `Final balance — ${booking.bookingCode}`,
      customer: { name: booking.name, phone: booking.phone, email: booking.email },
      notes: { bookingId: String(booking._id), stage: "balance" },
    });
    booking.balancePaymentLink = link.short_url;
    booking.balancePaymentLinkId = link.id;
    await booking.save();
    sendStatusUpdateToCustomer(booking).catch((error) => console.error("[booking complete] status email failed", error));
    const publicInvoicePdfUrl = `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/api/invoices/public/${invoice.shareToken}`;
    const statementUrl = `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/payment-invoice/${booking._id}?token=${booking.paymentReceiptToken}`;
    const wa = await sendBalanceDueWhatsApp(booking, publicInvoicePdfUrl);
    const pdf = createInvoicePdf(invoice.toObject());
    await sendWhatsAppDocument(booking.phone, publicInvoicePdfUrl, `${invoice.invoiceNo}.pdf`, `Invoice ${invoice.invoiceNo} — balance due ${booking.balanceAmount}`);
    if (booking.email) await sendInvoiceEmail({ to: booking.email, invoice: invoice.toObject(), pdfBuffer: pdf });
    return NextResponse.json({ booking, whatsapp: wa, paymentLink: link.short_url, invoiceUrl: statementUrl });
  }
  booking.balancePaidAt = new Date();
  booking.payment.status = "paid";
  invoice.paymentStatus = "paid"; await invoice.save();
  await booking.save();
  sendStatusUpdateToCustomer(booking).catch((error) => console.error("[booking complete] status email failed", error));
  const url = `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/payment-invoice/${booking._id}?token=${booking.paymentReceiptToken}`;
  const wa = await sendPaymentReceiptWhatsApp(booking, "balance", url);
  const pdf = createInvoicePdf(invoice.toObject());
  const pdfUrl = `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/api/invoices/public/${invoice.shareToken}`;
  await sendWhatsAppDocument(booking.phone, pdfUrl, `${invoice.invoiceNo}.pdf`, `Paid invoice ${invoice.invoiceNo} — ${booking.bookingCode}`);
  if (booking.email) await sendInvoiceEmail({ to: booking.email, invoice: invoice.toObject(), pdfBuffer: pdf });
  return NextResponse.json({ booking, whatsapp: wa });
}

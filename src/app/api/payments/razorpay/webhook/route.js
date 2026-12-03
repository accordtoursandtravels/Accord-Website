import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import Booking from "@/lib/models/Booking";
import Invoice from "@/lib/models/Invoice";
import { createInvoicePdf } from "@/lib/invoice/pdf";
import { sendInvoiceEmail } from "@/lib/mailer";
import { sendWhatsAppDocument } from "@/lib/whatsapp";
import { verifyRazorpayWebhook } from "@/lib/payments";
import { sendPaymentReceiptWhatsApp } from "@/lib/whatsapp";

export async function POST(request) {
  const raw = await request.text();
  const signature = request.headers.get("x-razorpay-signature");
  if (!verifyRazorpayWebhook(raw, signature)) return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  let event;
  try { event = JSON.parse(raw); } catch { return NextResponse.json({ error: "Invalid payload" }, { status: 400 }); }
  if (event.event !== "payment_link.paid") return NextResponse.json({ received: true });
  const entity = event.payload?.payment_link?.entity;
  const paymentLinkId = entity?.id;
  const notes = entity?.notes || {};
  const bookingId = notes.bookingId;
  const stage = notes.stage;
  if (!paymentLinkId || !bookingId || !["advance", "balance"].includes(stage)) return NextResponse.json({ received: true });
  await connectDB();
  const booking = await Booking.findById(bookingId);
  if (!booking) return NextResponse.json({ received: true });
  if (stage === "advance" && booking.advancePaymentLinkId === paymentLinkId && !booking.advancePaidAt) {
    booking.advancePaidAt = new Date();
    booking.paymentEvents.push({ stage, paymentLinkId, paidAt: new Date(), amount: Number(entity.amount_paid || entity.amount || 0) / 100 });
  } else if (stage === "balance" && booking.balancePaymentLinkId === paymentLinkId && !booking.balancePaidAt) {
    booking.balancePaidAt = new Date();
    booking.paymentEvents.push({ stage, paymentLinkId, paidAt: new Date(), amount: Number(entity.amount_paid || entity.amount || 0) / 100 });
  } else {
    return NextResponse.json({ received: true, duplicate: true });
  }
  if (booking.advancePaidAt && (booking.balanceAmount === 0 || booking.balancePaidAt)) booking.payment.status = "paid";
  else booking.payment.status = "pending";
  await booking.save();
  const invoiceUrl = `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/payment-invoice/${booking._id}?token=${booking.paymentReceiptToken}`;
  await sendPaymentReceiptWhatsApp(booking, stage, invoiceUrl);
  const invoice = await Invoice.findOne({ booking: booking._id });
  if (invoice) {
    invoice.paymentStatus = booking.payment.status === "paid" ? "paid" : "partial";
    invoice.transactionId = String(event.payload?.payment?.entity?.id || paymentLinkId);
    await invoice.save();
    if (booking.payment.status === "paid") {
      const pdf = createInvoicePdf(invoice.toObject());
      const pdfUrl = `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/api/invoices/public/${invoice.shareToken}`;
      await sendWhatsAppDocument(booking.phone, pdfUrl, `${invoice.invoiceNo}.pdf`, `Paid invoice ${invoice.invoiceNo} — ${booking.bookingCode}`);
      if (booking.email) await sendInvoiceEmail({ to: booking.email, invoice: invoice.toObject(), pdfBuffer: pdf });
    }
  }
  return NextResponse.json({ received: true });
}

import connectDB from "@/lib/db";
import Booking from "@/lib/models/Booking";
import { notFound } from "next/navigation";

const money = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;

export default async function PaymentInvoicePage({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;
  await connectDB();
  const booking = await Booking.findById(id).lean();
  if (!booking || !query.token || query.token !== booking.paymentReceiptToken) notFound();
  const paid = Number(booking.advanceAmount || 0) + (booking.balancePaidAt ? Number(booking.balanceAmount || 0) : 0);
  return <main className="min-h-screen bg-slate-100 p-4 sm:p-8">
    <article className="mx-auto max-w-2xl rounded-2xl bg-white p-6 shadow-sm sm:p-10">
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div><p className="text-xs font-bold uppercase tracking-widest text-orange-600">Accord Tours &amp; Travels</p><h1 className="mt-2 text-2xl font-bold text-slate-900">Payment receipt</h1><p className="mt-1 text-sm text-slate-500">Booking {booking.bookingCode}</p></div>
        <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-bold text-green-700">{booking.balancePaidAt ? "PAID" : "BALANCE DUE"}</span>
      </div>
      <div className="grid gap-4 py-6 sm:grid-cols-2">
        <div><p className="text-xs text-slate-400">Customer</p><p className="font-semibold">{booking.name}</p></div>
        <div><p className="text-xs text-slate-400">Phone</p><p className="font-semibold">{booking.phone}</p></div>
        <div><p className="text-xs text-slate-400">Trip</p><p className="font-semibold capitalize">{booking.tripType}</p></div>
        <div><p className="text-xs text-slate-400">Travel date</p><p className="font-semibold">{new Date(booking.pickupDate).toLocaleDateString("en-IN")}</p></div>
        <div><p className="text-xs text-slate-400">Pickup</p><p className="font-semibold">{booking.pickupLocation}</p></div>
        <div><p className="text-xs text-slate-400">Drop</p><p className="font-semibold">{booking.dropLocation || "As per package"}</p></div>
      </div>
      <div className="space-y-3 border-t border-slate-200 pt-5 text-sm">
        <div className="flex justify-between"><span>Final trip bill</span><b>{money(booking.totalBillAmount || booking.estimatedFare)}</b></div>
        <div className="flex justify-between"><span>Estimated / base fare</span><b>{money(booking.estimatedFare)}</b></div>
        {Number(booking.fareBreakdown?.additionalCharges || 0) > 0 && <div className="flex justify-between"><span>{booking.fareBreakdown?.additionalChargesDescription || "Additional charges"}</span><b>{money(booking.fareBreakdown.additionalCharges)}</b></div>}
        <div className="flex justify-between"><span>Advance received</span><b>{money(booking.advanceAmount)}</b></div>
        <div className="flex justify-between"><span>Balance received</span><b>{money(booking.balancePaidAt ? booking.balanceAmount : 0)}</b></div>
        <div className="flex justify-between border-t border-slate-200 pt-3 text-base"><span className="font-bold">Total received</span><b className="text-orange-600">{money(paid)}</b></div>
        <div className="flex justify-between"><span>Outstanding</span><b>{money(booking.balancePaidAt ? 0 : booking.balanceAmount)}</b></div>
      </div>
      <p className="mt-8 border-t border-slate-100 pt-4 text-xs text-slate-400">Computer-generated payment statement. Use your browser's Print option to save this receipt as PDF.</p>
    </article>
  </main>;
}

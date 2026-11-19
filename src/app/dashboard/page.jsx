"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";

const money = n => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const date = d => d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Date pending";
const statusTone = s => s === "confirmed" ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : s === "completed" ? "bg-blue-50 text-blue-700 ring-blue-200" : s === "cancelled" ? "bg-red-50 text-red-700 ring-red-200" : "bg-amber-50 text-amber-700 ring-amber-200";

export default function CustomerDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [remaining, setRemaining] = useState(300);
  const router = useRouter();
  const loggedOut = useRef(false);

  async function logout(expired = false) {
    if (loggedOut.current) return;
    loggedOut.current = true;
    await fetch("/api/customer/logout", { method: "POST" }).catch(() => {});
    if (expired) sessionStorage.setItem("accord-session-expired", "1");
    router.replace("/login");
  }
  async function load() {
    const response = await fetch("/api/customer/me", { cache: "no-store" });
    if (response.status === 401) { await logout(true); return; }
    const result = await response.json();
    if (!response.ok) { setError(result.error || "Unable to load account"); return; }
    setData(result);
    if (result.customer.temporaryPasswordRequired) setShowPassword(true);
  }

  useEffect(() => {
    load();
    const startedAt = Date.now();
    const tick = () => {
      const seconds = Math.max(0, 300 - Math.floor((Date.now() - startedAt) / 1000));
      setRemaining(seconds);
      if (seconds <= 0) logout(true);
    };
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, []);

  async function changePassword(e) {
    e.preventDefault();
    const response = await fetch("/api/customer/password", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currentPassword, newPassword }) });
    const result = await response.json();
    if (!response.ok) { setNotice(result.error || "Could not change password"); return; }
    setNotice("Password updated successfully."); setShowPassword(false); setCurrentPassword(""); setNewPassword(""); load();
  }

  if (error) return <main className="grid min-h-screen place-items-center bg-slate-50 p-8 text-red-600">{error}</main>;
  if (!data) return <main className="grid min-h-screen place-items-center bg-slate-50 text-sm text-slate-500">Loading your Accord account…</main>;

  const pending = data.bookings.filter(b => b.status === "pending").length;
  const upcoming = data.bookings.filter(b => !["completed", "cancelled"].includes(b.status)).length;
  return (
    <main className="min-h-screen bg-[#f4f6fa] pb-12">
      <header className="border-b border-slate-200/80 bg-white"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-7"><Link href="/" className="inline-flex items-center"><Image src="/images/homepage/logo wording.png" alt="Accord Tours & Travels" width={220} height={38} className="h-auto w-48 object-contain object-left" priority /></Link><div className="flex items-center gap-3"><span className="hidden text-xs text-slate-500 sm:inline">Session expires in <b className="tabular-nums text-slate-700">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</b></span><button onClick={() => logout(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:border-orange-300 hover:text-orange-700">Log out</button></div></div></header>
      <div className="mx-auto max-w-7xl px-4 pt-7 sm:px-7 sm:pt-10">
        <section className="relative overflow-hidden rounded-[26px] bg-[#10223b] p-6 text-white shadow-xl shadow-slate-900/10 sm:p-9"><div className="absolute -right-12 -top-24 h-72 w-72 rounded-full border-[38px] border-white/5"/><div className="absolute -bottom-28 right-44 h-64 w-64 rounded-full bg-orange-500/10 blur-2xl"/><div className="relative flex flex-wrap items-end justify-between gap-5"><div><p className="text-[11px] font-bold uppercase tracking-[0.22em] text-orange-300">Your travel space</p><h1 className="mt-2 font-heading text-2xl font-bold sm:text-3xl">Welcome, {data.customer.name}</h1><p className="mt-2 text-sm text-slate-300">{data.customer.phone}{data.customer.email ? ` · ${data.customer.email}` : ""}</p><p className="mt-5 max-w-xl text-sm leading-6 text-slate-300">Your trips, payment updates and invoices — organised in one place.</p></div><Link href="/booking" className="inline-flex items-center gap-2 rounded-xl bg-[#f4510b] px-5 py-3 text-sm font-bold text-white no-underline shadow-lg shadow-orange-950/20 transition hover:bg-orange-600">＋ Book a cab</Link></div></section>
        {data.customer.temporaryPasswordRequired && <section className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-200 bg-orange-50 p-4"><div><b className="text-sm text-orange-900">Secure your account</b><p className="mt-1 text-xs text-orange-800">Please replace your temporary password with a new one.</p></div><button onClick={() => setShowPassword(true)} className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-bold text-white">Change password</button></section>}
        {notice && <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</p>}
        <section className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[{ label: "All bookings", value: data.bookings.length, hint: "Your complete trip history", icon: "↗" }, { label: "Upcoming trips", value: upcoming, hint: "Confirmed or awaiting confirmation", icon: "⌖" }, { label: "Awaiting confirmation", value: pending, hint: "Our team is reviewing these", icon: "◷" }, { label: "Invoices", value: data.invoices.length, hint: "Your billing documents", icon: "▤" }].map(item => <article key={item.label} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-500">{item.label}</span><span className="grid h-9 w-9 place-items-center rounded-xl bg-orange-50 text-lg text-orange-600">{item.icon}</span></div><p className="mt-3 font-heading text-3xl font-bold text-slate-900">{item.value}</p><p className="mt-1 text-[11px] text-slate-400">{item.hint}</p></article>)}
        </section>
        <div className="mt-6 grid items-start gap-6 xl:grid-cols-[1.55fr_0.75fr]">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-heading text-lg font-bold text-slate-900">Your journeys</h2><p className="mt-1 text-xs text-slate-500">Track your booking and payment status.</p></div><button onClick={() => setShowPassword(true)} className="text-xs font-semibold text-orange-600 hover:text-orange-700">Account settings</button></div>
            {!data.bookings.length ? <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-5 py-10 text-center"><p className="font-semibold text-slate-800">Your next journey starts here</p><p className="mt-1 text-xs text-slate-500">Once you book a cab, your trip details will appear here.</p><Link href="/booking" className="mt-4 inline-flex rounded-lg bg-orange-600 px-4 py-2.5 text-xs font-bold text-white no-underline">Make a booking</Link></div> : <div className="space-y-3">{data.bookings.map(b => <article key={b._id} className="rounded-xl border border-slate-200 p-4 transition hover:border-orange-200 hover:shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><span className="font-heading text-sm font-bold text-slate-900">{b.bookingCode}</span><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold capitalize ring-1 ring-inset ${statusTone(b.status)}`}>{b.status}</span></div><p className="mt-2 text-xs font-semibold capitalize text-slate-700">{b.tripType === "airport" ? `Airport ${b.airportDirection || "transfer"}` : b.tripType} · {date(b.pickupDate)} · {b.pickupTime || "Time pending"}</p><p className="mt-1 max-w-xl text-xs text-slate-500">{b.pickupLocation}{b.dropLocation ? ` → ${b.dropLocation}` : ""}</p></div><div className="text-right"><p className="font-heading text-base font-bold text-slate-900">{money(b.totalBillAmount || b.estimatedFare)}</p><p className="mt-1 text-[10px] text-slate-400">{b.totalBillAmount ? "Final fare" : "Estimated fare"}</p></div></div>
                <div className="mt-4 flex flex-wrap gap-2">{b.advancePaymentLink && !b.advancePaidAt && <a href={b.advancePaymentLink} target="_blank" rel="noreferrer" className="rounded-lg bg-orange-600 px-3 py-2 text-[11px] font-bold text-white no-underline">Pay advance · {money(b.advanceAmount)}</a>}{b.advancePaidAt && <span className="rounded-lg bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700">Advance received</span>}{b.balancePaymentLink && !b.balancePaidAt && <a href={b.balancePaymentLink} target="_blank" rel="noreferrer" className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-[11px] font-bold text-orange-700 no-underline">Pay balance · {money(b.balanceAmount)}</a>}{b.balancePaidAt && <span className="rounded-lg bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700">Fully paid</span>}</div>
                {b.driver?.name && <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-600"><b className="text-slate-800">Your driver:</b> {b.driver.name} · {b.driver.phone} · {b.driver.vehicleName} · {b.driver.vehicleNumber}</div>}
              </article>)}</div>}
          </section>
          <aside className="space-y-6"><section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"><h2 className="font-heading text-base font-bold text-slate-900">Invoices & receipts</h2><p className="mt-1 text-xs text-slate-500">Download and review your trip invoices.</p><div className="mt-4 space-y-2">{!data.invoices.length ? <p className="rounded-lg bg-slate-50 p-4 text-xs leading-5 text-slate-500">Invoices will appear here once issued by Accord.</p> : data.invoices.map(i => <a key={i._id} href={`/api/invoices/public/${i.shareToken}`} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 text-xs no-underline transition hover:border-orange-200"><span><b className="block text-slate-800">{i.invoiceNo}</b><span className="mt-1 block capitalize text-slate-400">{i.paymentStatus || "issued"}</span></span><b className="text-orange-600">{money(i.total)} ↗</b></a>)}</div></section>
            <section className="rounded-2xl bg-[#10223b] p-5 text-white shadow-sm"><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-orange-300">Need assistance?</p><h3 className="mt-2 font-heading text-lg font-bold">We're here to help.</h3><p className="mt-2 text-xs leading-5 text-slate-300">For changes to your booking, driver details or payment support, contact our travel team.</p><a href={`https://wa.me/${(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "").replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="mt-4 inline-flex rounded-lg bg-white px-4 py-2.5 text-xs font-bold text-slate-900 no-underline">Chat on WhatsApp ↗</a></section>
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"><h3 className="font-heading text-sm font-bold text-slate-900">Account security</h3><p className="mt-1 text-xs leading-5 text-slate-500">Your login session expires automatically after five minutes. You can sign in again whenever you need access.</p><button onClick={() => setShowPassword(true)} className="mt-3 text-xs font-bold text-orange-600">Update password →</button></section>
          </aside>
        </div>
      </div>
      {showPassword && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/55 p-4 backdrop-blur-sm"><form onSubmit={changePassword} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"><div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-orange-600">Account security</p><h3 className="mt-1 font-heading text-xl font-bold text-slate-900">Change password</h3><p className="mt-1 text-xs text-slate-500">Choose a strong password with at least eight characters.</p></div>{!data.customer.temporaryPasswordRequired && <input required type="password" placeholder="Current password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-orange-500" />}<input required minLength={8} type="password" placeholder="New password (8+ characters)" value={newPassword} onChange={e => setNewPassword(e.target.value)} className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-orange-500" />{notice && <p className="text-xs text-red-600">{notice}</p>}<div className="flex gap-2"><button className="flex-1 rounded-xl bg-orange-600 p-3 text-sm font-bold text-white">Save password</button><button type="button" onClick={() => setShowPassword(false)} className="rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600">Cancel</button></div></form></div>}
    </main>
  );
}

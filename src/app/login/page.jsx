"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";

export default function CustomerLogin() {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function submit(e) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/customer/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, password }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Login failed");
      router.replace("/dashboard");
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#081426] px-4 py-10">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_18%_15%,rgba(249,85,13,0.24),transparent_38%),radial-gradient(ellipse_at_90%_85%,rgba(48,91,145,0.28),transparent_42%)]" />
      <div className="relative grid w-full max-w-5xl overflow-hidden rounded-[30px] border border-white/10 bg-white shadow-[0_30px_100px_rgba(0,0,0,0.35)] lg:grid-cols-[1.02fr_0.98fr]">
        <section className="relative hidden min-h-[620px] flex-col justify-between overflow-hidden bg-[#101f35] p-10 text-white lg:flex">
          <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "linear-gradient(145deg, transparent 35%, rgba(249,85,13,.45)), url('/images/homepage/hero.png')", backgroundSize: "cover", backgroundPosition: "center" }} />
          <div className="relative">
            <Image src="/images/homepage/logo wording.png" alt="Accord Tours & Travels" width={280} height={48} className="h-auto w-64 object-contain object-left brightness-0 invert" priority />
            <div className="mt-24 max-w-md"><p className="text-xs font-bold uppercase tracking-[0.24em] text-orange-300">Travel with confidence</p><h1 className="mt-4 font-heading text-4xl font-bold leading-tight">Every journey, thoughtfully taken care of.</h1><p className="mt-5 text-sm leading-7 text-slate-300">Manage your bookings, follow trip updates, access invoices and make secure payments — all in one place.</p></div>
          </div>
          <div className="relative flex items-center gap-3 text-xs text-slate-300"><span className="h-2 w-2 rounded-full bg-orange-500" /> Reliable rides. Professional service. Seamless journeys.</div>
        </section>
        <section className="flex items-center justify-center bg-[#fbfcfe] px-6 py-12 sm:px-12">
          <form onSubmit={submit} className="w-full max-w-md space-y-6">
            <div className="lg:hidden"><Image src="/images/homepage/logo wording.png" alt="Accord Tours & Travels" width={260} height={45} className="h-auto w-56 object-contain object-left" priority /></div>
            <div><p className="text-[11px] font-bold uppercase tracking-[0.2em] text-orange-600">Customer portal</p><h2 className="mt-2 font-heading text-3xl font-bold tracking-tight text-slate-900">Welcome back</h2><p className="mt-2 text-sm leading-6 text-slate-500">Sign in to view your trips and manage your travel details.</p></div>
            <div className="space-y-4">
              <label className="block text-xs font-semibold text-slate-700">Mobile number<input required inputMode="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="Enter your registered number" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-sm outline-none transition focus:border-orange-500 focus:ring-4 focus:ring-orange-100" /></label>
              <label className="block text-xs font-semibold text-slate-700">Password<input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-sm outline-none transition focus:border-orange-500 focus:ring-4 focus:ring-orange-100" /></label>
            </div>
            {error && <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
            <button disabled={busy} className="flex w-full items-center justify-center rounded-xl bg-[#f4510b] px-5 py-4 text-sm font-bold text-white shadow-lg shadow-orange-600/20 transition hover:bg-[#dc4306] disabled:cursor-not-allowed disabled:opacity-60">{busy ? "Signing you in…" : "Sign in to your account"}</button>
            <div className="flex items-center justify-between text-xs"><Link href="/forgot-password" className="font-semibold text-orange-600 hover:text-orange-700">Forgot password?</Link><Link href="/booking" className="font-semibold text-slate-500 hover:text-slate-800">Continue as guest →</Link></div>
            <p className="border-t border-slate-100 pt-5 text-center text-[11px] leading-5 text-slate-400">Your customer session is protected and automatically expires after 5 minutes.</p>
          </form>
        </section>
      </div>
    </main>
  );
}

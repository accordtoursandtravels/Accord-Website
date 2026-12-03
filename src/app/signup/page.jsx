"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
export default function SignupPage() {
  const router = useRouter();
  const [name,setName]=useState(""); const [phone,setPhone]=useState(""); const [email,setEmail]=useState("");
  const [password,setPassword]=useState(""); const [error,setError]=useState(""); const [busy,setBusy]=useState(false);
  const [bookingCode,setBookingCode]=useState("");
  const [signupToken,setSignupToken]=useState("");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setBookingCode(params.get("bookingCode") || "");
    setSignupToken(params.get("signupToken") || "");
    setName(params.get("name") || "");
    setPhone(params.get("phone") || "");
    setEmail(params.get("email") || "");
  }, []);
  async function submit(e){e.preventDefault();setBusy(true);setError("");try{const r=await fetch("/api/customer/signup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({bookingCode,signupToken,password,name,phone,email})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Signup failed");router.push("/dashboard");}catch(e){setError(e.message);}finally{setBusy(false);}}
  return <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4"><form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"><p className="text-xs font-bold uppercase tracking-widest text-orange-600">Accord customer account</p><h1 className="text-2xl font-bold text-slate-900">Create your account</h1><p className="text-sm text-slate-500">Confirm your booking details and choose a password. Your KYC document from this booking is stored securely for repeat bookings.</p><label className="block text-xs font-semibold">Booking reference<input required value={bookingCode} readOnly className="mt-1 w-full rounded-lg border bg-slate-50 p-3 text-sm"/></label><label className="block text-xs font-semibold">Full name<input required value={name} onChange={e=>setName(e.target.value)} className="mt-1 w-full rounded-lg border p-3 text-sm"/></label><label className="block text-xs font-semibold">Phone number<input required value={phone} onChange={e=>setPhone(e.target.value)} className="mt-1 w-full rounded-lg border p-3 text-sm"/></label><label className="block text-xs font-semibold">Email<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} className="mt-1 w-full rounded-lg border p-3 text-sm"/></label><label className="block text-xs font-semibold">Create password<input required minLength={8} type="password" value={password} onChange={e=>setPassword(e.target.value)} className="mt-1 w-full rounded-lg border p-3 text-sm" placeholder="At least 8 characters"/></label>{error&&<p className="text-sm text-red-600">{error}</p>}<button disabled={busy||!bookingCode||!signupToken} className="w-full rounded-lg bg-orange-600 py-3 text-sm font-bold text-white disabled:opacity-50">{busy?"Creating account…":"Create account"}</button><p className="text-center text-xs text-slate-500">Already registered? <Link href="/login" className="font-semibold text-orange-600">Log in</Link></p></form></main>;
}

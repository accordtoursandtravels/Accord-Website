import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import connectDB from "@/lib/db";
import Customer from "@/lib/models/Customer";
import { setCustomerCookie, signCustomerToken, normalizeCustomerPhone } from "@/lib/customer-auth";
export async function POST(request) {
  const { phone, password } = await request.json();
  if (!phone || !password) return NextResponse.json({ error: "Phone and password are required." }, { status: 400 });
  await connectDB();
  const customer = await Customer.findOne({ phone: normalizeCustomerPhone(phone) }).select("+passwordHash");
  if (!customer || !(await bcrypt.compare(password, customer.passwordHash))) return NextResponse.json({ error: "Invalid phone number or password." }, { status: 401 });
  customer.lastLoginAt = new Date(); await customer.save();
  await setCustomerCookie(await signCustomerToken({ sub: String(customer._id), role: "customer" }));
  return NextResponse.json({ ok: true, mustChangePassword: customer.temporaryPasswordRequired });
}

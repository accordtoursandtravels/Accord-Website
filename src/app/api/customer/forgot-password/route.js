import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import connectDB from "@/lib/db";
import Customer from "@/lib/models/Customer";
import { sendTemporaryPasswordEmail } from "@/lib/mailer";
import { normalizeCustomerPhone } from "@/lib/customer-auth";
export async function POST(request) {
  const { phone, email } = await request.json();
  if (!phone || !email) return NextResponse.json({ error: "Registered phone and email are required." }, { status: 400 });
  await connectDB();
  const customer = await Customer.findOne({ phone: normalizeCustomerPhone(phone), email: String(email).trim().toLowerCase() });
  // Do not reveal whether an account exists.
  if (!customer) return NextResponse.json({ ok: true, message: "If the details match an account, a temporary password will be emailed." });
  if (customer.resetRequestedAt && Date.now() - new Date(customer.resetRequestedAt).getTime() < 10 * 60 * 1000) {
    return NextResponse.json({ ok: true, message: "If the details match an account, a temporary password will be emailed. Please wait before requesting another reset." });
  }
  const temporary = crypto.randomBytes(9).toString("base64url");
  customer.passwordHash = await bcrypt.hash(temporary, 12);
  customer.temporaryPasswordRequired = true;
  customer.resetRequestedAt = new Date();
  await customer.save();
  await sendTemporaryPasswordEmail(customer.email, customer.name, temporary);
  return NextResponse.json({ ok: true, message: "A temporary password has been sent to your registered email." });
}

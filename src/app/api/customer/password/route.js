import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import connectDB from "@/lib/db";
import Customer from "@/lib/models/Customer";
import { getCustomerSession } from "@/lib/customer-auth";
export async function PATCH(request) {
  const session = await getCustomerSession();
  if (!session?.sub) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { currentPassword, newPassword } = await request.json();
  if (!newPassword || String(newPassword).length < 8) return NextResponse.json({ error: "New password must be at least 8 characters." }, { status: 400 });
  await connectDB();
  const customer = await Customer.findById(session.sub).select("+passwordHash");
  if (!customer) return NextResponse.json({ error: "Account not found" }, { status: 404 });
  if (!customer.temporaryPasswordRequired && !(await bcrypt.compare(currentPassword || "", customer.passwordHash))) return NextResponse.json({ error: "Current password is incorrect." }, { status: 403 });
  customer.passwordHash = await bcrypt.hash(newPassword, 12); customer.temporaryPasswordRequired = false; await customer.save();
  return NextResponse.json({ ok: true });
}

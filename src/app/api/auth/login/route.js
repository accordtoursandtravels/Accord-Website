import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { signAdminToken, setAdminCookie } from "@/lib/auth";

export async function POST(request) {
  try {
    const { email, password } = await request.json();
    if (!email || !password) return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
    const adminEmail = process.env.ADMIN_EMAIL;
    const adminHash = process.env.ADMIN_PASSWORD_HASH;
    if (!adminEmail || !adminHash || !process.env.JWT_SECRET) {
      return NextResponse.json({ error: "Admin account is not configured on the server." }, { status: 500 });
    }
    const emailMatches = String(email).trim().toLowerCase() === adminEmail.trim().toLowerCase();
    const passwordMatches = emailMatches && await bcrypt.compare(password, adminHash);
    if (!passwordMatches) return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    const token = await signAdminToken({ email: adminEmail, role: "admin" });
    await setAdminCookie(token);
    return NextResponse.json({ ok: true, email: adminEmail });
  } catch (error) {
    console.error("[admin login]", error);
    return NextResponse.json({ error: "Something went wrong while logging in" }, { status: 500 });
  }
}

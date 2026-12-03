import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import connectDB from "@/lib/db";
import Booking from "@/lib/models/Booking";
import Customer from "@/lib/models/Customer";
import { encryptKyc, setCustomerCookie, signCustomerToken, normalizeCustomerPhone } from "@/lib/customer-auth";

function bookingSignupTokenMatches(saved, supplied) {
  return Boolean(saved && supplied && String(saved) === String(supplied));
}

export async function POST(request) {
  try {
    const { bookingCode, signupToken: requestToken, password, name, phone, email } = await request.json();
    if (!bookingCode || !password || String(password).length < 8 || !String(email || "").includes("@")) return NextResponse.json({ error: "Booking reference, valid email and a password of at least 8 characters are required." }, { status: 400 });
    await connectDB();
    const booking = await Booking.findOne({ bookingCode: String(bookingCode).toUpperCase() }).select("+kycData +signupToken");
    if (!booking) return NextResponse.json({ error: "We could not find that booking. Please use the booking reference from your confirmation." }, { status: 404 });
    if (!bookingSignupTokenMatches(booking.signupToken, requestToken)) return NextResponse.json({ error: "This signup link is invalid or expired. Please use the signup link shown after your booking." }, { status: 403 });
    if (!booking.kycData) return NextResponse.json({ error: "The KYC upload for this booking is no longer available. Please contact our team to set up your account." }, { status: 410 });
    const normalizedPhone = normalizeCustomerPhone(phone || booking.phone);
    if (normalizedPhone !== normalizeCustomerPhone(booking.phone)) return NextResponse.json({ error: "Phone number does not match the booking." }, { status: 403 });
    let customer = await Customer.findOne({ phone: booking.phone });
    if (customer) return NextResponse.json({ error: "An account already exists for this phone number. Please log in." }, { status: 409 });
    const kyc = booking.kycData ? encryptKyc(booking.kycData) : {};
    customer = await Customer.create({
      name: String(name || booking.name).trim(), phone: booking.phone, email: String(email || booking.email || "").trim().toLowerCase(),
      passwordHash: await bcrypt.hash(password, 12), ...(kyc.data ? { kycEncrypted: kyc.data, kycIv: kyc.iv, kycTag: kyc.tag, kycMimeType: booking.kycMimeType } : {}),
    });
    await Booking.updateMany({ phone: booking.phone }, { $set: { customer: customer._id } });
    const token = await signCustomerToken({ sub: String(customer._id), role: "customer" });
    await setCustomerCookie(token);
    return NextResponse.json({ ok: true });
  } catch (error) { console.error("[customer signup]", error); return NextResponse.json({ error: "Could not create account." }, { status: 500 }); }
}

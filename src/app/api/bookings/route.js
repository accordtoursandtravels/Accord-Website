import { NextResponse } from "next/server";
import crypto from "crypto";
import connectDB from "@/lib/db";
import Booking from "@/lib/models/Booking";
import Fleet from "@/lib/models/Fleet";
import { requireAdmin } from "@/lib/requireAdmin";
import { getCustomerSession, decryptKyc, normalizeCustomerPhone } from "@/lib/customer-auth";
import Customer from "@/lib/models/Customer";
import {
  sendBookingNotificationToAdmin,
  sendBookingConfirmationToCustomer,
} from "@/lib/mailer";

// GET /api/bookings  (admin only) - supports filter/sort/date-range for the
// admin table: ?status=pending&from=2026-08-01&to=2026-08-31&sort=-createdAt&q=search
export async function GET(request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  await connectDB();

  const params = new URL(request.url).searchParams;
  const status = params.get("status");
  const from = params.get("from");
  const to = params.get("to");
  const q = params.get("q");
  const sort = params.get("sort") || "-createdAt";

  const filter = {};
  if (status && status !== "all") filter.status = status;
  if (from || to) {
    filter.pickupDate = {};
    if (from) filter.pickupDate.$gte = new Date(from);
    if (to) filter.pickupDate.$lte = new Date(to + "T23:59:59.999Z");
  }
  if (q) {
    filter.$or = [
      { name: new RegExp(q, "i") },
      { phone: new RegExp(q, "i") },
      { email: new RegExp(q, "i") },
      { bookingCode: new RegExp(q, "i") },
      { pickupLocation: new RegExp(q, "i") },
    ];
  }

  const bookings = await Booking.find(filter).sort(sort).populate("fleet", "name image");
  return NextResponse.json({ bookings });
}

// POST /api/bookings  (public) - creates the booking, snapshots the fleet
// name, emails the admin, and confirms to the customer. Front-end shows the
// "confirmed within 3 hours" message immediately on success.
export async function POST(request) {
  await connectDB();
  const contentType = request.headers.get("content-type") || "";
  let body;
  let kycFile = null;

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    body = JSON.parse(String(form.get("booking") || "{}"));
    const uploaded = form.get("kyc");
    if (uploaded && typeof uploaded !== "string" && uploaded.size > 0) kycFile = uploaded;
  } else {
    body = await request.json();
  }

  const customerSession = await getCustomerSession();
  let linkedCustomer = null;
  if (customerSession?.sub) {
    linkedCustomer = await Customer.findById(customerSession.sub).select("+kycEncrypted +kycIv +kycTag");
    if (!linkedCustomer || normalizeCustomerPhone(linkedCustomer.phone) !== normalizeCustomerPhone(body.phone || "")) {
      return NextResponse.json({ error: "Your signed-in customer profile does not match the booking phone number. Please update your profile or book as a guest." }, { status: 403 });
    }
    if (!kycFile && linkedCustomer.kycEncrypted) {
      try {
        const bytes = decryptKyc(linkedCustomer);
        kycFile = new File([bytes], "customer-kyc.jpg", { type: linkedCustomer.kycMimeType || "image/jpeg" });
      } catch (error) {
        console.error("[bookings] saved KYC could not be decrypted", error);
      }
    }
  }

  // Enforce the published lead time on the server as well as in the booking UI.
  if (body.pickupTime) {
    const tatHours = body.tripType === "airport" && body.airportDirection === "pickup" ? 1 : body.tripType === "outstation" ? 24 : 3;
    const requested = new Date(`${body.pickupDate}T${body.pickupTime}:00+05:30`);
    const minimum = new Date(Date.now() + tatHours * 60 * 60 * 1000);
    minimum.setSeconds(0, 0);
    if (minimum.getTime() < Date.now() + tatHours * 60 * 60 * 1000) minimum.setMinutes(minimum.getMinutes() + 1);
    if (Number.isNaN(requested.getTime()) || requested.getTime() < minimum.getTime()) {
      return NextResponse.json({ error: `Please select a pickup time at least ${tatHours} hour(s) from now.` }, { status: 400 });
    }
  }

  const required = ["name", "phone", "tripType", "pickupLocation", "pickupDate"];
  const missing = required.filter((k) => !body[k]);
  if (missing.length) {
    return NextResponse.json(
      { error: `Missing required fields: ${missing.join(", ")}` },
      { status: 400 }
    );
  }

  if ((body.tripType === "outstation" || body.tripType === "local") && !body.dropLocation) {
    return NextResponse.json({ error: "A drop-off location is required for this trip type." }, { status: 400 });
  }
  if (body.tripType === "outstation" && (!body.returnDate || !body.dropoffTime)) {
    return NextResponse.json({ error: "Outstation bookings require a drop-off date and drop-off time." }, { status: 400 });
  }
  if (body.tripType === "outstation" && !["oneWay", "roundTrip"].includes(body.outstationMode)) {
    return NextResponse.json({ error: "Select one-way or round-trip for outstation." }, { status: 400 });
  }
  if (body.tripType === "airport") {
    if (!["pickup", "drop"].includes(body.airportDirection)) return NextResponse.json({ error: "Select airport pickup or drop." }, { status: 400 });
    if (body.airportDirection === "pickup" && (!body.flightNumber || !body.flightNumber.trim())) return NextResponse.json({ error: "Flight number is required for airport pickups." }, { status: 400 });
    if (body.airportDirection === "pickup" && !["Terminal 1", "Terminal 2"].includes(body.pickupLocation)) return NextResponse.json({ error: "Select Terminal 1 or Terminal 2 for airport pickup." }, { status: 400 });
    if (body.airportDirection === "pickup" && !body.dropLocation?.trim()) return NextResponse.json({ error: "Enter the destination for airport pickup." }, { status: 400 });
    if (body.airportDirection === "drop" && !["Terminal 1", "Terminal 2"].includes(body.dropLocation)) return NextResponse.json({ error: "Select Terminal 1 or Terminal 2 for airport drop." }, { status: 400 });
    const airportDistanceKm = Number(body.airportDistanceKm || body.fareBreakdown?.airportDistanceKm || 0);
    if (!airportDistanceKm || airportDistanceKm <= 0 || airportDistanceKm > 80) {
      return NextResponse.json({ error: "Airport bookings require a distance from KIA between 1 and 80 km." }, { status: 400 });
    }
  }

  if (!kycFile) {
    return NextResponse.json({ error: "Aadhaar card photo is required for first-time bookings. Sign in to reuse your securely saved KYC document." }, { status: 400 });
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(kycFile.type)) {
    return NextResponse.json({ error: "Unsupported Aadhaar image type. Use JPG, PNG or WEBP." }, { status: 400 });
  }
  if (kycFile.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: "Aadhaar image is too large. Maximum size is 5MB." }, { status: 400 });
  }

  let fleetName = body.fleetName || "";
  if (body.fleet) {
    const fleetDoc = await Fleet.findById(body.fleet);
    if (fleetDoc) fleetName = fleetDoc.name;
  }

  const kycBuffer = Buffer.from(await kycFile.arrayBuffer());
  const tripEnd = new Date(body.returnDate || body.pickupDate);
  if (body.returnDate && body.dropoffTime) {
    const [hours, minutes] = String(body.dropoffTime).split(":").map(Number);
    if (!Number.isNaN(hours) && !Number.isNaN(minutes)) tripEnd.setHours(hours, minutes, 0, 0);
  }
  const kycDeleteAt = new Date(tripEnd.getTime() + 30 * 24 * 60 * 60 * 1000);

  const signupToken = crypto.randomBytes(24).toString("hex");
  const booking = await Booking.create({
    signupToken,
    name: body.name,
    phone: body.phone,
    customer: linkedCustomer?._id || undefined,
    email: body.email,
    tripType: body.tripType,
    outstationMode: body.outstationMode || "oneWay",
    airportDirection: body.airportDirection,
    flightNumber: body.flightNumber,
    roundTripDropMode: body.roundTripDropMode || "pickup",
    pickupLocation: body.pickupLocation,
    dropLocation: body.dropLocation,
    pickupDate: body.pickupDate,
    pickupTime: body.pickupTime,
    returnDate: body.returnDate || undefined,
    dropoffTime: body.dropoffTime || undefined,
    airportDistanceKm: body.airportDistanceKm ? Number(body.airportDistanceKm) : undefined,
    estimatedFare: Number(body.estimatedFare || 0),
    fareBreakdown: body.fareBreakdown || null,
    passengers: body.passengers || 1,
    notes: body.notes,
    kycData: kycBuffer,
    kycMimeType: kycFile.type,
    kycDeleteAt,
    fleet: body.fleet || undefined,
    fleetName,
  });

  // Fire-and-forget: don't block the response on email delivery.
  sendBookingNotificationToAdmin(booking).catch((e) => console.error("[bookings] admin email failed", e));
  sendBookingConfirmationToCustomer(booking).catch((e) => console.error("[bookings] customer email failed", e));

  const confirmationWindow = booking.tripType === "outstation" ? "24 hours" : booking.tripType === "airport" && booking.airportDirection === "pickup" ? "1 hour" : "3 hours";
  const bookingResponse = booking.toObject();
  delete bookingResponse.kycData;
  delete bookingResponse.kycMimeType;
  bookingResponse.signupToken = signupToken;
  return NextResponse.json(
    { booking: bookingResponse, message: `Booking received. Our team will confirm within ${confirmationWindow}.` },
    { status: 201 }
  );
}

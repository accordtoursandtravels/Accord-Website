import crypto from "crypto";

export const PAYMENTS_ENABLED = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

export async function createPaymentLink({ amount, currency = "INR", referenceId, description, customer, notes = {} }) {
  if (!PAYMENTS_ENABLED) throw new Error("Razorpay is not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.");
  const value = Math.round(Number(amount) * 100);
  if (!Number.isFinite(value) || value < 100) throw new Error("Payment amount must be at least ₹1.");
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const response = await fetch("https://api.razorpay.com/v1/payment_links", {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: value, currency, accept_partial: false, reference_id: String(referenceId).slice(0, 40),
      description: String(description).slice(0, 255), customer: {
        name: customer?.name || "Accord customer",
        contact: String(customer?.phone || "").replace(/\D/g, ""),
        email: customer?.email || undefined,
      },
      notify: { sms: false, email: false }, reminder_enable: false,
      notes: Object.fromEntries(Object.entries(notes).map(([k,v]) => [k, String(v).slice(0, 250)])),
    }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.description || "Could not create Razorpay payment link.");
  return data;
}

export function verifyRazorpayWebhook(rawBody, signature) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  try { return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature)); } catch { return false; }
}

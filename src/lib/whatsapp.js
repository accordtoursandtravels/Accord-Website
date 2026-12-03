
/**
 * Meta WhatsApp Cloud API helpers.
 * Never log access tokens or full recipient numbers.
 */

const GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION || "v26.0";

const credentials = () => ({
  token: process.env.WHATSAPP_ACCESS_TOKEN || process.env.WHATSAPP_TOKEN,
  phoneId: process.env.WHATSAPP_PHONE_NUMBER_ID,
});

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

function normalizeRecipient(value) {
  let digits = String(value || "").replace(/\D/g, "");

  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    digits = `91${digits}`;
  }

  return digits;
}

function diagnostic(stage, result, toPhone) {
  const recipient = normalizeRecipient(toPhone);

  const safeRecipient = recipient
    ? `${recipient.slice(0, 2)}******${recipient.slice(-2)}`
    : "missing";

  if (result.ok) {
    console.info(`[whatsapp:${stage}] sent`, {
      recipient: safeRecipient,
      messageId: result.messageId,
    });
  } else if (result.skipped) {
    console.warn(`[whatsapp:${stage}] skipped`, {
      reason: result.reason,
      recipient: safeRecipient,
    });
  } else {
    console.error(`[whatsapp:${stage}] failed`, {
      status: result.status,
      code: result.code,
      message: result.message,
      fbtraceId: result.fbtraceId,
      recipient: safeRecipient,
    });
  }

  return result;
}

async function postMessage(stage, toPhone, payload) {
  const { token, phoneId } = credentials();

  if (!token || !phoneId) {
    return diagnostic(
      stage,
      {
        skipped: true,
        reason: `Missing ${
          !token
            ? "WHATSAPP_ACCESS_TOKEN (or WHATSAPP_TOKEN)"
            : "WHATSAPP_PHONE_NUMBER_ID"
        }`,
      },
      toPhone
    );
  }

  const to = normalizeRecipient(toPhone);

  if (to.length < 10) {
    return diagnostic(
      stage,
      {
        skipped: true,
        reason: "Recipient phone number is missing or invalid",
      },
      toPhone
    );
  }

  try {
    const response = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${phoneId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to,
          ...payload,
        }),
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const e = data.error || {};

      return diagnostic(
        stage,
        {
          error: true,
          ok: false,
          status: response.status,
          code: e.code,
          message: e.message || "Meta rejected the message",
          fbtraceId: e.fbtrace_id,
          details: e.error_data?.details,
        },
        toPhone
      );
    }

    return diagnostic(
      stage,
      {
        ok: true,
        messageId: data.messages?.[0]?.id || null,
        response: data,
      },
      toPhone
    );
  } catch (error) {
    return diagnostic(
      stage,
      {
        error: true,
        ok: false,
        message: error.message || "Network error calling Meta",
      },
      toPhone
    );
  }
}

// --------------------------------------------------
// TEXT MESSAGE
// --------------------------------------------------

export async function sendWhatsAppMessage(
  toPhone,
  message,
  stage = "text"
) {
  return postMessage(stage, toPhone, {
    type: "text",
    text: {
      body: message,
      preview_url: true,
    },
  });
}

// --------------------------------------------------
// TEMPLATE MESSAGE
// --------------------------------------------------

export async function sendWhatsAppTemplate(
  toPhone,
  templateName,
  parameters = [],
  stage = "template"
) {
  if (!templateName) {
    return diagnostic(
      stage,
      {
        skipped: true,
        reason: "No approved WhatsApp template configured",
      },
      toPhone
    );
  }

  return postMessage(stage, toPhone, {
    type: "template",
    template: {
      name: templateName,
      language: {
        code: process.env.WHATSAPP_TEMPLATE_LANGUAGE || "en",
      },
      components: parameters.length
        ? [
            {
              type: "body",
              parameters: parameters.map((value) => ({
                type: "text",
                text: String(value ?? "-").slice(0, 1024),
              })),
            },
          ]
        : [],
    },
  });
}

// --------------------------------------------------
// COMMON HELPERS
// --------------------------------------------------

const inr = (n) =>
  `₹${Number(n || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

const tripLabel = (b) =>
  b.tripType === "airport"
    ? b.airportDirection === "pickup"
      ? "Airport pickup"
      : "Airport drop"
    : b.tripType;

// --------------------------------------------------
// 1. BOOKING RECEIVED
// Template: Optional
// --------------------------------------------------

export async function sendBookingReceivedWhatsApp(booking) {
  const tat =
    booking.tripType === "outstation"
      ? "24 hours"
      : booking.tripType === "airport" &&
          booking.airportDirection === "pickup"
        ? "1 hour"
        : "3 hours";

  const template = process.env.WHATSAPP_TEMPLATE_BOOKING_RECEIVED;

  if (template) {
    return sendWhatsAppTemplate(
      booking.phone,
      template,
      [
        booking.name,
        booking.bookingCode,
        tripLabel(booking),
        tat,
      ],
      "booking-received"
    );
  }

  return sendWhatsAppMessage(
    booking.phone,
    `Hi ${booking.name}, we have received your ${tripLabel(
      booking
    )} booking (${booking.bookingCode}). Our team will confirm within ${tat}. Thank you for choosing Accord Tours & Travels.`,
    "booking-received"
  );
}

// --------------------------------------------------
// 2. BOOKING CONFIRMED
// Template: booking_confirmed
// Expected parameters: 5
//
// {{1}} Customer Name
// {{2}} Booking ID
// {{3}} Total Fare
// {{4}} Advance Amount
// {{5}} Payment URL
// --------------------------------------------------

export async function sendBookingConfirmedWhatsApp(booking) {
  if (!booking.advancePaymentLink) {
    return diagnostic(
      "booking-confirmed",
      {
        skipped: true,
        reason:
          "Advance payment link was not created. Check Razorpay credentials and booking estimated fare.",
      },
      booking.phone
    );
  }

  const totalFare = inr(
    booking.estimatedFare ?? booking.totalBillAmount
  );

  const advanceAmount = inr(booking.advanceAmount);
  const paymentLink = booking.advancePaymentLink;

  const template =
    process.env.WHATSAPP_TEMPLATE_BOOKING_CONFIRMED;

  if (template) {
    return sendWhatsAppTemplate(
      booking.phone,
      template,
      [
        booking.name,     // {{1}} Customer Name
        booking.bookingCode, // {{2}} Booking ID
        totalFare,        // {{3}} Total Fare
        advanceAmount,    // {{4}} Advance Amount
        paymentLink,      // {{5}} Payment URL
      ],
      "booking-confirmed"
    );
  }

  return sendWhatsAppMessage(
    booking.phone,
    `Hello ${booking.name}, your booking ${booking.bookingCode} is confirmed!

Total booking amount: ${totalFare}
Advance payment: ${advanceAmount}

Please complete your advance payment using this link:
${paymentLink}

Thank you for choosing Accord Tours & Travels.`,
    "booking-confirmed"
  );
}

// --------------------------------------------------
// 3. DRIVER ASSIGNED
// Template: driver_assigned
// Expected parameters: 6
//
// {{1}} Customer Name
// {{2}} Booking ID
// {{3}} Driver Name
// {{4}} Driver Phone
// {{5}} Vehicle
// {{6}} Registration
// --------------------------------------------------

export async function sendDriverDetailsWhatsApp(booking) {
  const d = booking.driver || {};

  const driverName = d.name || "-";
  const driverPhone = d.phone || "-";
  const vehicleName = d.vehicleName || "-";
  const vehicleNumber = d.vehicleNumber || "-";

  const template =
    process.env.WHATSAPP_TEMPLATE_DRIVER_ASSIGNED;

  if (template) {
    return sendWhatsAppTemplate(
      booking.phone,
      template,
      [
        booking.name,      // {{1}} Customer Name
        booking.bookingCode, // {{2}} Booking ID
        driverName,        // {{3}} Driver Name
        driverPhone,       // {{4}} Phone
        vehicleName,       // {{5}} Vehicle
        vehicleNumber,     // {{6}} Registration
      ],
      "driver-assigned"
    );
  }

  const pay = booking.advancePaidAt
    ? `Advance payment received: ${inr(booking.advanceAmount)}.`
    : booking.advancePaymentLink
      ? `Your advance payment link: ${booking.advancePaymentLink}`
      : "Our team will contact you regarding the advance payment.";

  return sendWhatsAppMessage(
    booking.phone,
    `Driver assigned for booking ${booking.bookingCode}.

Driver: ${driverName}
Driver phone: ${driverPhone}
Vehicle: ${vehicleName}
Vehicle number: ${vehicleNumber}

${pay}

Thank you — Accord Tours & Travels.`,
    "driver-assigned"
  );
}

// --------------------------------------------------
// 4. TRIP COMPLETED
// Template: trip_completed
// Expected parameters: 6
//
// {{1}} Customer Name
// {{2}} Booking ID
// {{3}} Total Fare
// {{4}} Advance Paid
// {{5}} Remaining Balance
// {{6}} Payment URL
// --------------------------------------------------

export async function sendTripCompletedWhatsApp(booking) {
  const totalFare = inr(
    booking.totalBillAmount ?? booking.estimatedFare
  );

  const advancePaid = inr(booking.advanceAmount);
  const balance = inr(booking.balanceAmount);

  const paymentUrl =
    booking.balancePaymentLink ||
    "Please contact Accord Tours & Travels for payment assistance.";

  const template =
    process.env.WHATSAPP_TEMPLATE_TRIP_COMPLETED;

  if (template) {
    return sendWhatsAppTemplate(
      booking.phone,
      template,
      [
        booking.name,       // {{1}} Customer Name
        booking.bookingCode, // {{2}} Booking ID
        totalFare,          // {{3}} Total Fare
        advancePaid,        // {{4}} Advance Paid
        balance,            // {{5}} Remaining Balance
        paymentUrl,         // {{6}} Payment URL
      ],
      "trip-completed"
    );
  }

  return sendWhatsAppMessage(
    booking.phone,
    `Hello ${booking.name},

Your trip ${booking.bookingCode} has been completed.

Total fare: ${totalFare}
Advance paid: ${advancePaid}
Remaining balance: ${balance}

Please complete your pending payment here:

${paymentUrl}

Thank you for travelling with Accord Tours & Travels!`,
    "trip-completed"
  );
}

// --------------------------------------------------
// 5. BOOKING STATUS NOTIFICATIONS
// --------------------------------------------------

export async function sendBookingStatusWhatsApp(
  booking,
  status
) {
  const normalizedStatus = String(status || "").toLowerCase();

  if (normalizedStatus === "confirmed") {
    return sendBookingConfirmedWhatsApp(booking);
  }

  if (normalizedStatus === "cancelled") {
    const template =
      process.env.WHATSAPP_TEMPLATE_BOOKING_CANCELLED;

    if (template) {
      return sendWhatsAppTemplate(
        booking.phone,
        template,
        [booking.name, booking.bookingCode],
        "booking-cancelled"
      );
    }

    return sendWhatsAppMessage(
      booking.phone,
      `Your booking ${booking.bookingCode} has been cancelled. Please contact Accord Tours & Travels if you need assistance.`,
      "booking-cancelled"
    );
  }

  if (
    normalizedStatus === "completed" ||
    normalizedStatus === "complete"
  ) {
    return sendTripCompletedWhatsApp(booking);
  }

  return {
    skipped: true,
    reason: "No WhatsApp notification for this status",
  };
}

// --------------------------------------------------
// 6. BALANCE DUE
// Existing separate balance-due notification preserved.
// --------------------------------------------------

export async function sendBalanceDueWhatsApp(
  booking,
  invoiceUrl = ""
) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "";

  const publicInvoiceUrl = /^https:\/\//i.test(invoiceUrl)
    ? invoiceUrl
    : /^https:\/\//i.test(siteUrl)
      ? `${siteUrl.replace(/\/$/, "")}/payment-invoice/${
          booking._id
        }?token=${booking.paymentReceiptToken}`
      : "Invoice will be shared separately";

  const template =
    process.env.WHATSAPP_TEMPLATE_BALANCE_DUE;

  if (template) {
    return sendWhatsAppTemplate(
      booking.phone,
      template,
      [
        booking.name,
        booking.bookingCode,
        inr(booking.estimatedFare),
        booking.fareBreakdown?.additionalChargesDescription ||
          "Additional trip charges",
        inr(booking.fareBreakdown?.additionalCharges || 0),
        inr(booking.totalBillAmount),
        inr(booking.advanceAmount),
        inr(booking.balanceAmount),
        booking.balancePaymentLink || "",
        publicInvoiceUrl,
      ],
      "balance-due"
    );
  }

  const extra = booking.fareBreakdown
    ?.additionalChargesDescription
    ? `\nAdditional charges: ${
        booking.fareBreakdown.additionalChargesDescription
      } (${inr(booking.fareBreakdown.additionalCharges)})`
    : "";

  return sendWhatsAppMessage(
    booking.phone,
    `Your trip ${booking.bookingCode} is completed.
Estimated fare: ${inr(booking.estimatedFare)}${extra}
Final bill: ${inr(booking.totalBillAmount)}
Advance paid: ${inr(booking.advanceAmount)}
Balance due: ${inr(booking.balanceAmount)}
Invoice: ${publicInvoiceUrl}

Please complete the remaining payment securely: ${
      booking.balancePaymentLink || "Contact our team"
    }

— Accord Tours & Travels`,
    "balance-due"
  );
}

// --------------------------------------------------
// 7. PAYMENT RECEIPT
// --------------------------------------------------

export async function sendPaymentReceiptWhatsApp(
  booking,
  stage,
  invoiceUrl
) {
  const amount =
    stage === "advance"
      ? booking.advanceAmount
      : booking.balanceAmount;

  const template =
    process.env.WHATSAPP_TEMPLATE_PAYMENT_RECEIVED;

  if (template) {
    return sendWhatsAppTemplate(
      booking.phone,
      template,
      [
        booking.name,
        booking.bookingCode,
        stage,
        inr(amount),
        invoiceUrl,
      ],
      "payment-receipt"
    );
  }

  return sendWhatsAppMessage(
    booking.phone,
    `Payment received for booking ${booking.bookingCode}.

Amount received: ${inr(amount)}.

Your ${stage} payment receipt / invoice is available here:
${invoiceUrl}

Thank you for travelling with Accord Tours & Travels.`,
    "payment-receipt"
  );
}

// --------------------------------------------------
// 8. WHATSAPP DOCUMENT
// --------------------------------------------------

export async function sendWhatsAppDocument(
  toPhone,
  documentUrl,
  filename,
  caption = ""
) {
  if (
    !documentUrl ||
    /localhost|127\.0\.0\.1/i.test(documentUrl)
  ) {
    return diagnostic(
      "document",
      {
        skipped: true,
        reason:
          "Document URL is not publicly reachable; use NEXT_PUBLIC_SITE_URL on a deployed HTTPS domain",
      },
      toPhone
    );
  }

  return postMessage("document", toPhone, {
    type: "document",
    document: {
      link: documentUrl,
      filename,
      caption,
    },
  });
}

// --------------------------------------------------
// 9. FEEDBACK MESSAGE
// --------------------------------------------------

export function feedbackWhatsAppText(booking, feedbackUrl) {
  return `Hi ${booking.name}, thanks for riding with Accord Tours & Travels! Could you rate your trip (${booking.bookingCode})? ${feedbackUrl}`;
}

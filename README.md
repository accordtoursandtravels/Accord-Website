# Accord Tours & Travels — Next.js + Tailwind CSS

This is the Next.js (App Router, latest version) + Tailwind CSS conversion of the
original Vite/React site. All pages are `.jsx` (JavaScript, not TypeScript).

## Structure
- `src/app/layout.js` — root layout, fonts, metadata
- `src/app/page.jsx` — Home page (`/`)
- `src/app/booking/page.jsx` — Booking page (`/booking`)
- `src/lib/constants.js` — shared data (fleet, services, testimonials, FAQs, cabs)
- `src/app/globals.css` — Tailwind + global styles/fonts

## Getting started
```bash
npm install
npm run dev
```
Open http://localhost:3000

## Build
```bash
npm run build
npm run start
```


### KYC retention cleanup
Booking Aadhaar images are stored as a private database buffer (not a public URL) and receive a deletion timestamp 30 days after the trip end date. Configure a daily cron request to `/api/cron/kyc-cleanup?secret=CRON_SECRET` using the existing `CRON_SECRET` environment variable. The endpoint deletes due files and clears their database path.

### Email testing and production switch

For initial testing with Gmail, use a dedicated Gmail account and a Google **App Password** (do not put the normal Gmail password here):

```env
MAIL_PROVIDER=gmail
GMAIL_USER=yourtestingaccount@gmail.com
GMAIL_APP_PASSWORD=your-16-character-app-password
MAIL_FROM="Accord Tours & Travels <yourtestingaccount@gmail.com>"
ADMIN_NOTIFICATION_EMAIL=yourtestingaccount@gmail.com
```

When moving to production, switch the provider and point Nodemailer at the domain mailbox SMTP server:

```env
MAIL_PROVIDER=smtp
SMTP_HOST=smtp.yourmailprovider.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=no-reply@accordtoursandtravels.com
SMTP_PASSWORD=your-mailbox-password
MAIL_FROM="Accord Tours & Travels <no-reply@accordtoursandtravels.com>"
```

No application-code change is required when switching providers; only the environment variables need to change.


## Booking operations, customer accounts and payments

### Required environment variables

Copy `.env.example` to `.env.local` (and configure the same values in your hosting provider):

- `JWT_SECRET`: long random secret for admin and customer sessions.
- `KYC_ENCRYPTION_KEY`: long, stable secret used to encrypt a registered customer's saved KYC image. Do not rotate it without a migration plan.
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`: Razorpay API credentials.
- `RAZORPAY_WEBHOOK_SECRET`: a separate secret configured on the Razorpay webhook.
- `NEXT_PUBLIC_SITE_URL`: canonical public site origin, e.g. `https://yourdomain.com`.
- `WHATSAPP_ACCESS_TOKEN` (preferred; `WHATSAPP_TOKEN` remains a backward-compatible alias), `WHATSAPP_PHONE_NUMBER_ID`: WhatsApp Cloud API credentials. `WHATSAPP_BUSINESS_ACCOUNT_ID` may be stored for account-level Meta operations, but is not used by the send-message endpoint; that endpoint requires the Phone Number ID. `WHATSAPP_GRAPH_VERSION` defaults to `v26.0` (the previous hard-coded v20.0 has passed its retirement date).
- `MAIL_PROVIDER` and SMTP/Gmail credentials: required for temporary-password email and invoice email.

### Razorpay webhook

Create a Razorpay webhook pointing to:

`https://YOUR_DOMAIN/api/payments/razorpay/webhook`

Subscribe to `payment_link.paid` and set the webhook secret to the same value as `RAZORPAY_WEBHOOK_SECRET`. Do not use the API key secret as the webhook secret. Test with Razorpay test-mode credentials before switching to live mode.

When an admin confirms a booking, the app creates a Razorpay Payment Link for 50% of the estimated fare and sends the confirmation message with that link. Driver assignment sends a separate driver-and-vehicle update. Completing the trip creates a final invoice and a balance payment link, then sends the balance-due WhatsApp message. Each send attempt logs a stage label, result, Meta error code/message and Facebook trace ID in the server terminal/Vercel function logs; access tokens and full phone numbers are never logged. The booking confirmation, driver update and balance-due messages use the respective approved templates when configured. The server verifies webhook signatures and only marks payments received after Razorpay confirms the payment-link event. Do not manually mark payments paid from the admin UI.

### WhatsApp templates

Meta generally requires an approved WhatsApp message template when the business initiates a conversation or the customer's 24-hour service window has expired. Create and approve the following utility templates in WhatsApp Manager, then set the corresponding environment variables. The temporary token generated in Meta API Setup is intended for short tests; for a live server, use a System User access token with the WhatsApp messaging permission and access to the correct WhatsApp Business Account/phone number. Template body placeholders must appear in this exact order:

- `accord_booking_received` (`WHATSAPP_TEMPLATE_BOOKING_RECEIVED`): `{{1}}` customer name, `{{2}}` booking code, `{{3}}` trip type, `{{4}}` confirmation TAT.
- `accord_booking_confirmed` (`WHATSAPP_TEMPLATE_BOOKING_CONFIRMED`): `{{1}}` customer name, `{{2}}` booking code, `{{3}}` 50% advance amount, `{{4}}` Razorpay payment URL.
- `accord_booking_cancelled` (`WHATSAPP_TEMPLATE_BOOKING_CANCELLED`): `{{1}}` customer name, `{{2}}` booking code.
- `accord_driver_assigned` (`WHATSAPP_TEMPLATE_DRIVER_ASSIGNED`): `{{1}}` customer name, `{{2}}` booking code, `{{3}}` driver name, `{{4}}` driver phone, `{{5}}` vehicle name, `{{6}}` vehicle number, `{{7}}` advance amount, `{{8}}` advance payment URL.
- `accord_balance_due` (`WHATSAPP_TEMPLATE_BALANCE_DUE`): `{{1}}` customer name, `{{2}}` booking code, `{{3}}` estimate, `{{4}}` additional-charge description, `{{5}}` additional-charge amount, `{{6}}` final bill, `{{7}}` advance paid, `{{8}}` balance due, `{{9}}` payment URL, `{{10}}` invoice PDF URL.
- `accord_payment_received` (`WHATSAPP_TEMPLATE_PAYMENT_RECEIVED`): `{{1}}` customer name, `{{2}}` booking code, `{{3}}` payment stage, `{{4}}` amount, `{{5}}` receipt URL.

If a template variable is unset, the application falls back to a free-form text message. Such a fallback may be rejected by Meta outside the 24-hour customer service window, so approved templates are required for dependable production delivery.

### Customer account flow

A customer can create an account from the booking success screen using their booking reference. Customer JWT sessions and the customer auth cookie expire after five minutes; the customer dashboard also signs out automatically after five minutes. The account password is bcrypt-hashed. The KYC image is copied from that booking and encrypted at rest using AES-256-GCM with `KYC_ENCRYPTION_KEY`; it is reused for later signed-in bookings. Customer password resets issue a temporary password by email and require the customer to change it at the next login.

### Admin security

`/admin/*` routes (except `/admin/login`) are guarded by the admin JWT cookie and redirect to the admin login when the cookie is absent or invalid. Admin APIs continue to enforce `requireAdmin()` independently.

### Operational notes

- Configure and test the WhatsApp templates, SMTP provider, Razorpay test keys, and webhook before production launch.
- Confirm the correct GST and invoice tax treatment with your accountant. The generated final invoice currently treats the admin-entered final bill as GST-inclusive at 5%.
- Customer KYC remains encrypted in the customer account until the account/KYC record is removed; this is intentionally different from the 30-day guest-booking cleanup policy. Ensure the privacy notice and retention policy reflect this.

import { SignJWT, jwtVerify } from "jose";
import crypto from "crypto";
import { cookies } from "next/headers";
const COOKIE = "accord_customer_token";
export function normalizeCustomerPhone(value) {
  let digits = String(value || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}
function key() {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is required");
  return new TextEncoder().encode(process.env.JWT_SECRET);
}
export async function signCustomerToken(payload) {
  return new SignJWT(payload).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("5m").sign(key());
}
export async function getCustomerSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try { return (await jwtVerify(token, key())).payload; } catch { return null; }
}
export async function setCustomerCookie(token) {
  const jar = await cookies();
  jar.set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 5 });
}
export async function clearCustomerCookie() {
  const jar = await cookies(); jar.delete(COOKIE);
}
export function encryptKyc(buffer) {
  const secret = crypto.createHash("sha256").update(process.env.KYC_ENCRYPTION_KEY || process.env.JWT_SECRET || "").digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", secret, iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  return { data: encrypted.toString("base64"), iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64") };
}
export function decryptKyc(customer) {
  if (!customer?.kycEncrypted || !customer?.kycIv || !customer?.kycTag) return null;
  const secret = crypto.createHash("sha256").update(process.env.KYC_ENCRYPTION_KEY || process.env.JWT_SECRET || "").digest();
  const decipher = crypto.createDecipheriv("aes-256-gcm", secret, Buffer.from(customer.kycIv, "base64"));
  decipher.setAuthTag(Buffer.from(customer.kycTag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(customer.kycEncrypted, "base64")), decipher.final()]);
}

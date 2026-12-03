import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

export async function proxy(request) {
  const path = request.nextUrl.pathname;
  if (!path.startsWith("/admin") || path === "/admin/login") return NextResponse.next();
  const token = request.cookies.get("accord_admin_token")?.value;
  if (!token || !process.env.JWT_SECRET) return NextResponse.redirect(new URL("/admin/login", request.url));
  try {
    await jwtVerify(token, new TextEncoder().encode(process.env.JWT_SECRET));
    return NextResponse.next();
  } catch {
    const response = NextResponse.redirect(new URL("/admin/login", request.url));
    response.cookies.delete("accord_admin_token");
    return response;
  }
}
export const config = { matcher: ["/admin/:path*"] };

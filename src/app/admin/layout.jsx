import AdminShell from "@/components/admin/AdminShell";
import { getAdminSession } from "@/lib/auth";
import { redirect } from "next/navigation";

export const metadata = { title: "Admin | Accord Tours & Travels" };

export default async function AdminLayout({ children }) {
  const session = await getAdminSession();
  // The login page is intentionally public; every other admin route is server-guarded.
  return <AdminShell authenticated={Boolean(session)}>{children}</AdminShell>;
}

import { requireRole } from "@/lib/auth";
import AdminClient from "./AdminClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function AdminPage() {
  await requireRole(["ADMIN"]);
  return <AdminClient />;
}

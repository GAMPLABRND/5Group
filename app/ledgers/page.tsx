import { requireRole } from "@/lib/auth";
import LedgersClient from "./LedgersClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function LedgersPage() {
  await requireRole(["ADMIN", "TESTER", "APPROVER"]);
  return <LedgersClient />;
}

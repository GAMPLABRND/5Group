import MsdsClient from "./MsdsClient";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function MsdsPage() {
  await requireRole(["ADMIN", "TESTER", "APPROVER"]);
  return <MsdsClient />;
}

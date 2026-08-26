import { requireRole } from "@/lib/auth";
import ApprovalsClient from "./ApprovalsClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function ApprovalsPage() {
  const session = await requireRole(["ADMIN", "TESTER", "APPROVER"]);
  return <ApprovalsClient userId={session.userId} userName={session.name} role={session.role} />;
}

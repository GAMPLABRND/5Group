import { requireRole } from "@/lib/auth";
import LabelsClient from "./LabelsClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function LabelsPage() {
  const session = await requireRole(["ADMIN", "TESTER", "APPROVER"]);
  return <LabelsClient role={session.role} />;
}

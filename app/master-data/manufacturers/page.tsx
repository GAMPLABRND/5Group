import MasterDataClient from "../MasterDataClient";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function ManufacturersPage() {
  const session = await requireRole(["ADMIN", "TESTER", "APPROVER"]);
  return <MasterDataClient canEdit={session.role === "ADMIN"} section="manufacturers" />;
}

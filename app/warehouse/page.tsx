import { requireRole } from "@/lib/auth";
import WarehouseClient from "./WarehouseClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function WarehousePage() {
  const session = await requireRole(["ADMIN", "TESTER", "APPROVER"]);
  return <WarehouseClient canMove={session.role === "TESTER"} />;
}


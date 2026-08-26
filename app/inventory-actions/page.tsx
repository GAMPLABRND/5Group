import { requireRole } from "@/lib/auth";
import InventoryActionsClient from "./InventoryActionsClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function InventoryActionsPage() {
  const session = await requireRole(["ADMIN", "TESTER", "APPROVER"]);
  return <InventoryActionsClient canRequest={session.role === "TESTER"} />;
}


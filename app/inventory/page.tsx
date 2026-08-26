import { requireRole } from "@/lib/auth";
import InventoryClient, { type InventoryFilters } from "./InventoryClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function InventoryPage({ searchParams }: { searchParams: Promise<Partial<InventoryFilters>> }) {
  await requireRole(["ADMIN", "TESTER", "APPROVER"]);
  return <InventoryClient initial={await searchParams} />;
}

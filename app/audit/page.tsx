import { requireRole } from "@/lib/auth";
import { queryAuditRows } from "@/app/api/audit/query";
import AuditExplorer from "./AuditExplorer";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; actor_id?: string; from_kst?: string; to_kst?: string; action?: string; management_number?: string }>;
}) {
  const session = await requireRole(["ADMIN", "TESTER", "APPROVER"]);
  const filters = await searchParams;
  const rows = await queryAuditRows(filters);
  return <AuditExplorer initial={filters} initialRows={rows} canReport={session.role === "ADMIN" || session.role === "APPROVER"} />;
}

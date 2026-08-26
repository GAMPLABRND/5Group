import { requireRole } from "@/lib/auth";
import { buildAlarmRows, filterAlarmRows } from "@/app/api/alarms/data";
import AlarmsClient from "./AlarmsClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function AlarmsPage({
  searchParams,
}: {
  searchParams: Promise<{ alert_type?: string; item_name?: string; management_no?: string; location?: string }>;
}) {
  await requireRole(["ADMIN", "TESTER", "APPROVER"]);
  const filters = await searchParams;
  const rows = filterAlarmRows(await buildAlarmRows(), filters);
  return <AlarmsClient initial={filters} initialRows={rows} />;
}

import { AuditPrintTable, PrintButton, PrintHeader } from "@/components/ui";
import { queryAuditRows, type AuditFilters } from "@/app/api/audit/query";
import { requireRole } from "@/lib/auth";
import { nowKST, todayKST, toKST } from "@/lib/kst";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function AuditReportPage({ searchParams }: { searchParams: Promise<AuditFilters> }) {
  const session = await requireRole(["ADMIN", "APPROVER"]);
  const filters = await searchParams;
  const rows = await queryAuditRows(filters);
  const displayRows = rows.map((row) => ({ ...row, timestamp_kst: toKST(row.timestamp_kst, true) }));
  const applied = Object.entries(filters).filter(([, value]) => value).map(([key, value]) => `${key}: ${value}`).join(", ") || "전체";

  return (
    <div>
      <div className="no-print mb-5 flex items-center justify-between gap-4">
        <div><h1 className="text-[24px] font-semibold text-ink">감사추적 보고서 미리보기</h1><p className="mt-1 text-sm text-muted">조회 조건이 적용된 {rows.length}건입니다.</p></div>
        <PrintButton auditEndpoint="/api/audit/print" auditPayload={{ filters, row_count: rows.length }} label="감사추적 보고서 인쇄" />
      </div>
      <section className="print-area print-landscape bg-white p-5 text-black">
        <PrintHeader title="감사추적 보고서" docNo={`RSMS-AUDIT-${todayKST()}`} printedBy={`${session.name} (${session.userId})`} printedAt={nowKST(true)} />
        <p className="mb-4 text-[11px] text-black">적용 조회 조건: {applied}</p>
        <AuditPrintTable rows={displayRows} />
      </section>
    </div>
  );
}

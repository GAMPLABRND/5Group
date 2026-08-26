import { NextRequest, NextResponse } from "next/server";
import { filtersFromSearch, queryAuditRows } from "@/app/api/audit/query";
import { csvDocument, downloadHeaders } from "@/app/api/export/csv";
import { logAudit, newId } from "@/lib/audit";
import { getApiSession } from "@/lib/auth";
import { nowKST, todayKST, toKST } from "@/lib/kst";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const session = await getApiSession(["ADMIN", "APPROVER"]);
  if (!session) return NextResponse.json({ error: "감사추적 보고서 내보내기 권한이 없습니다." }, { status: 403 });
  try {
    const filters = filtersFromSearch(request.nextUrl.searchParams);
    const rows = await queryAuditRows(filters);
    const exportId = newId();
    await logAudit({
      category: "DATA",
      actor: { id: session.userId, name: session.name, role: session.role },
      action: "DATA_EXPORT",
      target: `EXPORT:${exportId}|data_kind:audit`,
      before: {},
      after: { data_kind: "audit", format: "CSV_EXCEL_COMPATIBLE", row_count: rows.length, requester_id: session.userId, filters, generated_at: new Date().toISOString() },
    });
    const csv = csvDocument(
      [["보고서", "감사추적"], ["출력 일시", nowKST(true)], ["출력자", `${session.name} (${session.userId})`], ["조회 조건", JSON.stringify(filters)]],
      ["ID", "분류", "행위자 ID", "행위자명", "역할", "행위", "대상", "변경 전", "변경 후", "사유", "기록 일시"],
      rows.map((row) => [row.id, row.category, row.actor_id, row.actor_name, row.role, row.action, row.target, row.before_value, row.after_value, row.reason, toKST(row.timestamp_kst, true)]),
    );
    return new NextResponse(csv, { headers: downloadHeaders(`audit-report-${todayKST()}.csv`) });
  } catch (error) {
    return NextResponse.json(
      { error: `감사추적 내보내기에 실패했습니다. ${error instanceof Error ? error.message : "다시 시도해 주세요."}` },
      { status: 500 },
    );
  }
}

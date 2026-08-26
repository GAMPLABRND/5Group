import { NextRequest, NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { getApiSession } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const session = await getApiSession(["ADMIN", "APPROVER"]);
  if (!session) return NextResponse.json({ error: "감사추적 보고서 출력 권한이 없습니다." }, { status: 403 });
  try {
    const body = (await request.json().catch(() => ({}))) as { filters?: Record<string, unknown>; row_count?: number };
    await logAudit({
      category: "DATA",
      actor: { id: session.userId, name: session.name, role: session.role },
      action: "DATA_PRINT",
      target: "PRINT:AUDIT_REPORT",
      before: {},
      after: { print_title: "감사추적 보고서", filters: body.filters ?? {}, row_count: body.row_count ?? 0 },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: `출력 감사추적 기록에 실패했습니다. ${error instanceof Error ? error.message : "다시 시도해 주세요."}` },
      { status: 500 },
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { filtersFromSearch, queryAuditRows } from "@/app/api/audit/query";
import { logAudit } from "@/lib/audit";
import { getApiSession } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const session = await getApiSession(["ADMIN", "TESTER", "APPROVER"]);
  if (!session) return NextResponse.json({ error: "로그인이 필요하거나 접근 권한이 없습니다." }, { status: 401 });
  try {
    const rows = await queryAuditRows(filtersFromSearch(request.nextUrl.searchParams));
    return NextResponse.json({ rows, count: rows.length });
  } catch (error) {
    return NextResponse.json(
      { error: `감사추적 조회에 실패했습니다. ${error instanceof Error ? error.message : "다시 시도해 주세요."}` },
      { status: 500 },
    );
  }
}

async function denyMutation(request: NextRequest) {
  const session = await getApiSession(["ADMIN", "TESTER", "APPROVER"]);
  if (session) {
    await logAudit({
      category: "SECURITY",
      actor: { id: session.userId, name: session.name, role: session.role },
      action: "SEC_PERMISSION_DENIED",
      target: `ROUTE:${request.nextUrl.pathname}`,
      before: { method: request.method, actor_role: session.role },
      after: { permitted_methods: ["GET"] },
      reason: "audit_append_only",
    });
  }
  return NextResponse.json({ error: "감사추적은 수정하거나 삭제할 수 없습니다." }, { status: session ? 405 : 401 });
}

export const PATCH = denyMutation;
export const PUT = denyMutation;
export const DELETE = denyMutation;

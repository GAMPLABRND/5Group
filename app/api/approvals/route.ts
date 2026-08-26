import { NextResponse } from "next/server";
import { getApiSession } from "@/lib/auth";
import { loadWorkflowRows, toApprovalView } from "./_data";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const DENIED = "권한이 없는 화면 또는 기능에 접근을 시도하면 접근이 차단되고 안내 메시지가 표시된 후 메인 화면으로 이동한다.";

export async function GET(request: Request) {
  const session = await getApiSession(["ADMIN", "TESTER", "APPROVER"]);
  if (!session) return NextResponse.json({ error: DENIED }, { status: 403 });
  try {
    const url = new URL(request.url);
    const decision = url.searchParams.get("decision")?.trim().toUpperCase();
    const type = url.searchParams.get("request_type")?.trim().toUpperCase();
    const data = await loadWorkflowRows();
    const rows = data.approvals
      .filter((row) => session.role !== "TESTER" || row.requested_by === session.userId)
      .filter((row) => !decision || row.decision === decision)
      .filter((row) => !type || row.request_type === type)
      .map((row) => toApprovalView(row, data.lots, data.adjustments, data.disposals, data.signatures))
      .sort((a, b) => (b.requested_at || "").localeCompare(a.requested_at || ""));
    return NextResponse.json({ rows, can_decide: session.role === "APPROVER", viewer_role: session.role });
  } catch (error) {
    console.error("[approvals:get]", error);
    return NextResponse.json({ error: "승인요청 목록을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요." }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { getApiSession } from "@/lib/auth";
import { getLabelPayload } from "@/app/print/_data";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const DENIED = "권한이 없는 화면 또는 기능에 접근을 시도하면 접근이 차단되고 안내 메시지가 표시된 후 메인 화면으로 이동한다.";

export async function GET(_request: Request, context: { params: Promise<{ management_no: string }> }) {
  const session = await getApiSession(["ADMIN", "TESTER", "APPROVER"]);
  if (!session) return NextResponse.json({ error: DENIED }, { status: 403 });
  try {
    const { management_no } = await context.params;
    const label = await getLabelPayload(decodeURIComponent(management_no));
    return NextResponse.json({ label, can_print: session.role === "TESTER" });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "라벨 미리보기를 불러오지 못했습니다." }, { status: 409 });
  }
}

import { NextResponse } from "next/server";
import { getApiSession } from "@/lib/auth";
import { isOfficialLabelEligible, loadLotsWithCurrentStatus, toLabelPayload } from "@/app/print/_data";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const DENIED = "권한이 없는 화면 또는 기능에 접근을 시도하면 접근이 차단되고 안내 메시지가 표시된 후 메인 화면으로 이동한다.";

export async function GET() {
  const session = await getApiSession(["ADMIN", "TESTER", "APPROVER"]);
  if (!session) return NextResponse.json({ error: DENIED }, { status: 403 });
  try {
    const lots = await loadLotsWithCurrentStatus();
    return NextResponse.json({ rows: lots.filter(isOfficialLabelEligible).map(toLabelPayload), can_print: session.role === "TESTER" });
  } catch (error) {
    console.error("[labels:get]", error);
    return NextResponse.json({ error: "라벨 대상 목록을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요." }, { status: 500 });
  }
}

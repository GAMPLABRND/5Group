import { NextResponse } from "next/server";
import { getApiSession } from "@/lib/auth";
import { loadLotsWithCurrentStatus } from "@/app/print/_data";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const DENIED = "권한이 없는 화면 또는 기능에 접근을 시도하면 접근이 차단되고 안내 메시지가 표시된 후 메인 화면으로 이동한다.";

export async function GET(request: Request) {
  const session = await getApiSession(["ADMIN", "TESTER", "APPROVER"]);
  if (!session) return NextResponse.json({ error: DENIED }, { status: 403 });
  try {
    const type = new URL(request.url).searchParams.get("item_type")?.trim();
    const rows = (await loadLotsWithCurrentStatus())
      .filter((row) => !type || row.item_type === type)
      .sort((a, b) => b.management_no.localeCompare(a.management_no));
    return NextResponse.json({ rows });
  } catch (error) {
    console.error("[ledgers:list]", error);
    return NextResponse.json({ error: "관리대장 목록을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요." }, { status: 500 });
  }
}

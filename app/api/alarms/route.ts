import { NextRequest, NextResponse } from "next/server";
import { buildAlarmRows, filterAlarmRows } from "@/app/api/alarms/data";
import { getApiSession } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const session = await getApiSession(["ADMIN", "TESTER", "APPROVER"]);
  if (!session) return NextResponse.json({ error: "로그인이 필요하거나 접근 권한이 없습니다." }, { status: 401 });
  try {
    const search = request.nextUrl.searchParams;
    const rows = filterAlarmRows(await buildAlarmRows(), {
      alert_type: search.get("alert_type") ?? "",
      item_name: search.get("item_name") ?? "",
      management_no: search.get("management_no") ?? "",
      location: search.get("location") ?? "",
    });
    return NextResponse.json({ rows, count: rows.length, calculated_at: new Date().toISOString() });
  } catch (error) {
    return NextResponse.json(
      { error: `알람 조회에 실패했습니다. ${error instanceof Error ? error.message : "다시 시도해 주세요."}` },
      { status: 500 },
    );
  }
}

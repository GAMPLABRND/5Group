import { NextResponse } from "next/server";
import { buildDashboardData } from "@/app/api/dashboard/data";
import { getApiSession } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET() {
  const session = await getApiSession(["ADMIN", "TESTER", "APPROVER"]);
  if (!session) return NextResponse.json({ error: "로그인이 필요하거나 접근 권한이 없습니다." }, { status: 401 });
  try {
    return NextResponse.json(await buildDashboardData());
  } catch (error) {
    return NextResponse.json(
      { error: `대시보드 조회에 실패했습니다. ${error instanceof Error ? error.message : "다시 시도해 주세요."}` },
      { status: 500 },
    );
  }
}

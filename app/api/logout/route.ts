import { NextResponse } from "next/server";
import { clearSession, getSession } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

async function logout() {
  const session = await getSession();
  await clearSession("LOGOUT");
  if (session) {
    try {
      await logAudit({
        category: "SECURITY",
        actor: { id: session.userId, name: session.name, role: session.role },
        action: "SEC_LOGOUT",
        target: `USER:${session.userId}`,
        after: { logout_type: "manual" },
      });
    } catch (error) {
      console.error("[logout] 감사추적 기록 실패", error);
      return NextResponse.json({ error: "로그아웃 감사추적 기록에 실패했습니다. 세션은 종료되었습니다." }, { status: 500 });
    }
  }
  return new NextResponse(null, { status: 303, headers: { Location: "/login" } });
}

export async function POST() { return logout(); }
export async function GET() { return logout(); }

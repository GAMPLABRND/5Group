import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { nowISO } from "@/lib/kst";
import { getRows, updateRowById } from "@/lib/sheets";
import type { Session } from "@/types";

export function safeUser(row: Record<string, string>) {
  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    role: row.role,
    status: row.status,
    lock_state: row.lock_state,
    failed_login_count: row.failed_login_count,
    password_state: row.password_state,
    must_change_password: row.must_change_password,
    password_changed_at: row.password_changed_at,
    password_expires_at: row.password_expires_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function requireAdminApi(path: string): Promise<{ session: Session; response?: never } | { session?: never; response: NextResponse }> {
  const session = await getSession();
  if (!session) return { response: NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 }) };
  if (session.mustChangePassword) return { response: NextResponse.json({ error: "비밀번호를 먼저 변경해야 합니다." }, { status: 403 }) };
  if (session.role !== "ADMIN") {
    await logAudit({
      category: "SECURITY",
      actor: { id: session.userId, name: session.name, role: session.role },
      action: "SEC_PERMISSION_DENIED",
      target: `ROUTE:${path}`,
      before: { actor_role: session.role },
      after: { required_roles: ["ADMIN"] },
      reason: "role_not_authorized",
    });
    return { response: NextResponse.json({ error: "접근 권한이 없습니다. 메인 화면으로 이동합니다." }, { status: 403 }) };
  }
  return { session };
}

export async function invalidateUserSessions(userId: string, reason: string) {
  const sessions = await getRows("SESSIONS");
  const now = nowISO();
  await Promise.all(
    sessions
      .filter((row) => row.user_id === userId && !row.invalidated_at)
      .map((row) => updateRowById("SESSIONS", row.id, { invalidated_at: now, invalidated_reason: reason })),
  );
}

export function requiredReason(value: unknown) {
  const reason = String(value ?? "").trim();
  if (!reason) throw new Error("사유를 입력해야 합니다.");
  return reason;
}

export function apiError(error: unknown) {
  const message = error instanceof Error ? error.message : "처리 중 오류가 발생했습니다.";
  const status = "status" in Object(error) && typeof (error as { status?: unknown }).status === "number"
    ? Number((error as { status: number }).status)
    : error instanceof SyntaxError || /필요|입력|올바|중복|이미|잠금 상태|찾을 수/.test(message) ? 400 : 500;
  if (status >= 500) console.error("[admin] 요청 처리 실패", error);
  return NextResponse.json({ error: status >= 500 ? "저장에 실패했습니다. 저장 완료로 처리되지 않았습니다. 다시 시도해 주세요." : message }, { status });
}

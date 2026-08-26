import { NextResponse } from "next/server";
import { clearSession, createSession } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { nowISO } from "@/lib/kst";
import { getRows, updateRowById } from "@/lib/sheets";
import { isRole } from "@/types";
import { QA_FIXED_PASSWORD_MODE } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const REQUIRED_ENV = ["GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_PRIVATE_KEY", "GOOGLE_SHEET_ID"] as const;

function passwordExpired(user: Record<string, string>) {
  const expiresAt = Date.parse(user.password_expires_at || "");
  return user.password_state === "EXPIRED" || (Number.isFinite(expiresAt) && expiresAt <= Date.now());
}

async function loginFailure(input: {
  user?: Record<string, string>;
  result: "invalid_credentials" | "inactive_account" | "locked_account";
  beforeCount?: number;
  afterCount?: number;
}) {
  await logAudit({
    category: "SECURITY",
    actor: input.user
      ? { id: input.user.user_id, name: input.user.name, role: input.user.role }
      : { id: "UNKNOWN", name: "UNKNOWN", role: "" },
    action: "SEC_LOGIN_FAILURE",
    target: input.user ? `USER:${input.user.id}` : "USER:UNKNOWN",
    before: { failed_login_count: input.beforeCount ?? 0, result: input.result },
    after: { failed_login_count: input.afterCount ?? input.beforeCount ?? 0, result: input.result },
    reason: input.result,
  });
}

export async function POST(req: Request) {
  const missing = REQUIRED_ENV.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    return NextResponse.json({ error: "Google Sheets 연결 환경이 준비되지 않았습니다. 관리자에게 문의해 주세요." }, { status: 500 });
  }

  let body: { user_id?: unknown; password?: unknown };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 }); }
  const userId = String(body.user_id ?? "").trim();
  const password = String(body.password ?? "");
  if (!userId || !password) return NextResponse.json({ error: "아이디와 비밀번호를 입력하세요." }, { status: 400 });

  try {
    const users = await getRows("USERS");
    const user = users.find((row) => row.user_id === userId);
    if (!user) {
      await loginFailure({ result: "invalid_credentials" });
      return NextResponse.json({ error: "아이디 또는 비밀번호가 올바르지 않습니다." }, { status: 401 });
    }
    if (user.status !== "ACTIVE") {
      await loginFailure({ user, result: "inactive_account" });
      return NextResponse.json({ error: "비활성 계정입니다. 관리자에게 문의해 주세요." }, { status: 403 });
    }
    if (user.lock_state === "LOCKED") {
      await loginFailure({ user, result: "locked_account", beforeCount: 5, afterCount: 5 });
      return NextResponse.json({ error: "잠금된 계정입니다. 관리자에게 잠금 해제를 요청해 주세요." }, { status: 423 });
    }
    if (user.password !== password) {
      const beforeCount = Math.max(0, Number(user.failed_login_count || "0") || 0);
      const afterCount = Math.min(5, beforeCount + 1);
      const locked = afterCount >= 5;
      await updateRowById("USERS", user.id, {
        failed_login_count: afterCount,
        lock_state: locked ? "LOCKED" : "UNLOCKED",
        updated_at: nowISO(),
      });
      await loginFailure({ user, result: "invalid_credentials", beforeCount, afterCount });
      if (locked) {
        await logAudit({
          category: "SECURITY",
          actor: { id: user.user_id, name: user.name, role: user.role },
          action: "SEC_ACCOUNT_LOCKED",
          target: `USER:${user.id}`,
          before: { failed_login_count: beforeCount, lock_state: "UNLOCKED" },
          after: { failed_login_count: afterCount, lock_state: "LOCKED" },
          reason: "five_consecutive_login_failures",
        });
      }
      return NextResponse.json(
        { error: locked ? "로그인에 5회 연속 실패하여 계정이 잠금되었습니다." : `아이디 또는 비밀번호가 올바르지 않습니다. 연속 실패 ${afterCount}회입니다.` },
        { status: locked ? 423 : 401 },
      );
    }
    if (!isRole(user.role)) return NextResponse.json({ error: "계정 역할 설정이 올바르지 않습니다. 관리자에게 문의해 주세요." }, { status: 403 });

    const expired = !QA_FIXED_PASSWORD_MODE && passwordExpired(user);
    const now = nowISO();
    const requiresUserUpdate = user.failed_login_count !== "0" || user.lock_state !== "UNLOCKED" || (expired && user.password_state !== "EXPIRED");
    if (requiresUserUpdate) {
      await updateRowById("USERS", user.id, {
        failed_login_count: 0,
        lock_state: "UNLOCKED",
        ...(expired && user.password_state !== "EXPIRED" ? { password_state: "EXPIRED" } : {}),
        updated_at: now,
      });
    }
    if (expired && user.password_state !== "EXPIRED") {
      await logAudit({
        category: "SECURITY",
        actor: { id: user.user_id, name: user.name, role: user.role },
        action: "SEC_PASSWORD_EXPIRED",
        target: `USER:${user.id}`,
        before: { password_state: user.password_state },
        after: { password_state: "EXPIRED", password_expires_at: user.password_expires_at },
        reason: "password_validity_90_days_elapsed",
      });
    }

    await createSession({ user_id: user.user_id, role: user.role });
    try {
      await logAudit({
        category: "SECURITY",
        actor: { id: user.user_id, name: user.name, role: user.role },
        action: "SEC_LOGIN_SUCCESS",
        target: `USER:${user.id}`,
        after: { result: "success", role: user.role, session_issued_at: now },
      });
    } catch (error) {
      await clearSession("AUDIT_FAILURE");
      throw error;
    }

    const restricted = !QA_FIXED_PASSWORD_MODE && (user.must_change_password === "true" || user.password_state === "TEMPORARY" || expired);
    return NextResponse.json({ ok: true, user_id: user.user_id, name: user.name, role: user.role, redirect_to: restricted ? "/password?required=1" : "/" });
  } catch (error) {
    console.error("[login] 로그인 처리 실패", error);
    return NextResponse.json({ error: "로그인 처리에 실패했습니다. 완료로 처리되지 않았습니다. 다시 시도해 주세요." }, { status: 500 });
  }
}

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { appendRow, ensureTab, updateRowById } from "@/lib/sheets";
import { nowISO } from "@/lib/kst";
import { TAB_HEADERS } from "@/lib/schema";
import { isRole, type PasswordState, type Role, type Session } from "@/types";
import { logAudit, newId } from "@/lib/audit";
import { QA_FIXED_PASSWORD_MODE } from "@/lib/brand";
import { getAuthRows } from "@/lib/auth-sheets";

const COOKIE_NAME = "rsms_session";
const IDLE_LIMIT_MS = 15 * 60 * 1000;

function asBoolean(value: string | undefined) { return value === "true" || value === "TRUE" || value === "1"; }
function effectivePasswordState(user: Record<string, string>): PasswordState {
  if (QA_FIXED_PASSWORD_MODE) return "CURRENT";
  if (asBoolean(user.must_change_password) || user.password_state === "TEMPORARY") return "TEMPORARY";
  const expires = Date.parse(user.password_expires_at || "");
  if ((Number.isFinite(expires) && expires <= Date.now()) || user.password_state === "EXPIRED") return "EXPIRED";
  return "CURRENT";
}

export async function createSession(user: { user_id: string; role: Role }) {
  await ensureTab("SESSIONS", [...TAB_HEADERS.SESSIONS]);
  const id = newId();
  const now = nowISO();
  await appendRow("SESSIONS", { id, user_id: user.user_id, role: user.role, created_at: now, last_activity_at: now, invalidated_at: "", invalidated_reason: "" });
  const store = await cookies();
  store.set(COOKIE_NAME, id, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/" });
  return id;
}

export async function clearSession(reason = "LOGOUT") {
  const store = await cookies();
  const id = store.get(COOKIE_NAME)?.value;
  if (id) {
    try { await updateRowById("SESSIONS", id, { invalidated_at: nowISO(), invalidated_reason: reason }); }
    catch { /* 시드 전 또는 이미 정리된 세션은 쿠키 제거를 계속한다. */ }
  }
  store.delete(COOKIE_NAME);
}

const resolveSession = async (): Promise<Session | null> => {
  const store = await cookies();
  const id = store.get(COOKIE_NAME)?.value;
  if (!id) return null;
  const { sessions, users } = await getAuthRows();
  const sessionRow = sessions.find((row) => row.id === id && !row.invalidated_at);
  if (!sessionRow || !isRole(sessionRow.role)) return null;
  const user = users.find((row) => row.user_id === sessionRow.user_id);
  const lastActivity = Date.parse(sessionRow.last_activity_at || sessionRow.created_at || "");
  if (!Number.isFinite(lastActivity) || Date.now() - lastActivity > IDLE_LIMIT_MS) {
    const invalidatedAt = nowISO();
    await updateRowById("SESSIONS", id, { invalidated_at: invalidatedAt, invalidated_reason: "IDLE_TIMEOUT" });
    await logAudit({
      category: "SECURITY",
      actor: user
        ? { id: user.user_id, name: user.name, role: user.role }
        : { id: sessionRow.user_id, name: sessionRow.user_id, role: sessionRow.role },
      action: "SEC_AUTO_LOGOUT",
      target: `SESSION:${id}`,
      before: { last_activity_at: sessionRow.last_activity_at, invalidated_at: "" },
      after: { invalidated_at: invalidatedAt, invalidated_reason: "IDLE_TIMEOUT" },
      reason: "15_minute_inactivity",
    });
    return null;
  }
  if (!user || user.status !== "ACTIVE" || user.lock_state === "LOCKED" || !isRole(user.role) || user.role !== sessionRow.role) {
    await updateRowById("SESSIONS", id, { invalidated_at: nowISO(), invalidated_reason: "ACCOUNT_BLOCKED" });
    return null;
  }
  const passwordState = effectivePasswordState(user);
  if (passwordState === "EXPIRED" && user.password_state !== "EXPIRED") {
    const expiredAt = nowISO();
    await updateRowById("USERS", user.id, { password_state: "EXPIRED", updated_at: expiredAt });
    await logAudit({
      category: "SECURITY",
      actor: { id: user.user_id, name: user.name, role: user.role },
      action: "SEC_PASSWORD_EXPIRED",
      target: `USER:${user.id}`,
      before: { password_state: user.password_state, password_expires_at: user.password_expires_at },
      after: { password_state: "EXPIRED", password_expires_at: user.password_expires_at },
      reason: "password_validity_90_days_elapsed",
    });
  }
  if (Date.now() - lastActivity >= 60_000) await updateRowById("SESSIONS", id, { last_activity_at: nowISO() });
  return { sessionId: id, userId: user.user_id, name: user.name, role: user.role, passwordState, mustChangePassword: passwordState !== "CURRENT" };
};

export const getSession = cache(resolveSession);

export async function requireRole(roles: Role[]): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mustChangePassword) redirect("/password?required=1");
  if (!roles.includes(session.role)) redirect("/?denied=1");
  return session;
}

export async function getApiSession(roles?: Role[], options: { allowRestricted?: boolean } = {}): Promise<Session | null> {
  const session = await getSession();
  if (!session) return null;
  if (!options.allowRestricted && session.mustChangePassword) return null;
  if (roles && !roles.includes(session.role)) return null;
  return session;
}

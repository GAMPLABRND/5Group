import { NextResponse } from "next/server";
import { beginIdempotent, completeIdempotent } from "@/lib/idempotency";
import { logAudit } from "@/lib/audit";
import { nowISO } from "@/lib/kst";
import { getRows, updateRowById } from "@/lib/sheets";
import { apiError, invalidateUserSessions, requiredReason, requireAdminApi, safeUser } from "@/app/api/admin/_shared";
import { INITIAL_PASSWORD } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminApi("/api/admin/users/:id/reset-password");
  if (auth.response) return auth.response;
  try {
    const { id } = await context.params;
    const body = await req.json() as Record<string, unknown>;
    const reason = requiredReason(body.reason);
    const users = await getRows("USERS");
    const current = users.find((row) => row.id === id);
    if (!current) return NextResponse.json({ error: "계정을 찾을 수 없습니다." }, { status: 404 });
    const operation = await beginIdempotent({ key: String(body.request_id ?? ""), actorId: auth.session.userId, action: "SEC_PASSWORD_RESET", payload: { id, reason, qa_fixed_password: true } });
    if (operation.replayed) return NextResponse.json(operation.response);
    const updatedAt = nowISO();
    await updateRowById("USERS", id, { password: INITIAL_PASSWORD, password_state: "CURRENT", must_change_password: "false", password_changed_at: updatedAt, password_expires_at: "", failed_login_count: 0, lock_state: "UNLOCKED", updated_at: updatedAt });
    await invalidateUserSessions(current.user_id, "PASSWORD_RESET");
    await logAudit({ category: "SECURITY", actor: { id: auth.session.userId, name: auth.session.name, role: auth.session.role }, action: "SEC_PASSWORD_RESET", target: `USER:${id}`, before: { password_state: current.password_state, must_change_password: current.must_change_password }, after: { qa_fixed_password_assigned: true, password_state: "CURRENT", must_change_password: false }, reason });
    const response = { ok: true, user: safeUser({ ...current, password_state: "CURRENT", must_change_password: "false", password_changed_at: updatedAt, password_expires_at: "", failed_login_count: "0", lock_state: "UNLOCKED", updated_at: updatedAt }) };
    await completeIdempotent(operation.id, id, response);
    return NextResponse.json(response);
  } catch (error) { return apiError(error); }
}

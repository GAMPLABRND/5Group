import { NextResponse } from "next/server";
import { beginIdempotent, completeIdempotent } from "@/lib/idempotency";
import { logAudit } from "@/lib/audit";
import { nowISO } from "@/lib/kst";
import { getRows, updateRowById } from "@/lib/sheets";
import { isRole } from "@/types";
import { apiError, invalidateUserSessions, requiredReason, requireAdminApi, safeUser } from "@/app/api/admin/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminApi("/api/admin/users/:id");
  if (auth.response) return auth.response;
  try {
    const { id } = await context.params;
    const body = await req.json() as Record<string, unknown>;
    const users = await getRows("USERS");
    const current = users.find((row) => row.id === id);
    if (!current) return NextResponse.json({ error: "계정을 찾을 수 없습니다." }, { status: 404 });
    const name = body.name === undefined ? current.name : String(body.name).trim();
    const role = body.role === undefined ? current.role : String(body.role);
    const status = body.status === undefined ? current.status : String(body.status);
    if (!name) throw new Error("성명을 입력해야 합니다.");
    if (!isRole(role)) throw new Error("역할을 올바르게 선택해야 합니다.");
    if (!["ACTIVE", "INACTIVE"].includes(status)) throw new Error("계정 상태를 올바르게 선택해야 합니다.");
    const changed = name !== current.name || role !== current.role || status !== current.status;
    if (!changed) return NextResponse.json({ ok: true, user: safeUser(current) });
    const reason = requiredReason(body.reason);
    const payload = { id, name, role, status, reason };
    const operation = await beginIdempotent({ key: String(body.request_id ?? ""), actorId: auth.session.userId, action: "SEC_USER_UPDATED", payload });
    if (operation.replayed) return NextResponse.json(operation.response);

    const updatedAt = nowISO();
    await updateRowById("USERS", id, { name, role, status, updated_at: updatedAt });
    if (role !== current.role || status === "INACTIVE") await invalidateUserSessions(current.user_id, status === "INACTIVE" ? "ACCOUNT_INACTIVE" : "ROLE_CHANGED");
    const actor = { id: auth.session.userId, name: auth.session.name, role: auth.session.role };
    if (role !== current.role) await logAudit({ category: "SECURITY", actor, action: "SEC_ROLE_CHANGED", target: `USER:${id}`, before: { role: current.role }, after: { role }, reason });
    if (status !== current.status) await logAudit({ category: "SECURITY", actor, action: "SEC_USER_STATUS_CHANGED", target: `USER:${id}`, before: { status: current.status }, after: { status }, reason });
    if (name !== current.name) await logAudit({ category: "SECURITY", actor, action: "SEC_USER_PROFILE_UPDATED", target: `USER:${id}`, before: { name: current.name }, after: { name }, reason });
    const response = { ok: true, user: safeUser({ ...current, name, role, status, updated_at: updatedAt }) };
    await completeIdempotent(operation.id, id, response);
    return NextResponse.json(response);
  } catch (error) { return apiError(error); }
}

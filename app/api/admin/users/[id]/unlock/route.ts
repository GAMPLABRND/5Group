import { NextResponse } from "next/server";
import { beginIdempotent, completeIdempotent } from "@/lib/idempotency";
import { logAudit } from "@/lib/audit";
import { nowISO } from "@/lib/kst";
import { getRows, updateRowById } from "@/lib/sheets";
import { apiError, requiredReason, requireAdminApi, safeUser } from "@/app/api/admin/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminApi("/api/admin/users/:id/unlock");
  if (auth.response) return auth.response;
  try {
    const { id } = await context.params;
    const body = await req.json() as Record<string, unknown>;
    const reason = requiredReason(body.reason);
    const users = await getRows("USERS");
    const current = users.find((row) => row.id === id);
    if (!current) return NextResponse.json({ error: "계정을 찾을 수 없습니다." }, { status: 404 });
    if (current.lock_state !== "LOCKED") throw new Error("잠금 상태인 계정만 잠금 해제할 수 있습니다.");
    const operation = await beginIdempotent({ key: String(body.request_id ?? ""), actorId: auth.session.userId, action: "SEC_ACCOUNT_UNLOCKED", payload: { id, reason } });
    if (operation.replayed) return NextResponse.json(operation.response);
    const updatedAt = nowISO();
    await updateRowById("USERS", id, { lock_state: "UNLOCKED", failed_login_count: 0, updated_at: updatedAt });
    await logAudit({ category: "SECURITY", actor: { id: auth.session.userId, name: auth.session.name, role: auth.session.role }, action: "SEC_ACCOUNT_UNLOCKED", target: `USER:${id}`, before: { lock_state: current.lock_state, failed_login_count: current.failed_login_count }, after: { lock_state: "UNLOCKED", failed_login_count: 0 }, reason });
    const response = { ok: true, user: safeUser({ ...current, lock_state: "UNLOCKED", failed_login_count: "0", updated_at: updatedAt }) };
    await completeIdempotent(operation.id, id, response);
    return NextResponse.json(response);
  } catch (error) { return apiError(error); }
}

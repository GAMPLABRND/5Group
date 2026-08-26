import { NextResponse } from "next/server";
import { beginIdempotent, completeIdempotent } from "@/lib/idempotency";
import { logAudit, newId } from "@/lib/audit";
import { nowISO } from "@/lib/kst";
import { TAB_HEADERS } from "@/lib/schema";
import { appendRow, ensureTab, getRows } from "@/lib/sheets";
import { isRole } from "@/types";
import { apiError, requireAdminApi, safeUser } from "@/app/api/admin/_shared";
import { INITIAL_PASSWORD } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET() {
  const auth = await requireAdminApi("/api/admin/users");
  if (auth.response) return auth.response;
  try {
    const users = await getRows("USERS");
    return NextResponse.json({ users: users.map(safeUser) });
  } catch (error) { return apiError(error); }
}

export async function POST(req: Request) {
  const auth = await requireAdminApi("/api/admin/users");
  if (auth.response) return auth.response;
  try {
    const body = await req.json() as Record<string, unknown>;
    const userId = String(body.user_id ?? "").trim();
    const name = String(body.name ?? "").trim();
    const role = String(body.role ?? "");
    const status = String(body.status ?? "ACTIVE");
    if (!userId) throw new Error("사용자 ID를 입력해야 합니다.");
    if (!name) throw new Error("성명을 입력해야 합니다.");
    if (!isRole(role)) throw new Error("역할을 올바르게 선택해야 합니다.");
    if (!["ACTIVE", "INACTIVE"].includes(status)) throw new Error("계정 상태를 올바르게 선택해야 합니다.");

    const requestId = String(body.request_id ?? "");
    const payload = { user_id: userId, name, role, status, qa_fixed_password: true };
    const operation = await beginIdempotent({ key: requestId, actorId: auth.session.userId, action: "SEC_USER_CREATED", payload });
    if (operation.replayed) return NextResponse.json(operation.response);

    await ensureTab("USERS", [...TAB_HEADERS.USERS]);
    const users = await getRows("USERS");
    if (users.some((row) => row.user_id.toLowerCase() === userId.toLowerCase())) throw new Error("이미 사용 중인 사용자 ID입니다.");
    const now = nowISO();
    const row = {
      id: newId(), user_id: userId, name, password: INITIAL_PASSWORD, role, status,
      lock_state: "UNLOCKED", failed_login_count: "0", password_state: "CURRENT",
      must_change_password: "false", password_changed_at: now, password_expires_at: "",
      created_at: now, updated_at: now,
    };
    await appendRow("USERS", row);
    await logAudit({
      category: "SECURITY", actor: { id: auth.session.userId, name: auth.session.name, role: auth.session.role },
      action: "SEC_USER_CREATED", target: `USER:${row.id}`, before: {},
      after: { user_id: userId, name, role, status, qa_fixed_password_assigned: true, password_state: "CURRENT", must_change_password: false },
    });
    const response = { ok: true, user: safeUser(row) };
    await completeIdempotent(operation.id, row.id, response);
    return NextResponse.json(response, { status: 201 });
  } catch (error) { return apiError(error); }
}

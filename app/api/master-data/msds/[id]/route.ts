import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { beginIdempotent, completeIdempotent } from "@/lib/idempotency";
import { getRows, updateRowById } from "@/lib/sheets";
import { apiError, changedFields, msdsValues, reason, requireMasterApi } from "@/app/api/master-data/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireMasterApi("/api/master-data/msds/:id", true);
  if (auth.response) return auth.response;
  try {
    const { id } = await context.params;
    const body = await req.json() as Record<string, unknown>;
    const why = reason(body.change_reason);
    const [rows, items] = await Promise.all([getRows("MSDS"), getRows("ITEMS")]);
    const current = rows.find((row) => row.id === id);
    if (!current) return NextResponse.json({ error: "MSDS 기준정보를 찾을 수 없습니다." }, { status: 404 });
    const values = msdsValues({ ...current, ...body });
    if (!items.some((row) => row.id === values.item_id)) throw new Error("연결할 품목 기준정보를 찾을 수 없습니다.");
    const diff = changedFields(current, values);
    if (Object.keys(diff.after).length === 0) return NextResponse.json({ ok: true, msds: current });
    const operation = await beginIdempotent({ key: String(body.request_id ?? ""), actorId: auth.session.userId, action: "DATA_MASTER_UPDATED:MSDS", payload: { id, values, reason: why } });
    if (operation.replayed) return NextResponse.json(operation.response);
    await updateRowById("MSDS", id, values);
    const statusOnly = Object.keys(diff.after).length === 1 && "active_status" in diff.after;
    await logAudit({ category: "DATA", actor: { id: auth.session.userId, name: auth.session.name, role: auth.session.role }, action: statusOnly ? "DATA_MASTER_STATUS_CHANGED" : "DATA_MASTER_UPDATED", target: `MSDS:${id}`, before: diff.before, after: diff.after, reason: why });
    const response = { ok: true, msds: { ...current, ...values } };
    await completeIdempotent(operation.id, id, response);
    return NextResponse.json(response);
  } catch (error) { return apiError(error); }
}

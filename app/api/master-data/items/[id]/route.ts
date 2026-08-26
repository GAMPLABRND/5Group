import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { beginIdempotent, completeIdempotent } from "@/lib/idempotency";
import { nowISO } from "@/lib/kst";
import { getRows, updateRowById } from "@/lib/sheets";
import { ensureColumns } from "@/lib/sheet-columns";
import { TAB_HEADERS } from "@/lib/schema";
import { apiError, changedFields, reason, requireMasterApi, validateItem } from "@/app/api/master-data/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireMasterApi("/api/master-data/items/:id", true);
  if (auth.response) return auth.response;
  try {
    const { id } = await context.params;
    await ensureColumns("ITEMS", TAB_HEADERS.ITEMS);
    const body = await req.json() as Record<string, unknown>;
    const why = reason(body.change_reason);
    const rows = await getRows("ITEMS");
    const current = rows.find((row) => row.id === id);
    if (!current) return NextResponse.json({ error: "품목 기준정보를 찾을 수 없습니다." }, { status: 404 });
    const validated = validateItem({ ...current, ...body, item_type: current.item_type });
    const manufacturer = (await getRows("MANUFACTURERS")).find((row) => row.id === validated.manufacturer_id);
    if (!manufacturer || (validated.manufacturer_id !== current.manufacturer_id && manufacturer.active_status !== "ACTIVE")) throw new Error("활성 상태의 제조사를 선택해야 합니다.");
    const values = { ...validated, manufacturer_name: manufacturer.manufacturer_name };
    const diff = changedFields(current, values);
    if (Object.keys(diff.after).length === 0) return NextResponse.json({ ok: true, item: current });
    const operation = await beginIdempotent({ key: String(body.request_id ?? ""), actorId: auth.session.userId, action: "DATA_MASTER_UPDATED:ITEM", payload: { id, values, reason: why } });
    if (operation.replayed) return NextResponse.json(operation.response);
    const updatedAt = nowISO();
    await updateRowById("ITEMS", id, { ...values, updated_by: auth.session.userId, updated_at: updatedAt });
    const statusOnly = Object.keys(diff.after).length === 1 && "active_status" in diff.after;
    await logAudit({ category: "DATA", actor: { id: auth.session.userId, name: auth.session.name, role: auth.session.role }, action: statusOnly ? "DATA_MASTER_STATUS_CHANGED" : "DATA_MASTER_UPDATED", target: `ITEM:${id}`, before: diff.before, after: diff.after, reason: why });
    const response = { ok: true, item: { ...current, ...values, updated_by: auth.session.userId, updated_at: updatedAt } };
    await completeIdempotent(operation.id, id, response);
    return NextResponse.json(response);
  } catch (error) { return apiError(error); }
}

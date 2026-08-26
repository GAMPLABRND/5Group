import { NextResponse } from "next/server";
import { appendRow, updateRowById } from "@/lib/sheets";
import { newId, logAudit } from "@/lib/audit";
import { beginIdempotent, completeIdempotent, IdempotencyConflict } from "@/lib/idempotency";
import { deriveInventoryStatus, normalizeQuantity, subtractQuantity } from "@/lib/inventory";
import { nowISO } from "@/lib/kst";
import {
  ApiError, assertNoPending, errorResponse, findLot, readJson, rejectAutomaticFields, requestId, requireApiRole, text,
} from "@/app/api/lots/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ management_no: string }> }) {
  try {
    const session = await requireApiRole(["TESTER"]);
    const managementNo = decodeURIComponent((await params).management_no);
    const body = await readJson(request);
    rejectAutomaticFields(body, ["used_by", "used_by_name", "used_at", "pre_quantity", "post_quantity", "status", "invalid_reason", "invalidated_by", "invalidated_at"]);
    const key = requestId(body);
    const payload = { management_no: managementNo, quantity: text(body.quantity), use_description: text(body.use_description), uom: text(body.uom) };
    let operation;
    try { operation = await beginIdempotent({ key, actorId: session.userId, action: "USE_REGISTER", payload }); }
    catch (error) { if (error instanceof IdempotencyConflict) throw new ApiError(error.message, error.status); throw error; }
    if (operation.replayed) return NextResponse.json(operation.response);
    const { row } = await findLot(managementNo);
    assertNoPending(row);
    const state = deriveInventoryStatus(row);
    if (row.receipt_status !== "APPROVED") throw new ApiError("TESTER는 승인완료 상태이고 재고상태가 '개봉(Opened)'이며, 현재 재고가 0보다 크고 실제 사용가능기한이 경과하지 않은 Lot에 대해서만 사용등록을 수행할 수 있어야 한다.");
    if (state === "UNOPENED") throw new ApiError("미개봉(Unopened) 상태의 Lot은 사용등록을 수행할 수 없으며 먼저 개봉 처리를 완료하여야 한다.");
    if (state === "EXPIRED") throw new ApiError("실제 사용가능기한이 경과한 Lot은 사용등록 대상으로 선택할 수 없어야 한다.");
    if (["EXHAUSTED", "DISPOSED"].includes(state)) throw new ApiError("재고상태가 '소진(Exhausted)' 또는 '폐기(Disposed)'인 Lot은 사용등록을 수행할 수 없어야 한다.");
    if (state !== "OPENED" || Number(row.current_quantity) <= 0) throw new ApiError("TESTER는 승인완료 상태이고 재고상태가 '개봉(Opened)'이며, 현재 재고가 0보다 크고 실제 사용가능기한이 경과하지 않은 Lot에 대해서만 사용등록을 수행할 수 있어야 한다.");
    if (payload.uom && payload.uom !== row.uom) throw new ApiError("사용등록 시 UOM은 해당 Lot의 입고 UOM을 자동 적용하고 사용자가 변경할 수 없어야 하며 시스템은 서로 다른 UOM 간 자동 환산을 수행하지 않아야 한다.");
    if (!payload.use_description) throw new ApiError("사용내용을 입력해야 합니다.", 400, { use_description: "사용내용을 입력하세요." });
    let quantity: string;
    try { quantity = normalizeQuantity(payload.quantity, row.uom); }
    catch { throw new ApiError("사용수량은 0보다 큰 값만 입력할 수 있어야 한다.", 400, { quantity: "0보다 큰 올바른 수량을 입력하세요." }); }
    let postQuantity: string;
    try { postQuantity = subtractQuantity(row.current_quantity, quantity, row.uom); }
    catch { throw new ApiError("사용수량이 현재 재고수량을 초과하는 경우 사용등록을 저장할 수 없어야 한다.", 400, { quantity: "현재 재고 이하로 입력하세요." }); }
    const now = nowISO();
    const usage = { id: newId(), request_id: key, management_no: managementNo, quantity, uom: row.uom, use_description: payload.use_description, used_by: session.userId, used_by_name: session.name, used_at: now, pre_quantity: row.current_quantity, post_quantity: postQuantity, status: "VALID", invalid_reason: "", invalidated_by: "", invalidated_at: "" };
    const patch = { current_quantity: postQuantity, inventory_status: Number(postQuantity) === 0 ? "EXHAUSTED" : "OPENED", updated_by: session.userId, updated_at: now };
    await appendRow("USAGE", usage);
    await updateRowById("LOTS", row.id, patch);
    const after = { ...row, ...patch };
    await logAudit({ category: "DATA", actor: { id: session.userId, name: session.name, role: session.role }, action: "DATA_USAGE_REGISTERED", target: `USAGE:${usage.id}|management_number:${managementNo}`, before: { current_quantity: row.current_quantity }, after: { ...usage, current_quantity: postQuantity } });
    const response = { ok: true, lot: after, usage };
    await completeIdempotent(operation.id, usage.id, response);
    return NextResponse.json(response, { status: 201 });
  } catch (error) { return errorResponse(error); }
}


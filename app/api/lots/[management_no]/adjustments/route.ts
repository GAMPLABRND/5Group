import { NextResponse } from "next/server";
import { appendRow, updateRowById } from "@/lib/sheets";
import { newId, logAudit } from "@/lib/audit";
import { beginIdempotent, completeIdempotent, IdempotencyConflict } from "@/lib/idempotency";
import { deriveInventoryStatus, normalizeQuantity } from "@/lib/inventory";
import { nowISO } from "@/lib/kst";
import { ApiError, assertNoPending, errorResponse, findLot, readJson, requestId, requireApiRole, text } from "@/app/api/lots/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ management_no: string }> }) {
  try {
    const session = await requireApiRole(["TESTER"]);
    const managementNo = decodeURIComponent((await params).management_no);
    const body = await readJson(request);
    const key = requestId(body);
    const reason = text(body.adjustment_reason);
    const suppliedUom = text(body.uom);
    const adjustedInput = text(body.adjusted_quantity);
    const payload = { management_no: managementNo, adjusted_quantity: adjustedInput, adjustment_reason: reason, uom: suppliedUom };
    let operation;
    try { operation = await beginIdempotent({ key, actorId: session.userId, action: "ADJUSTMENT_REQUEST", payload }); }
    catch (error) { if (error instanceof IdempotencyConflict) throw new ApiError(error.message, error.status); throw error; }
    if (operation.replayed) return NextResponse.json(operation.response);
    const { row } = await findLot(managementNo);
    if (row.receipt_status !== "APPROVED" || deriveInventoryStatus(row) === "DISPOSED") throw new ApiError("TESTER는 승인완료 상태이며 폐기되지 않은 Lot에 대해 재고조정 요청을 등록할 수 있어야 한다.");
    assertNoPending(row);
    if (!reason) throw new ApiError("재고조정 요청에는 현재 재고수량을 시스템이 자동 표시하고, 조정 후 수량과 조정사유를 필수로 입력해야 한다.", 400, { adjustment_reason: "조정사유를 입력하세요." });
    if (suppliedUom && suppliedUom !== row.uom) throw new ApiError("조정 후 수량은 0 이상이어야 하며 해당 Lot의 UOM과 동일한 단위로만 입력할 수 있어야 한다.");
    let adjustedQuantity: string;
    try { adjustedQuantity = normalizeQuantity(adjustedInput, row.uom, true); }
    catch { throw new ApiError("조정 후 수량은 0 이상이어야 하며 해당 Lot의 UOM과 동일한 단위로만 입력할 수 있어야 한다.", 400, { adjusted_quantity: "0 이상이며 Lot UOM 형식에 맞게 입력하세요." }); }
    const now = nowISO();
    const adjustment = { id: newId(), request_id: key, management_no: managementNo, pre_quantity: row.current_quantity, adjusted_quantity: adjustedQuantity, uom: row.uom, adjustment_reason: reason, status: "PENDING", requested_by: session.userId, requested_by_name: session.name, requested_at: now, rejection_reason: "", decided_by: "", decided_by_name: "", decided_at: "", signature_id: "", post_quantity: "" };
    await appendRow("ADJUSTMENTS", adjustment);
    await updateRowById("LOTS", row.id, { pending_adjustment_id: adjustment.id, updated_by: session.userId, updated_at: now });
    await logAudit({ category: "DATA", actor: { id: session.userId, name: session.name, role: session.role }, action: "DATA_ADJUSTMENT_REQUESTED", target: `ADJUSTMENT:${adjustment.id}|management_number:${managementNo}`, before: { current_quantity: row.current_quantity }, after: adjustment, reason });
    const response = { ok: true, adjustment };
    await completeIdempotent(operation.id, adjustment.id, response);
    return NextResponse.json(response, { status: 201 });
  } catch (error) { return errorResponse(error); }
}


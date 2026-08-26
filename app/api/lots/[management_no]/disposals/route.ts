import { NextResponse } from "next/server";
import { appendRow, updateRowById } from "@/lib/sheets";
import { newId, logAudit } from "@/lib/audit";
import { beginIdempotent, completeIdempotent, IdempotencyConflict } from "@/lib/idempotency";
import { deriveInventoryStatus } from "@/lib/inventory";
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
    const reason = text(body.disposal_reason);
    const payload = { management_no: managementNo, disposal_reason: reason };
    let operation;
    try { operation = await beginIdempotent({ key, actorId: session.userId, action: "DISPOSAL_REQUEST", payload }); }
    catch (error) { if (error instanceof IdempotencyConflict) throw new ApiError(error.message, error.status); throw error; }
    if (operation.replayed) return NextResponse.json(operation.response);
    const { row } = await findLot(managementNo);
    const status = deriveInventoryStatus(row);
    if (row.receipt_status !== "APPROVED" || status === "DISPOSED") throw new ApiError("TESTER는 승인완료(Approved) 상태이며 폐기(Disposed) 상태가 아닌 Lot에 대해 폐기 요청을 등록할 수 있어야 한다.");
    assertNoPending(row);
    if (!reason) throw new ApiError("폐기 요청에는 현재 재고수량을 시스템이 자동 표시하고 폐기사유를 필수로 입력해야 하며, 폐기 요청이 승인대기 상태인 Lot은 승인 또는 반려가 완료될 때까지 개봉, 사용등록, 재고조정 및 추가 폐기요청을 수행할 수 없어야 한다.", 400, { disposal_reason: "폐기사유를 입력하세요." });
    const now = nowISO();
    const disposal = { id: newId(), request_id: key, management_no: managementNo, pre_quantity: row.current_quantity, disposal_reason: reason, pre_inventory_status: status, status: "PENDING", requested_by: session.userId, requested_by_name: session.name, requested_at: now, rejection_reason: "", decided_by: "", decided_by_name: "", decided_at: "", signature_id: "" };
    await appendRow("DISPOSALS", disposal);
    await updateRowById("LOTS", row.id, { pending_disposal_id: disposal.id, updated_by: session.userId, updated_at: now });
    await logAudit({ category: "DATA", actor: { id: session.userId, name: session.name, role: session.role }, action: "DATA_DISPOSAL_REQUESTED", target: `DISPOSAL:${disposal.id}|management_number:${managementNo}`, before: { inventory_status: status, current_quantity: row.current_quantity }, after: disposal, reason });
    const response = { ok: true, disposal };
    await completeIdempotent(operation.id, disposal.id, response);
    return NextResponse.json(response, { status: 201 });
  } catch (error) { return errorResponse(error); }
}

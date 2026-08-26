import { NextResponse } from "next/server";
import { appendRow, getRows, updateRowById } from "@/lib/sheets";
import { newId, logAudit } from "@/lib/audit";
import { beginIdempotent, completeIdempotent, IdempotencyConflict } from "@/lib/idempotency";
import { nowISO } from "@/lib/kst";
import {
  ACCESS_MESSAGE, ApiError, errorResponse, findLot, readJson, receiptContext, requestId, requireApiRole,
} from "@/app/api/lots/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ management_no: string }> }) {
  try {
    const session = await requireApiRole(["TESTER"]);
    const managementNo = decodeURIComponent((await params).management_no);
    const body = await readJson(request);
    const key = requestId(body);
    const { row } = await findLot(managementNo);
    if (row.created_by !== session.userId) throw new ApiError(ACCESS_MESSAGE, 403);
    if (row.receipt_status === "PENDING_APPROVAL") throw new ApiError("승인대기 상태의 기록은 TESTER가 수정하거나 삭제할 수 없어야 한다.");
    if (row.receipt_status === "APPROVED") throw new ApiError("승인 완료된 입고 기록은 직접 수정할 수 없어야 하며 반려 기록의 재요청 과정에서는 이전 요청 및 반려 이력이 유지되어야 한다.");
    if (!["DRAFT", "REJECTED"].includes(row.receipt_status)) throw new ApiError("승인요청할 수 없는 입고 기록 상태입니다.");
    const payload = { management_no: managementNo };
    let operation;
    try { operation = await beginIdempotent({ key, actorId: session.userId, action: "RECEIPT_SUBMIT", payload }); }
    catch (error) { if (error instanceof IdempotencyConflict) throw new ApiError(error.message, error.status); throw error; }
    if (operation.replayed) return NextResponse.json(operation.response);
    try {
      await receiptContext({ item_id: row.item_id, manufacturer_id: row.manufacturer_id, location_id: row.current_location_id, lot_no: row.lot_no, receipt_date: row.receipt_date, manufacturer_expiry_date: row.manufacturer_expiry_date, receipt_ea: row.receipt_ea || row.receipt_quantity, post_open_use_period_days: row.post_open_use_period_days });
    } catch {
      throw new ApiError("필수 입력값과 형식 검증이 모두 통과된 경우에만 TESTER가 승인요청을 수행할 수 있으며, 승인요청 시 기록 상태는 '승인대기(Pending Approval)'로 변경되고 요청자와 요청일시가 자동 기록되어야 한다.");
    }
    const approvals = await getRows("APPROVALS");
    const cycleNo = String(approvals.filter((approval) => approval.management_no === managementNo && approval.request_type === "RECEIPT").length + 1);
    const now = nowISO();
    const approval = { id: newId(), request_id: key, request_type: "RECEIPT", target_id: row.id, management_no: managementNo, cycle_no: cycleNo, requested_by: session.userId, requested_by_name: session.name, requested_at: now, decision: "PENDING", decision_reason: "", decision_by: "", decision_by_name: "", decision_at: "", signature_id: "" };
    await appendRow("APPROVALS", approval);
    const patch = { receipt_status: "PENDING_APPROVAL", approval_requested_by: session.userId, approval_requested_at: now, updated_by: session.userId, updated_at: now, rejection_reason: "" };
    await updateRowById("LOTS", row.id, patch);
    const after = { ...row, ...patch };
    await logAudit({ category: "DATA", actor: { id: session.userId, name: session.name, role: session.role }, action: "DATA_RECEIPT_APPROVAL_REQUESTED", target: `LOT:${row.id}|management_number:${managementNo}`, before: row, after: { ...after, cycle_no: cycleNo } });
    const response = { ok: true, receipt: after, approval };
    await completeIdempotent(operation.id, approval.id, response);
    return NextResponse.json(response);
  } catch (error) { return errorResponse(error); }
}

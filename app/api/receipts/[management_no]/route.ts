import { NextResponse } from "next/server";
import { updateRowById } from "@/lib/sheets";
import { logAudit } from "@/lib/audit";
import { beginIdempotent, completeIdempotent, IdempotencyConflict } from "@/lib/idempotency";
import { nowISO } from "@/lib/kst";
import {
  ACCESS_MESSAGE, ApiError, errorResponse, findLot, readJson, receiptContext, rejectAutomaticFields,
  requestId, requireApiRole, text,
} from "@/app/api/lots/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: { params: Promise<{ management_no: string }> }) {
  try {
    const session = await requireApiRole(["TESTER"]);
    const managementNo = decodeURIComponent((await params).management_no);
    const body = await readJson(request);
    rejectAutomaticFields(body, ["id", "management_no", "item_code", "item_type", "detail_category", "item_name", "manufacturer_id", "manufacturer_name", "receipt_quantity", "base_quantity", "uom", "storage_condition", "storage_condition_detail", "receipt_status", "created_by", "created_by_name", "created_at", "updated_by", "updated_at", "current_quantity", "inventory_status", "actual_usable_expiry_date"]);
    const key = requestId(body);
    const { row } = await findLot(managementNo);
    if (row.created_by !== session.userId) throw new ApiError(ACCESS_MESSAGE, 403);
    if (row.receipt_status === "PENDING_APPROVAL") throw new ApiError("승인대기 상태의 기록은 TESTER가 수정하거나 삭제할 수 없어야 한다.");
    if (row.receipt_status === "APPROVED") throw new ApiError("승인 완료된 입고 기록은 직접 수정할 수 없어야 하며 반려 기록의 재요청 과정에서는 이전 요청 및 반려 이력이 유지되어야 한다.");
    if (!['DRAFT', 'REJECTED'].includes(row.receipt_status)) throw new ApiError("입고 기록 상태를 확인할 수 없습니다.");
    const correctionReason = text(body.correction_reason);
    if (row.receipt_status === "REJECTED" && !correctionReason) throw new ApiError("반려 기록 수정사유를 입력해야 합니다.");
    const payload = { management_no: managementNo, ...body, request_id: undefined };
    let operation;
    try { operation = await beginIdempotent({ key, actorId: session.userId, action: "RECEIPT_UPDATE", payload }); }
    catch (error) { if (error instanceof IdempotencyConflict) throw new ApiError(error.message, error.status); throw error; }
    if (operation.replayed) return NextResponse.json(operation.response);
    const { input, item, manufacturer, location } = await receiptContext(body);
    if (item.item_type !== row.item_type || input.receipt_date.replaceAll("-", "") !== managementNo.split("-")[1]) {
      throw new ApiError("관리번호는 시스템 내에서 중복될 수 없으며 생성 후 사용자가 수정할 수 없어야 한다.");
    }
    const patch = {
      item_id: item.id, item_code: item.item_code, item_type: item.item_type, detail_category: item.detail_category, item_name: item.item_name,
      manufacturer_id: manufacturer.id, manufacturer_name: manufacturer.manufacturer_name, lot_no: input.lot_no,
      receipt_date: input.receipt_date, manufacturer_expiry_date: input.manufacturer_expiry_date, receipt_quantity: input.receipt_quantity,
      receipt_ea: input.receipt_ea, base_quantity: input.base_quantity,
      uom: item.base_uom, storage_condition: item.storage_condition, storage_condition_detail: item.storage_condition_detail,
      post_open_use_period_days: input.post_open_use_period_days, receipt_status: "DRAFT", updated_by: session.userId, updated_at: nowISO(),
      actual_usable_expiry_date: input.manufacturer_expiry_date, current_location_id: location.id, current_location_path: location.display_path,
    };
    await updateRowById("LOTS", row.id, patch);
    const after = { ...row, ...patch };
    await logAudit({ category: "DATA", actor: { id: session.userId, name: session.name, role: session.role }, action: "DATA_RECEIPT_SAVED", target: `LOT:${row.id}|management_number:${managementNo}`, before: row, after, reason: correctionReason });
    const response = { ok: true, receipt: after };
    await completeIdempotent(operation.id, row.id, response);
    return NextResponse.json(response);
  } catch (error) { return errorResponse(error); }
}

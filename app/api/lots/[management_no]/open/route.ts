import { NextResponse } from "next/server";
import { appendRow, getRows, updateRowById } from "@/lib/sheets";
import { newId, logAudit } from "@/lib/audit";
import { beginIdempotent, completeIdempotent, IdempotencyConflict } from "@/lib/idempotency";
import { actualUsableExpiry, deriveInventoryStatus, postOpenExpiry } from "@/lib/inventory";
import { nowISO, todayKST } from "@/lib/kst";
import {
  ApiError, assertNoPending, errorResponse, findLot, readJson, rejectAutomaticFields, requestId, requireApiRole,
} from "@/app/api/lots/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ management_no: string }> }) {
  try {
    const session = await requireApiRole(["TESTER"]);
    const managementNo = decodeURIComponent((await params).management_no);
    const body = await readJson(request);
    rejectAutomaticFields(body, ["opened_at", "opened_by", "opened_by_name", "inventory_status", "post_open_expiry_date", "actual_usable_expiry_date"]);
    const key = requestId(body);
    const payload = { management_no: managementNo };
    let operation;
    try { operation = await beginIdempotent({ key, actorId: session.userId, action: "LOT_OPEN", payload }); }
    catch (error) { if (error instanceof IdempotencyConflict) throw new ApiError(error.message, error.status); throw error; }
    if (operation.replayed) return NextResponse.json(operation.response);
    const [{ row, rows }, openings, items] = await Promise.all([findLot(managementNo), getRows("OPENINGS"), getRows("ITEMS")]);
    assertNoPending(row);
    const state = deriveInventoryStatus(row);
    if (row.receipt_status !== "APPROVED" || Number(row.current_quantity) <= 0 || state === "EXPIRED" || state === "DISPOSED" || state !== "UNOPENED") {
      throw new ApiError("승인완료 상태이며 현재 재고가 0보다 크고 만료 또는 폐기되지 않은 '미개봉(Unopened)' 상태의 Lot만 개봉 처리 대상으로 선택할 수 있어야 한다.");
    }
    if (row.opened_at || openings.some((opening) => opening.management_no === managementNo)) {
      throw new ApiError("이미 개봉된 Lot에는 동일한 개봉 처리를 다시 수행할 수 없어야 한다.");
    }
    const item = items.find((candidate) => candidate.id === row.item_id);
    if (item?.maximum_opened_quantity) {
      const openedTotal = rows.filter((candidate) => candidate.item_id === row.item_id && candidate.management_no !== managementNo && candidate.opened_at && Number(candidate.current_quantity) > 0 && !["DISPOSED", "EXPIRED"].includes(deriveInventoryStatus(candidate))).reduce((sum, candidate) => sum + Number(candidate.current_quantity), 0);
      if (openedTotal + Number(row.current_quantity) > Number(item.maximum_opened_quantity)) {
        throw new ApiError("동일 품목의 총 개봉 수량을 관리자가 설정하여 통제가 가능해야한다.");
      }
    }
    const now = nowISO();
    const openedExpiry = postOpenExpiry(todayKST(now), Number(row.post_open_use_period_days));
    const actualExpiry = actualUsableExpiry(row.manufacturer_expiry_date, openedExpiry);
    const opening = { id: newId(), request_id: key, management_no: managementNo, opened_at: now, opened_by: session.userId, opened_by_name: session.name, prior_status: state, resulting_status: "OPENED", post_open_expiry_date: openedExpiry, actual_usable_expiry_date: actualExpiry };
    const patch = { opened_at: now, opened_by: session.userId, opened_by_name: session.name, post_open_expiry_date: openedExpiry, actual_usable_expiry_date: actualExpiry, inventory_status: "OPENED", updated_by: session.userId, updated_at: now };
    await appendRow("OPENINGS", opening);
    await updateRowById("LOTS", row.id, patch);
    const after = { ...row, ...patch };
    await logAudit({ category: "DATA", actor: { id: session.userId, name: session.name, role: session.role }, action: "DATA_LOT_OPENED", target: `LOT:${row.id}|management_number:${managementNo}`, before: row, after });
    const response = { ok: true, lot: after, opening };
    await completeIdempotent(operation.id, opening.id, response);
    return NextResponse.json(response);
  } catch (error) { return errorResponse(error); }
}


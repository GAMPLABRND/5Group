import { NextResponse } from "next/server";
import { appendRow, getRows } from "@/lib/sheets";
import { newId, logAudit } from "@/lib/audit";
import { beginIdempotent, completeIdempotent, IdempotencyConflict } from "@/lib/idempotency";
import { nowISO } from "@/lib/kst";
import {
  ApiError, ensureD2Tabs, errorResponse, nextManagementNo, readJson, receiptContext,
  rejectAutomaticFields, requestId, requireApiRole,
} from "@/app/api/lots/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET() {
  try {
    const session = await requireApiRole(["TESTER"]);
    const [lots, items, manufacturers, locations] = await Promise.all([
      getRows("LOTS"), getRows("ITEMS"), getRows("MANUFACTURERS"), getRows("LOCATIONS"),
    ]);
    const normalizedItems: Record<string, string>[] = items.map((row) => ({ ...row, base_quantity: row.base_quantity || "1" }));
    const receipts: Record<string, string>[] = lots.filter((row) => row.created_by === session.userId).map((row) => {
      const baseQuantity = row.base_quantity || "1";
      const derivedEa = Number(row.receipt_quantity) / Number(baseQuantity);
      return { ...row, base_quantity: baseQuantity, receipt_ea: row.receipt_ea || (Number.isInteger(derivedEa) ? String(derivedEa) : "") } as Record<string, string>;
    }).sort((a: Record<string, string>, b: Record<string, string>) => b.updated_at.localeCompare(a.updated_at));
    const activeManufacturerIds = new Set(manufacturers.filter((row) => row.active_status === "ACTIVE").map((row) => row.id));
    return NextResponse.json({
      receipts,
      options: {
        items: normalizedItems.filter((row) => row.active_status === "ACTIVE" && activeManufacturerIds.has(row.manufacturer_id)),
        locations: locations.filter((row) => row.active_status === "ACTIVE"),
      },
    });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const session = await requireApiRole(["TESTER"]);
    const body = await readJson(request);
    rejectAutomaticFields(body, ["id", "management_no", "item_code", "item_type", "detail_category", "item_name", "manufacturer_id", "manufacturer_name", "receipt_quantity", "base_quantity", "uom", "storage_condition", "storage_condition_detail", "receipt_status", "created_by", "created_by_name", "created_at", "updated_by", "updated_at", "current_quantity", "inventory_status", "actual_usable_expiry_date"]);
    const key = requestId(body);
    const payload = { ...body, request_id: undefined };
    let operation;
    try { operation = await beginIdempotent({ key, actorId: session.userId, action: "RECEIPT_CREATE", payload }); }
    catch (error) { if (error instanceof IdempotencyConflict) throw new ApiError(error.message, error.status); throw error; }
    if (operation.replayed) return NextResponse.json(operation.response);

    await ensureD2Tabs();
    const [{ input, item, manufacturer, location }, lots] = await Promise.all([receiptContext(body), getRows("LOTS")]);
    const managementNo = nextManagementNo(lots, item.item_type, input.receipt_date);
    if (lots.some((row) => row.management_no === managementNo)) {
      throw new ApiError("관리번호는 시스템 내에서 중복될 수 없으며 생성 후 사용자가 수정할 수 없어야 한다.", 409);
    }
    const now = nowISO();
    const row = {
      id: newId(), request_id: key, management_no: managementNo,
      item_id: item.id, item_code: item.item_code, item_type: item.item_type, detail_category: item.detail_category, item_name: item.item_name,
      manufacturer_id: manufacturer.id, manufacturer_name: manufacturer.manufacturer_name, lot_no: input.lot_no,
      receipt_date: input.receipt_date, manufacturer_expiry_date: input.manufacturer_expiry_date, receipt_quantity: input.receipt_quantity,
      receipt_ea: input.receipt_ea, base_quantity: input.base_quantity,
      uom: item.base_uom, storage_condition: item.storage_condition, storage_condition_detail: item.storage_condition_detail,
      post_open_use_period_days: input.post_open_use_period_days, receipt_status: "DRAFT", approval_requested_by: "", approval_requested_at: "",
      created_by: session.userId, created_by_name: session.name, created_at: now, updated_by: session.userId, updated_at: now,
      current_quantity: "", inventory_status: "", opened_at: "", opened_by: "", opened_by_name: "", post_open_expiry_date: "",
      actual_usable_expiry_date: input.manufacturer_expiry_date, current_location_id: location.id, current_location_path: location.display_path,
      pending_adjustment_id: "", pending_disposal_id: "", rejection_reason: "",
    };
    await appendRow("LOTS", row);
    await logAudit({ category: "DATA", actor: { id: session.userId, name: session.name, role: session.role }, action: "DATA_RECEIPT_SAVED", target: `LOT:${row.id}|management_number:${managementNo}`, before: {}, after: row });
    const response = { ok: true, receipt: row };
    await completeIdempotent(operation.id, row.id, response);
    return NextResponse.json(response, { status: 201 });
  } catch (error) { return errorResponse(error); }
}

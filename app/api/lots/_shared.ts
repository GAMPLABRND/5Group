import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ensureTab, getRows } from "@/lib/sheets";
import { TAB_HEADERS } from "@/lib/schema";
import { ensureColumns } from "@/lib/sheet-columns";
import { deriveInventoryStatus, multiplyQuantity, normalizeQuantity } from "@/lib/inventory";
import { todayKST } from "@/lib/kst";
import type { Role, Session } from "@/types";

export const ACCESS_MESSAGE = "권한이 없는 화면 또는 기능에 접근을 시도하면 접근이 차단되고 안내 메시지가 표시된 후 메인 화면으로 이동한다.";
export const DELETE_MESSAGE = "저장된 입고, 승인, 반려, 개봉, 사용, 재고조정 및 폐기 기록은 사용자가 물리적으로 삭제할 수 없어야 한다.";
export const AUTO_FIELD_MESSAGE = "시스템이 자동 기록하는 사용자 ID와 생성 및 처리 일시는 사용자가 임의로 수정할 수 없어야 한다.";
export const SAVE_FAILURE_MESSAGE = "저장에 실패했습니다. 저장 완료로 처리되지 않았습니다. 다시 시도해 주세요.";

export class ApiError extends Error {
  constructor(message: string, public status = 400, public fields?: Record<string, string>) {
    super(message);
  }
}

export function errorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message, fields: error.fields }, { status: error.status });
  }
  console.error("[lots] request failed", error);
  const message = error instanceof Error ? error.message : String(error);
  return NextResponse.json({ error: `${SAVE_FAILURE_MESSAGE} (${message})` }, { status: 500 });
}

export async function requireApiRole(roles: Role[]): Promise<Session> {
  const session = await getSession();
  if (!session) throw new ApiError(ACCESS_MESSAGE, 401);
  if (session.mustChangePassword || !roles.includes(session.role)) throw new ApiError(ACCESS_MESSAGE, 403);
  return session;
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const value = await request.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw new ApiError("요청 형식이 올바르지 않습니다.");
  }
}

export function text(value: unknown) { return String(value ?? "").trim(); }

export function requestId(body: Record<string, unknown>) {
  const value = text(body.request_id);
  if (!value) throw new ApiError("request_id가 필요합니다.");
  return value;
}

export function rejectAutomaticFields(body: Record<string, unknown>, fields: string[]) {
  if (fields.some((field) => Object.prototype.hasOwnProperty.call(body, field))) {
    throw new ApiError(AUTO_FIELD_MESSAGE);
  }
}

export async function ensureD2Tabs() {
  const names = ["LOTS", "APPROVALS", "OPENINGS", "USAGE", "ADJUSTMENTS", "DISPOSALS", "LOCATION_MOVES"] as const;
  await Promise.all(names.map((name) => ensureTab(name, [...TAB_HEADERS[name]])));
  await ensureColumns("LOTS", TAB_HEADERS.LOTS);
}

export type ReceiptInput = {
  item_id: string;
  location_id: string;
  lot_no: string;
  receipt_date: string;
  manufacturer_expiry_date: string;
  receipt_ea: string;
  post_open_use_period_days: string;
};

export async function receiptContext(body: Record<string, unknown>) {
  const input: ReceiptInput = {
    item_id: text(body.item_id),
    location_id: text(body.location_id),
    lot_no: text(body.lot_no),
    receipt_date: text(body.receipt_date),
    manufacturer_expiry_date: text(body.manufacturer_expiry_date),
    receipt_ea: text(body.receipt_ea),
    post_open_use_period_days: text(body.post_open_use_period_days),
  };
  const [items, manufacturers, locations] = await Promise.all([
    getRows("ITEMS"), getRows("MANUFACTURERS"), getRows("LOCATIONS"),
  ]);
  const item = items.find((row) => row.id === input.item_id);
  const manufacturer = manufacturers.find((row) => row.id === item?.manufacturer_id);
  const location = locations.find((row) => row.id === input.location_id);
  if (!item || !manufacturer || !location || item.active_status !== "ACTIVE" || manufacturer.active_status !== "ACTIVE" || location.active_status !== "ACTIVE") {
    throw new ApiError("활성 상태이며 제조사가 지정된 품목과 활성 보관위치만 신규 입고에 사용할 수 있습니다. 품목 기준정보의 제조사를 확인해 주세요.");
  }
  if (!input.lot_no) throw new ApiError("Lot No.는 필수 입력 항목입니다.", 400, { lot_no: "Lot No.를 입력하세요." });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.receipt_date) || input.receipt_date > todayKST()) {
    throw new ApiError("입고일은 필수 입력 항목이며 현재 날짜보다 미래 날짜를 입력할 수 없어야 한다.", 400, { receipt_date: "현재 KST 날짜 이하로 입력하세요." });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.manufacturer_expiry_date) || input.manufacturer_expiry_date < input.receipt_date) {
    throw new ApiError("제조사 유효기간은 필수 입력 항목이며 입고일보다 이전 날짜를 입력할 수 없어야 한다.", 400, { manufacturer_expiry_date: "입고일 이후 날짜를 입력하세요." });
  }
  let receiptEa: string;
  let quantity: string;
  const baseQuantity = item.base_quantity || "1";
  try {
    receiptEa = normalizeQuantity(input.receipt_ea, "EA");
    quantity = multiplyQuantity(baseQuantity, receiptEa, item.base_uom);
  }
  catch {
    throw new ApiError("입고수량(EA)은 0보다 큰 정수여야 하며 총 재고수량은 EA × 기본 UOM으로 계산되어야 합니다.", 400, { receipt_ea: "0보다 큰 정수로 입력하세요." });
  }
  if (!/^\d+$/.test(input.post_open_use_period_days) || Number(input.post_open_use_period_days) < 1) {
    throw new ApiError("개봉 후 사용기간은 일(Day) 단위의 1 이상 정수로 입력해야 한다.", 400, { post_open_use_period_days: "1일 이상 정수로 입력하세요." });
  }
  return { input: { ...input, receipt_ea: receiptEa, receipt_quantity: quantity, base_quantity: baseQuantity }, item, manufacturer, location };
}

export function projectedLot(row: Record<string, string>): Record<string, string> {
  if (row.receipt_status !== "APPROVED") return row;
  return { ...row, inventory_status: deriveInventoryStatus(row) };
}

export async function findLot(managementNo: string) {
  const rows = await getRows("LOTS");
  const row = rows.find((item) => item.management_no === managementNo);
  if (!row) throw new ApiError("Lot을 찾을 수 없습니다.", 404);
  return { row, rows };
}

export function assertApprovedUsable(row: Record<string, string>) {
  if (row.receipt_status !== "APPROVED" || deriveInventoryStatus(row) === "DISPOSED") {
    throw new ApiError("TESTER는 승인완료 상태이며 폐기되지 않은 Lot에 대해 재고조정 요청을 등록할 수 있어야 한다.");
  }
}

export function assertNoPending(row: Record<string, string>) {
  if (row.pending_adjustment_id) {
    throw new ApiError("재고조정 요청이 승인대기 상태인 Lot은 승인 또는 반려가 완료될 때까지 개봉, 사용등록, 추가 재고조정 요청 및 폐기요청 등 재고수량 또는 재고상태에 영향을 주는 업무를 수행할 수 없어야 한다.");
  }
  if (row.pending_disposal_id) {
    throw new ApiError("폐기 요청에는 현재 재고수량을 시스템이 자동 표시하고 폐기사유를 필수로 입력해야 하며, 폐기 요청이 승인대기 상태인 Lot은 승인 또는 반려가 완료될 때까지 개봉, 사용등록, 재고조정 및 추가 폐기요청을 수행할 수 없어야 한다.");
  }
}

export function managementPrefix(itemType: string, receiptDate: string) {
  return `${itemType === "시약" ? "RGT" : "STD"}-${receiptDate.replaceAll("-", "")}-`;
}

export function nextManagementNo(rows: Record<string, string>[], itemType: string, receiptDate: string) {
  const prefix = managementPrefix(itemType, receiptDate);
  const suffixes = rows
    .map((row) => row.management_no)
    .filter((value) => value?.startsWith(prefix))
    .map((value) => Number(value.slice(prefix.length)))
    .filter(Number.isFinite);
  const next = Math.max(0, ...suffixes) + 1;
  if (next > 9999) throw new ApiError("관리번호 4자리 순번을 더 이상 부여할 수 없습니다.");
  return `${prefix}${String(next).padStart(4, "0")}`;
}

export function statusLabel(value: string) {
  const labels: Record<string, string> = {
    DRAFT: "임시저장(Draft)", PENDING_APPROVAL: "승인대기(Pending Approval)", APPROVED: "승인완료(Approved)", REJECTED: "반려(Rejected)",
    UNOPENED: "미개봉(Unopened)", OPENED: "개봉(Opened)", EXHAUSTED: "소진(Exhausted)", EXPIRED: "만료(Expired)", DISPOSED: "폐기(Disposed)",
    VALID: "유효(Valid)", INVALID: "무효(Invalid)", PENDING: "승인대기(Pending)",
  };
  return labels[value] ?? value;
}

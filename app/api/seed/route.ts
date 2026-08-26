import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { INITIAL_PASSWORD, QA_FIXED_PASSWORD_MODE } from "@/lib/brand";
import { nowISO } from "@/lib/kst";
import { TAB_HEADERS, type TabName } from "@/lib/schema";
import { ensureColumns } from "@/lib/sheet-columns";
import { appendSeedRows, updateSeedRows } from "@/lib/seed-sheets";
import { ensureTab, getRows } from "@/lib/sheets";
import { buildDemoLocations, demoLocationId } from "@/lib/warehouse-layout";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const REQUIRED_ENV = ["GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_PRIVATE_KEY", "GOOGLE_SHEET_ID"] as const;
const CREATED_AT = "2026-08-25T09:00:00+09:00";

type SeedRow = Record<string, string> & { id: string };

const users: SeedRow[] = [
  { id: "seed:user:admin", user_id: "admin", name: "관리자", password: INITIAL_PASSWORD, role: "ADMIN", status: "ACTIVE", lock_state: "UNLOCKED", failed_login_count: "0", password_state: "CURRENT", must_change_password: "false", password_changed_at: CREATED_AT, password_expires_at: "", created_at: CREATED_AT, updated_at: CREATED_AT },
  { id: "seed:user:tester", user_id: "tester", name: "사용자", password: INITIAL_PASSWORD, role: "TESTER", status: "ACTIVE", lock_state: "UNLOCKED", failed_login_count: "0", password_state: "CURRENT", must_change_password: "false", password_changed_at: CREATED_AT, password_expires_at: "", created_at: CREATED_AT, updated_at: CREATED_AT },
  { id: "seed:user:approver", user_id: "approver", name: "검토자", password: INITIAL_PASSWORD, role: "APPROVER", status: "ACTIVE", lock_state: "UNLOCKED", failed_login_count: "0", password_state: "CURRENT", must_change_password: "false", password_changed_at: CREATED_AT, password_expires_at: "", created_at: CREATED_AT, updated_at: CREATED_AT },
];

const training: SeedRow[] = users.map((user) => ({
  id: `seed:training:${user.user_id}`,
  user_id: user.user_id,
  role: user.role,
  training_topic: "RSMS CSV 실습 역할 및 기능 교육 (교육용 시드)",
  completed_at: "2026-08-25",
  recorded_by_user_id: "SYSTEM",
  status: "COMPLETED",
}));

const items: SeedRow[] = [
  { id: "seed:item:rgt-acn", item_code: "RGT-0001", item_type: "시약", detail_category: "일반시약", item_name: "Acetonitrile HPLC grade", base_uom: "mL", storage_condition: "실온(15~25℃)", storage_condition_detail: "", maximum_opened_quantity: "1000", minimum_stock_quantity: "600", active_status: "ACTIVE", created_by: "SYSTEM", created_at: CREATED_AT, updated_by: "SYSTEM", updated_at: CREATED_AT, base_quantity: "1", manufacturer_id: "seed:mfr:merck", manufacturer_name: "Merck" },
  { id: "seed:item:std-paracetamol", item_code: "STD-0001", item_type: "표준품", detail_category: "RS", item_name: "Paracetamol Reference Standard", base_uom: "mg", storage_condition: "냉장(2~8℃)", storage_condition_detail: "", maximum_opened_quantity: "200", minimum_stock_quantity: "50", active_status: "ACTIVE", created_by: "SYSTEM", created_at: CREATED_AT, updated_by: "SYSTEM", updated_at: CREATED_AT, base_quantity: "1", manufacturer_id: "seed:mfr:sigma", manufacturer_name: "Sigma-Aldrich" },
  { id: "seed:item:rgt-nacl", item_code: "RGT-0002", item_type: "시약", detail_category: "일반시약", item_name: "Sodium Chloride", base_uom: "g", storage_condition: "실온(15~25℃)", storage_condition_detail: "", maximum_opened_quantity: "2000", minimum_stock_quantity: "500", active_status: "ACTIVE", created_by: "SYSTEM", created_at: CREATED_AT, updated_by: "SYSTEM", updated_at: CREATED_AT, base_quantity: "1", manufacturer_id: "seed:mfr:merck", manufacturer_name: "Merck" },
];

const manufacturers: SeedRow[] = [
  { id: "seed:mfr:merck", manufacturer_name: "Merck", active_status: "ACTIVE", created_by: "SYSTEM", created_at: CREATED_AT, updated_by: "SYSTEM", updated_at: CREATED_AT },
  { id: "seed:mfr:sigma", manufacturer_name: "Sigma-Aldrich", active_status: "ACTIVE", created_by: "SYSTEM", created_at: CREATED_AT, updated_by: "SYSTEM", updated_at: CREATED_AT },
  { id: "seed:mfr:inactive", manufacturer_name: "교육용 비활성 제조사", active_status: "INACTIVE", created_by: "SYSTEM", created_at: CREATED_AT, updated_by: "SYSTEM", updated_at: CREATED_AT },
];

const locations: SeedRow[] = [
  ...buildDemoLocations(),
  { id: "seed:loc:inactive", warehouse: "교육용 창고", rack: "Z", column: "99", level: "99", display_path: "교육용 창고 / Z / 99 / 99", active_status: "INACTIVE", created_by: "SYSTEM", created_at: CREATED_AT, updated_by: "SYSTEM", updated_at: CREATED_AT },
];

const msds: SeedRow[] = [
  { id: "seed:msds:acn", item_id: "seed:item:rgt-acn", document_name: "Acetonitrile 교육용 MSDS 참조", reference_url: "https://example.invalid/training/msds/acetonitrile", registered_by: "SYSTEM", registered_at: CREATED_AT, active_status: "ACTIVE" },
];

function lot(input: Partial<SeedRow> & Pick<SeedRow, "id">): SeedRow {
  return {
    request_id: `seed:req:${input.id}`,
    management_no: "",
    item_id: "",
    item_code: "",
    item_type: "",
    detail_category: "",
    item_name: "",
    manufacturer_id: "",
    manufacturer_name: "",
    lot_no: "",
    receipt_date: "",
    manufacturer_expiry_date: "",
    receipt_quantity: "",
    uom: "",
    storage_condition: "",
    storage_condition_detail: "",
    post_open_use_period_days: "30",
    receipt_status: "APPROVED",
    approval_requested_by: "tester",
    approval_requested_at: "2026-08-25T09:10:00+09:00",
    created_by: "tester",
    created_by_name: "사용자",
    created_at: CREATED_AT,
    updated_by: "approver",
    updated_at: "2026-08-25T09:20:00+09:00",
    current_quantity: "",
    inventory_status: "UNOPENED",
    opened_at: "",
    opened_by: "",
    opened_by_name: "",
    post_open_expiry_date: "",
    actual_usable_expiry_date: "",
    current_location_id: "",
    current_location_path: "",
    pending_adjustment_id: "",
    pending_disposal_id: "",
    rejection_reason: "",
    receipt_ea: String(input.receipt_quantity ?? ""),
    base_quantity: "1",
    ...input,
  } as SeedRow;
}

const lots: SeedRow[] = [
  lot({ id: "seed:lot:rgt-acn", management_no: "RGT-20260815-0001", item_id: "seed:item:rgt-acn", item_code: "RGT-0001", item_type: "시약", detail_category: "일반시약", item_name: "Acetonitrile HPLC grade", manufacturer_id: "seed:mfr:merck", manufacturer_name: "Merck", lot_no: "ACN-2608-01", receipt_date: "2026-08-15", manufacturer_expiry_date: "2026-09-15", receipt_quantity: "500", current_quantity: "500", uom: "mL", storage_condition: "실온(15~25℃)", actual_usable_expiry_date: "2026-09-15", current_location_id: "seed:loc:qa-a-01-01", current_location_path: "품질관리실 / A / 01 / 01" }),
  lot({ id: "seed:lot:std-paracetamol", management_no: "STD-20260805-0001", item_id: "seed:item:std-paracetamol", item_code: "STD-0001", item_type: "표준품", detail_category: "RS", item_name: "Paracetamol Reference Standard", manufacturer_id: "seed:mfr:sigma", manufacturer_name: "Sigma-Aldrich", lot_no: "PRS-2608-01", receipt_date: "2026-08-05", manufacturer_expiry_date: "2026-08-24", receipt_quantity: "100", current_quantity: "100", uom: "mg", storage_condition: "냉장(2~8℃)", inventory_status: "EXPIRED", actual_usable_expiry_date: "2026-08-24", current_location_id: "seed:loc:qa-a-01-02", current_location_path: "품질관리실 / A / 01 / 02" }),
  lot({ id: "seed:lot:rgt-nacl", management_no: "RGT-20260810-0001", item_id: "seed:item:rgt-nacl", item_code: "RGT-0002", item_type: "시약", detail_category: "일반시약", item_name: "Sodium Chloride", manufacturer_id: "seed:mfr:merck", manufacturer_name: "Merck", lot_no: "NACL-2608-01", receipt_date: "2026-08-10", manufacturer_expiry_date: "2027-08-10", receipt_quantity: "1000", current_quantity: "750", uom: "g", storage_condition: "실온(15~25℃)", inventory_status: "OPENED", opened_at: "2026-08-20T10:00:00+09:00", opened_by: "tester", opened_by_name: "사용자", post_open_expiry_date: "2026-09-19", actual_usable_expiry_date: "2026-09-19", current_location_id: "seed:loc:qa-b-02-01", current_location_path: "품질관리실 / B / 02 / 01" }),
  lot({ id: "seed:lot:exhausted", management_no: "RGT-20260701-0001", item_id: "seed:item:rgt-nacl", item_code: "RGT-0002", item_type: "시약", detail_category: "일반시약", item_name: "Sodium Chloride", manufacturer_id: "seed:mfr:merck", manufacturer_name: "Merck", lot_no: "NACL-2607-01", receipt_date: "2026-07-01", manufacturer_expiry_date: "2027-07-01", receipt_quantity: "100", current_quantity: "0", uom: "g", storage_condition: "실온(15~25℃)", inventory_status: "EXHAUSTED", actual_usable_expiry_date: "2027-07-01", current_location_id: "seed:loc:qa-a-01-01", current_location_path: "품질관리실 / A / 01 / 01", pending_adjustment_id: "seed:adjustment:pending" }),
  lot({ id: "seed:lot:disposed", management_no: "STD-20260110-0001", item_id: "seed:item:std-paracetamol", item_code: "STD-0001", item_type: "표준품", detail_category: "RS", item_name: "Paracetamol Reference Standard", manufacturer_id: "seed:mfr:sigma", manufacturer_name: "Sigma-Aldrich", lot_no: "PRS-2601-01", receipt_date: "2026-01-10", manufacturer_expiry_date: "2027-01-10", receipt_quantity: "50", current_quantity: "50", uom: "mg", storage_condition: "냉장(2~8℃)", inventory_status: "DISPOSED", actual_usable_expiry_date: "2027-01-10", current_location_id: "seed:loc:qa-a-01-02", current_location_path: "품질관리실 / A / 01 / 02" }),
  lot({ id: "seed:lot:rack-warning", management_no: "RGT-20260816-0001", item_id: "seed:item:rgt-acn", item_code: "RGT-0001", item_type: "시약", detail_category: "일반시약", item_name: "Acetonitrile HPLC grade", manufacturer_id: "seed:mfr:merck", manufacturer_name: "Merck", lot_no: "ACN-RACK-WARN", receipt_date: "2026-08-16", manufacturer_expiry_date: "2026-11-10", receipt_quantity: "250", current_quantity: "250", uom: "mL", storage_condition: "실온(15~25℃)", actual_usable_expiry_date: "2026-11-10", current_location_id: demoLocationId("qa-a", "03", "03"), current_location_path: "품질관리실 / A / 03 / 03" }),
  lot({ id: "seed:lot:rack-normal", management_no: "RGT-20260826-0002", item_id: "seed:item:rgt-nacl", item_code: "RGT-0002", item_type: "시약", detail_category: "일반시약", item_name: "Sodium Chloride", manufacturer_id: "seed:mfr:merck", manufacturer_name: "Merck", lot_no: "NACL-RACK-NORMAL", receipt_date: "2026-08-26", manufacturer_expiry_date: "2027-08-26", receipt_quantity: "500", current_quantity: "500", uom: "g", storage_condition: "실온(15~25℃)", actual_usable_expiry_date: "2027-08-26", current_location_id: demoLocationId("training-c", "04", "05"), current_location_path: "교육용 창고 / C / 04 / 05" }),
  lot({ id: "seed:lot:rack-disposed", management_no: "STD-20260826-0001", item_id: "seed:item:std-paracetamol", item_code: "STD-0001", item_type: "표준품", detail_category: "RS", item_name: "Paracetamol Reference Standard", manufacturer_id: "seed:mfr:sigma", manufacturer_name: "Sigma-Aldrich", lot_no: "PRS-RACK-DISPOSED", receipt_date: "2026-08-26", manufacturer_expiry_date: "2026-08-20", receipt_quantity: "25", current_quantity: "25", uom: "mg", storage_condition: "냉장(2~8℃)", inventory_status: "DISPOSED", actual_usable_expiry_date: "2026-08-20", current_location_id: demoLocationId("training-c", "08", "05"), current_location_path: "교육용 창고 / C / 08 / 05" }),
  lot({ id: "seed:lot:draft", management_no: "RGT-20260825-0001", item_id: "seed:item:rgt-acn", item_code: "RGT-0001", item_type: "시약", detail_category: "일반시약", item_name: "Acetonitrile HPLC grade", manufacturer_id: "seed:mfr:merck", manufacturer_name: "Merck", lot_no: "ACN-DRAFT", receipt_date: "2026-08-25", manufacturer_expiry_date: "2027-08-25", receipt_quantity: "100", current_quantity: "", uom: "mL", storage_condition: "실온(15~25℃)", receipt_status: "DRAFT", approval_requested_by: "", approval_requested_at: "", updated_by: "tester", inventory_status: "", actual_usable_expiry_date: "", current_location_id: "seed:loc:qa-a-01-01", current_location_path: "품질관리실 / A / 01 / 01" }),
  lot({ id: "seed:lot:pending", management_no: "RGT-20260825-0002", item_id: "seed:item:rgt-acn", item_code: "RGT-0001", item_type: "시약", detail_category: "일반시약", item_name: "Acetonitrile HPLC grade", manufacturer_id: "seed:mfr:merck", manufacturer_name: "Merck", lot_no: "ACN-PENDING", receipt_date: "2026-08-25", manufacturer_expiry_date: "2027-08-25", receipt_quantity: "200", current_quantity: "", uom: "mL", storage_condition: "실온(15~25℃)", receipt_status: "PENDING_APPROVAL", inventory_status: "", actual_usable_expiry_date: "", current_location_id: "seed:loc:qa-a-01-01", current_location_path: "품질관리실 / A / 01 / 01" }),
  lot({ id: "seed:lot:rejected", management_no: "STD-20260825-0001", item_id: "seed:item:std-paracetamol", item_code: "STD-0001", item_type: "표준품", detail_category: "RS", item_name: "Paracetamol Reference Standard", manufacturer_id: "seed:mfr:sigma", manufacturer_name: "Sigma-Aldrich", lot_no: "PRS-REJECTED", receipt_date: "2026-08-25", manufacturer_expiry_date: "2027-08-25", receipt_quantity: "25", current_quantity: "", uom: "mg", storage_condition: "냉장(2~8℃)", receipt_status: "REJECTED", inventory_status: "", actual_usable_expiry_date: "", current_location_id: "seed:loc:qa-a-01-02", current_location_path: "품질관리실 / A / 01 / 02", rejection_reason: "교육용 반려 사유" }),
];

function approvalFor(seedLot: SeedRow, decision: "PENDING" | "APPROVED" | "REJECTED", cycle = "1"): SeedRow {
  const decided = decision !== "PENDING";
  return { id: `seed:approval:${seedLot.id}:${cycle}`, request_id: seedLot.request_id, request_type: "RECEIPT", target_id: seedLot.id, management_no: seedLot.management_no, cycle_no: cycle, requested_by: "tester", requested_by_name: "사용자", requested_at: "2026-08-25T09:10:00+09:00", decision, decision_reason: decision === "REJECTED" ? "교육용 반려 사유" : "", decision_by: decided ? "approver" : "", decision_by_name: decided ? "검토자" : "", decision_at: decided ? "2026-08-25T09:20:00+09:00" : "", signature_id: decided ? `seed:signature:${seedLot.id}:${cycle}` : "" };
}

const approvedLots = lots.filter((row) => row.receipt_status === "APPROVED");
const pendingLot = lots.find((row) => row.id === "seed:lot:pending")!;
const rejectedLot = lots.find((row) => row.id === "seed:lot:rejected")!;
const approvals: SeedRow[] = [...approvedLots.map((row) => approvalFor(row, "APPROVED")), approvalFor(pendingLot, "PENDING"), approvalFor(rejectedLot, "REJECTED")];
const signatures: SeedRow[] = approvals.filter((row) => row.signature_id).map((approval) => ({ id: approval.signature_id, request_id: approval.request_id, target_type: "RECEIPT", target_id: approval.target_id, management_no: approval.management_no, signer_user_id: "approver", signer_name: "검토자", signed_at: approval.decision_at, meaning: approval.decision === "APPROVED" ? "Approved" : "Rejected", password_verified_at: approval.decision_at }));

const openings: SeedRow[] = [{ id: "seed:opening:nacl", request_id: "seed:req:opening:nacl", management_no: "RGT-20260810-0001", opened_at: "2026-08-20T10:00:00+09:00", opened_by: "tester", opened_by_name: "사용자", prior_status: "UNOPENED", resulting_status: "OPENED", post_open_expiry_date: "2026-09-19", actual_usable_expiry_date: "2026-09-19" }];
const usage: SeedRow[] = [
  { id: "seed:usage:nacl-001", request_id: "seed:req:usage:nacl-001", management_no: "RGT-20260810-0001", quantity: "250", uom: "g", use_description: "교육용 사용기록", used_by: "tester", used_by_name: "사용자", used_at: "2026-08-21T11:00:00+09:00", pre_quantity: "1000", post_quantity: "750", status: "VALID", invalid_reason: "", invalidated_by: "", invalidated_at: "" },
  { id: "seed:usage:nacl-invalid", request_id: "seed:req:usage:nacl-invalid", management_no: "RGT-20260810-0001", quantity: "10", uom: "g", use_description: "교육용 무효 사용기록", used_by: "tester", used_by_name: "사용자", used_at: "2026-08-22T11:00:00+09:00", pre_quantity: "750", post_quantity: "750", status: "INVALID", invalid_reason: "교육용 입력 오류", invalidated_by: "tester", invalidated_at: "2026-08-22T11:05:00+09:00" },
];
const adjustments: SeedRow[] = [{ id: "seed:adjustment:pending", request_id: "seed:req:adjustment:pending", management_no: "RGT-20260701-0001", pre_quantity: "0", adjusted_quantity: "25", uom: "g", adjustment_reason: "교육용 재고조정 요청", status: "PENDING", requested_by: "tester", requested_by_name: "사용자", requested_at: "2026-08-25T10:00:00+09:00", rejection_reason: "", decided_by: "", decided_by_name: "", decided_at: "", signature_id: "", post_quantity: "" }];
const disposals: SeedRow[] = [{ id: "seed:disposal:rejected", request_id: "seed:req:disposal:rejected", management_no: "RGT-20260810-0001", pre_quantity: "750", disposal_reason: "교육용 폐기 요청", pre_inventory_status: "OPENED", status: "REJECTED", requested_by: "tester", requested_by_name: "사용자", requested_at: "2026-08-23T14:00:00+09:00", rejection_reason: "사용 가능한 재고로 확인됨", decided_by: "approver", decided_by_name: "검토자", decided_at: "2026-08-23T14:10:00+09:00", signature_id: "seed:signature:disposal:rejected" }];
const locationMoves: SeedRow[] = [
  { id: "seed:move:nacl-001", request_id: "seed:req:move:nacl-001", management_no: "RGT-20260810-0001", from_location_id: "seed:loc:qa-a-01-01", from_location_path: "품질관리실 / A / 01 / 01", to_location_id: "seed:loc:qa-a-01-02", to_location_path: "품질관리실 / A / 01 / 02", move_reason: "교육용 1차 위치 이동", moved_by: "tester", moved_by_name: "사용자", moved_at: "2026-08-22T09:00:00+09:00" },
  { id: "seed:move:nacl-002", request_id: "seed:req:move:nacl-002", management_no: "RGT-20260810-0001", from_location_id: "seed:loc:qa-a-01-02", from_location_path: "품질관리실 / A / 01 / 02", to_location_id: "seed:loc:qa-b-02-01", to_location_path: "품질관리실 / B / 02 / 01", move_reason: "교육용 2차 위치 이동", moved_by: "tester", moved_by_name: "사용자", moved_at: "2026-08-24T09:00:00+09:00" },
];

const auditRows: SeedRow[] = [
  ...approvedLots.map((row, index) => ({ id: `seed:audit:approval:${row.id}`, category: "DATA", actor_id: "approver", actor_name: "검토자", role: "APPROVER", action: "DATA_RECEIPT_APPROVED_ESIGN", target: `LOT:${row.id}|management_number:${row.management_no}`, before_value: JSON.stringify({ receipt_status: "PENDING_APPROVAL" }), after_value: JSON.stringify({ receipt_status: "APPROVED", signer_user_id: "approver", meaning: "Approved" }), reason: "", timestamp_kst: `2026-08-25T09:${String(20 + index).padStart(2, "0")}:00+09:00` })),
  { id: "seed:audit:rejected", category: "DATA", actor_id: "approver", actor_name: "검토자", role: "APPROVER", action: "DATA_RECEIPT_REJECTED_ESIGN", target: "LOT:seed:lot:rejected|management_number:STD-20260825-0001", before_value: JSON.stringify({ receipt_status: "PENDING_APPROVAL" }), after_value: JSON.stringify({ receipt_status: "REJECTED", signer_user_id: "approver", meaning: "Rejected" }), reason: "교육용 반려 사유", timestamp_kst: "2026-08-25T09:30:00+09:00" },
  { id: "seed:audit:opening:nacl", category: "DATA", actor_id: "tester", actor_name: "사용자", role: "TESTER", action: "DATA_LOT_OPENED", target: "LOT:seed:lot:rgt-nacl|management_number:RGT-20260810-0001", before_value: JSON.stringify({ inventory_status: "UNOPENED" }), after_value: JSON.stringify({ inventory_status: "OPENED", opened_at: "2026-08-20T10:00:00+09:00", opened_by: "tester" }), reason: "", timestamp_kst: "2026-08-20T10:00:00+09:00" },
  { id: "seed:audit:usage:nacl", category: "DATA", actor_id: "tester", actor_name: "사용자", role: "TESTER", action: "DATA_USAGE_REGISTERED", target: "USAGE:seed:usage:nacl-001|management_number:RGT-20260810-0001", before_value: JSON.stringify({ current_quantity: "1000" }), after_value: JSON.stringify({ current_quantity: "750", quantity: "250", uom: "g" }), reason: "", timestamp_kst: "2026-08-21T11:00:00+09:00" },
  { id: "seed:audit:move:nacl", category: "DATA", actor_id: "tester", actor_name: "사용자", role: "TESTER", action: "DATA_LOCATION_MOVED", target: "LOT:seed:lot:rgt-nacl|management_number:RGT-20260810-0001", before_value: JSON.stringify({ location: "품질관리실 / A / 01 / 02" }), after_value: JSON.stringify({ location: "품질관리실 / B / 02 / 01" }), reason: "교육용 2차 위치 이동", timestamp_kst: "2026-08-24T09:00:00+09:00" },
];

const seedData: Partial<Record<TabName, SeedRow[]>> = {
  USERS: users,
  TRAINING: training,
  ITEMS: items,
  MANUFACTURERS: manufacturers,
  LOCATIONS: locations,
  MSDS: msds,
  LOTS: lots,
  APPROVALS: approvals,
  ESIGNATURES: [...signatures, { id: "seed:signature:disposal:rejected", request_id: "seed:req:disposal:rejected", target_type: "DISPOSAL", target_id: "seed:disposal:rejected", management_no: "RGT-20260810-0001", signer_user_id: "approver", signer_name: "검토자", signed_at: "2026-08-23T14:10:00+09:00", meaning: "Rejected", password_verified_at: "2026-08-23T14:10:00+09:00" }],
  OPENINGS: openings,
  USAGE: usage,
  ADJUSTMENTS: adjustments,
  DISPOSALS: disposals,
  LOCATION_MOVES: locationMoves,
  IDEMPOTENCY: [{ id: "seed:idempotency:baseline", key: "seed-baseline-v1", actor_id: "SYSTEM", action: "SYSTEM_SEED", request_hash: "deterministic-training-seed-v1", target_id: "SYSTEM:SEED", status: "COMPLETED", response_json: JSON.stringify({ ok: true, version: "1.0.0" }), created_at: CREATED_AT, completed_at: CREATED_AT }],
  AUDIT: auditRows,
};

function isExisting(tab: TabName, existing: Record<string, string>[], row: SeedRow) {
  if (tab === "USERS") return existing.some((current) => current.user_id === row.user_id);
  if (tab === "LOTS") return existing.some((current) => current.management_no === row.management_no);
  if (tab === "ITEMS") return existing.some((current) => current.item_code === row.item_code);
  return existing.some((current) => current.id === row.id);
}

async function runSeed() {
  const missing = REQUIRED_ENV.filter((key) => !process.env[key]);
  if (missing.length) {
    return NextResponse.json({ ok: false, error: `Google Sheets 환경 변수 누락: ${missing.join(", ")}. 환경 설정 후 다시 호출하세요.` }, { status: 500 });
  }

  const tabs = Object.keys(TAB_HEADERS) as TabName[];
  for (const tab of tabs) {
    await ensureTab(tab, [...TAB_HEADERS[tab]]);
    await ensureColumns(tab, TAB_HEADERS[tab]);
  }

  const inserted: Record<string, number> = {};
  const existingCount: Record<string, number> = {};
  for (const tab of tabs) {
    const rows = seedData[tab] ?? [];
    const existing = await getRows(tab);
    const missingRows = rows.filter((row) => !isExisting(tab, existing, row));
    existingCount[tab] = rows.length - missingRows.length;
    inserted[tab] = missingRows.length;
    await appendSeedRows(tab, missingRows);
  }

  const itemRows = await getRows("ITEMS");
  const seedItemsById = new Map(items.map((item) => [item.id, item]));
  const itemManufacturerUpdates = itemRows.flatMap((row, index) => {
    const seedItem = seedItemsById.get(row.id);
    if (!seedItem || (row.manufacturer_id === seedItem.manufacturer_id && row.manufacturer_name === seedItem.manufacturer_name)) return [];
    return [{ rowNumber: index + 2, row: { ...row, manufacturer_id: seedItem.manufacturer_id, manufacturer_name: seedItem.manufacturer_name } }];
  });
  await updateSeedRows("ITEMS", TAB_HEADERS.ITEMS, itemManufacturerUpdates);

  let qaPasswordAccountsUpdated = 0;
  if (QA_FIXED_PASSWORD_MODE) {
    const accountRows = await getRows("USERS");
    const accountUpdates: { rowNumber: number; row: Record<string, unknown> }[] = [];
    for (const [index, account] of accountRows.entries()) {
      if (account.password === INITIAL_PASSWORD && account.password_state === "CURRENT" && account.must_change_password === "false" && account.password_expires_at === "" && account.lock_state === "UNLOCKED") continue;
      accountUpdates.push({
        rowNumber: index + 2,
        row: {
          ...account,
          password: INITIAL_PASSWORD,
          password_state: "CURRENT",
          must_change_password: "false",
          password_changed_at: account.password_changed_at || nowISO(),
          password_expires_at: "",
          failed_login_count: 0,
          lock_state: "UNLOCKED",
          updated_at: nowISO(),
        },
      });
      qaPasswordAccountsUpdated += 1;
    }
    await updateSeedRows("USERS", TAB_HEADERS.USERS, accountUpdates);
    if (qaPasswordAccountsUpdated > 0) {
      await logAudit({
        category: "SECURITY",
        actor: { id: "SYSTEM", name: "교육용 시드", role: "SYSTEM" },
        action: "SYSTEM_QA_FIXED_PASSWORD_APPLIED",
        target: "SYSTEM:USERS",
        before: { qa_fixed_password_mode: false },
        after: { qa_fixed_password_mode: true, updated_account_count: qaPasswordAccountsUpdated },
        reason: "fast_qa_user_request",
      });
    }
  }

  const insertedTotal = Object.values(inserted).reduce((sum, count) => sum + count, 0);
  const existingAudit = await getRows("AUDIT");
  if (insertedTotal > 0 && !existingAudit.some((row) => row.action === "SYSTEM_SEED_INITIALIZED")) {
    await logAudit({
      category: "DATA",
      actor: { id: "SYSTEM", name: "교육용 시드", role: "SYSTEM" },
      action: "SYSTEM_SEED_INITIALIZED",
      target: "SYSTEM:SEED",
      before: {},
      after: { inserted_counts: inserted },
      reason: "initial_training_seed",
    });
  }

  return NextResponse.json({
    ok: true,
    tabs,
    inserted,
    existing: existingCount,
    inserted_total: insertedTotal,
    item_manufacturer_links_updated: itemManufacturerUpdates.length,
    qa_password_accounts_updated: qaPasswordAccountsUpdated,
    message: `시드가 완료되었습니다. 빠른 QA 모드에서는 모든 계정의 비밀번호 ${INITIAL_PASSWORD}를 변경 없이 사용합니다.`,
  });
}

export async function GET() {
  try {
    return await runSeed();
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: `시드에 실패했습니다. 저장 완료로 처리되지 않았습니다. ${error instanceof Error ? error.message : "시트 공유와 API 설정을 확인해 주세요."}` },
      { status: 500 },
    );
  }
}

export async function POST() {
  return GET();
}

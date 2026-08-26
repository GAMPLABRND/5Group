import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { normalizeQuantity } from "@/lib/inventory";
import type { Session } from "@/types";

export async function requireMasterApi(path: string, write = false): Promise<{ session: Session; response?: never } | { session?: never; response: NextResponse }> {
  const session = await getSession();
  if (!session) return { response: NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 }) };
  if (session.mustChangePassword) return { response: NextResponse.json({ error: "비밀번호를 먼저 변경해야 합니다." }, { status: 403 }) };
  if (write && session.role !== "ADMIN") {
    await logAudit({
      category: "SECURITY", actor: { id: session.userId, name: session.name, role: session.role },
      action: "SEC_PERMISSION_DENIED", target: `ROUTE:${path}`,
      before: { actor_role: session.role }, after: { required_roles: ["ADMIN"] }, reason: "role_not_authorized",
    });
    return { response: NextResponse.json({ error: "접근 권한이 없습니다. 메인 화면으로 이동합니다." }, { status: 403 }) };
  }
  return { session };
}

export function text(value: unknown, label: string) {
  const result = String(value ?? "").trim();
  if (!result) throw new Error(`${label}을 입력해야 합니다.`);
  return result;
}

export function reason(value: unknown) {
  const result = String(value ?? "").trim();
  if (!result) throw new Error("사유를 입력해야 합니다.");
  return result;
}

export function status(value: unknown, fallback = "ACTIVE") {
  const result = String(value ?? fallback);
  if (!["ACTIVE", "INACTIVE"].includes(result)) throw new Error("상태를 올바르게 선택해야 합니다.");
  return result;
}

export function optionalQuantity(value: unknown, uom: string, label: string) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  try { return normalizeQuantity(raw, uom, true); }
  catch (error) { throw new Error(`${label}: ${error instanceof Error ? error.message : "수량 형식이 올바르지 않습니다."}`); }
}

export function apiError(error: unknown) {
  const message = error instanceof Error ? error.message : "처리 중 오류가 발생했습니다.";
  const conflict = "status" in Object(error) && (error as { status?: number }).status === 409;
  const validation = error instanceof SyntaxError || /입력|선택|형식|수량|상태|이미|찾을 수|4자리|URL/.test(message);
  const statusCode = conflict ? 409 : validation ? 400 : 500;
  if (statusCode >= 500) console.error("[master-data] 요청 처리 실패", error);
  return NextResponse.json({ error: statusCode >= 500 ? "저장에 실패했습니다. 저장 완료로 처리되지 않았습니다. 다시 시도해 주세요." : message }, { status: statusCode });
}

export function changedFields(before: Record<string, string>, after: Record<string, string>) {
  const keys = Object.keys(after).filter((key) => String(before[key] ?? "") !== String(after[key] ?? ""));
  return {
    before: Object.fromEntries(keys.map((key) => [key, before[key] ?? ""])),
    after: Object.fromEntries(keys.map((key) => [key, after[key] ?? ""])),
  };
}

const ITEM_TYPES = ["시약", "표준품"];
const DETAILS: Record<string, string[]> = { 시약: ["표준시약", "일반시약"], 표준품: ["RS", "IRS", "WS", "HPRS"] };
const UOMS = ["mg", "g", "kg", "μL", "mL", "L", "EA"];
const CONDITIONS = ["실온(15~25℃)", "냉장(2~8℃)", "냉동(-20℃ 이하)", "기타"];

export function validateItem(body: Record<string, unknown>) {
  const itemType = String(body.item_type ?? "");
  const detailCategory = String(body.detail_category ?? "");
  const baseUom = String(body.base_uom ?? "");
  const storageCondition = String(body.storage_condition ?? "");
  if (!ITEM_TYPES.includes(itemType)) throw new Error("품목유형을 올바르게 선택해야 합니다.");
  if (!DETAILS[itemType]?.includes(detailCategory)) throw new Error("품목유형에 맞는 상세구분을 선택해야 합니다.");
  if (!UOMS.includes(baseUom)) throw new Error("단위를 올바르게 선택해야 합니다.");
  if (!CONDITIONS.includes(storageCondition)) throw new Error("보관조건을 올바르게 선택해야 합니다.");
  const detail = String(body.storage_condition_detail ?? "").trim();
  const baseQuantity = String(body.base_quantity ?? "1").trim();
  let normalizedBaseQuantity: string;
  try { normalizedBaseQuantity = normalizeQuantity(baseQuantity, baseUom); }
  catch { throw new Error("1 EA당 수량은 0보다 크게 입력해야 합니다."); }
  if (storageCondition === "기타" && !detail) throw new Error("보관조건 상세내용을 입력해야 합니다.");
  return {
    item_type: itemType,
    detail_category: detailCategory,
    item_name: text(body.item_name, "품목명"),
    manufacturer_id: text(body.manufacturer_id, "제조사"),
    base_uom: baseUom,
    base_quantity: normalizedBaseQuantity,
    storage_condition: storageCondition,
    storage_condition_detail: storageCondition === "기타" ? detail : "",
    maximum_opened_quantity: optionalQuantity(body.maximum_opened_quantity, baseUom, "동일 품목 총 개봉 수량 한도"),
    minimum_stock_quantity: optionalQuantity(body.minimum_stock_quantity, baseUom, "최소 재고수량"),
    active_status: status(body.active_status),
  };
}

export function locationValues(body: Record<string, unknown>) {
  const warehouse = text(body.warehouse, "창고");
  const rack = text(body.rack, "Rack");
  const column = text(body.column, "열(Column)");
  const level = text(body.level, "단(Level)");
  return { warehouse, rack, column, level, display_path: `${warehouse} / ${rack} / ${column} / ${level}`, active_status: status(body.active_status) };
}

export function msdsValues(body: Record<string, unknown>) {
  const rawUrl = text(body.reference_url, "MSDS URL");
  let parsed: URL;
  try { parsed = new URL(rawUrl); }
  catch { throw new Error("MSDS URL 형식이 올바르지 않습니다."); }
  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("MSDS URL은 http 또는 https 형식이어야 합니다.");
  return {
    item_id: text(body.item_id, "품목"),
    document_name: text(body.document_name, "문서명"),
    reference_url: parsed.toString(),
    active_status: status(body.active_status),
  };
}

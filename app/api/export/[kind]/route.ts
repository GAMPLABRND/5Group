import { NextRequest, NextResponse } from "next/server";
import { csvDocument, downloadHeaders } from "@/app/api/export/csv";
import { logAudit, newId } from "@/lib/audit";
import { getApiSession } from "@/lib/auth";
import { deriveInventoryStatus } from "@/lib/inventory";
import { nowKST, todayKST, toKST } from "@/lib/kst";
import { getRows } from "@/lib/sheets";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const KINDS = ["inventory", "usage_history", "ledger"] as const;
type ExportKind = (typeof KINDS)[number];

function filtersOf(search: URLSearchParams) {
  const allowed = ["item_type", "detail_category", "item_name", "manufacturer_name", "lot_no", "management_no", "receipt_status", "inventory_status", "current_location_path", "used_by", "status", "from_date", "to_date"];
  return Object.fromEntries(allowed.map((key) => [key, search.get(key)?.trim() ?? ""]).filter(([, value]) => value));
}

function includes(source: string, query?: string) {
  return !query || source.toLowerCase().includes(query.toLowerCase());
}

export async function GET(request: NextRequest, context: { params: Promise<{ kind: string }> }) {
  const session = await getApiSession(["ADMIN", "TESTER", "APPROVER"]);
  if (!session) return NextResponse.json({ error: "로그인이 필요하거나 접근 권한이 없습니다." }, { status: 401 });
  const { kind: kindText } = await context.params;
  if (!KINDS.includes(kindText as ExportKind)) return NextResponse.json({ error: "지원하지 않는 내보내기 유형입니다." }, { status: 404 });
  const kind = kindText as ExportKind;
  const filters = filtersOf(request.nextUrl.searchParams);
  try {
    const [lotSource, usageSource] = await Promise.all([getRows("LOTS"), kind === "inventory" ? Promise.resolve([]) : getRows("USAGE")]);
    const lots = lotSource.map<Record<string, string> & { inventory_status: string }>((lot) => ({
      ...lot,
      inventory_status: lot.receipt_status === "APPROVED" ? deriveInventoryStatus(lot) : lot.inventory_status,
    })).filter((lot) =>
      includes(lot.item_type, filters.item_type) &&
      includes(lot.detail_category, filters.detail_category) &&
      includes(lot.item_name, filters.item_name) &&
      includes(lot.manufacturer_name, filters.manufacturer_name) &&
      includes(lot.lot_no, filters.lot_no) &&
      includes(lot.management_no, filters.management_no) &&
      includes(lot.receipt_status, filters.receipt_status) &&
      includes(lot.inventory_status, filters.inventory_status) &&
      includes(lot.current_location_path, filters.current_location_path),
    );
    const lotByManagement = new Map(lotSource.map((lot) => [lot.management_no, lot]));
    const uses = usageSource.filter((use) =>
      includes(use.management_no, filters.management_no) &&
      includes(use.used_by, filters.used_by) &&
      includes(use.status, filters.status) &&
      (!filters.from_date || use.used_at.slice(0, 10) >= filters.from_date) &&
      (!filters.to_date || use.used_at.slice(0, 10) <= filters.to_date),
    );

    let headers: string[];
    let bodyRows: unknown[][];
    if (kind === "inventory") {
      headers = ["관리번호", "품목유형", "상세구분", "품목명", "제조사", "Lot No.", "입고 상태", "재고 상태", "현재 재고", "UOM", "실제 사용가능기한", "보관위치"];
      bodyRows = lots.map((lot) => [lot.management_no, lot.item_type, lot.detail_category, lot.item_name, lot.manufacturer_name, lot.lot_no, lot.receipt_status, lot.inventory_status, lot.current_quantity, lot.uom, lot.actual_usable_expiry_date, lot.current_location_path]);
    } else if (kind === "usage_history") {
      headers = ["관리번호", "품목명", "사용수량", "UOM", "사용내용", "사용자 ID", "사용자명", "사용일시", "사용 전 재고", "사용 후 재고", "상태", "무효사유"];
      bodyRows = uses.map((use) => [use.management_no, lotByManagement.get(use.management_no)?.item_name ?? "", use.quantity, use.uom, use.use_description, use.used_by, use.used_by_name, toKST(use.used_at, true), use.pre_quantity, use.post_quantity, use.status, use.invalid_reason]);
    } else {
      headers = ["관리번호", "품목명", "제조사", "Lot No.", "유효기간", "보관위치", "보관조건", "입고수량", "현재 재고", "UOM", "최근 사용내용"];
      bodyRows = lots.map((lot) => {
        const descriptions = usageSource.filter((use) => use.management_no === lot.management_no).map((use) => use.use_description).filter(Boolean).join(" | ");
        return [lot.management_no, lot.item_name, lot.manufacturer_name, lot.lot_no, lot.manufacturer_expiry_date, lot.current_location_path, lot.storage_condition, lot.receipt_quantity, lot.current_quantity, lot.uom, descriptions];
      });
    }

    const exportId = newId();
    await logAudit({
      category: "DATA",
      actor: { id: session.userId, name: session.name, role: session.role },
      action: "DATA_EXPORT",
      target: `EXPORT:${exportId}|data_kind:${kind}${filters.management_no ? `|management_number:${filters.management_no}` : ""}`,
      before: {},
      after: { data_kind: kind, format: "CSV_EXCEL_COMPATIBLE", row_count: bodyRows.length, requester_id: session.userId, filters, generated_at: new Date().toISOString() },
    });
    const csv = csvDocument(
      [["내보내기 유형", kind], ["출력 일시", nowKST(true)], ["출력자", `${session.name} (${session.userId})`], ["조회 조건", JSON.stringify(filters)]],
      headers,
      bodyRows,
    );
    return new NextResponse(csv, { headers: downloadHeaders(`${kind}-${todayKST()}.csv`) });
  } catch (error) {
    return NextResponse.json(
      { error: `내보내기에 실패했습니다. ${error instanceof Error ? error.message : "다시 시도해 주세요."}` },
      { status: 500 },
    );
  }
}

import { deriveInventoryStatus } from "@/lib/inventory";
import { daysBetween, todayKST } from "@/lib/kst";
import { getRows } from "@/lib/sheets";
import type { AlarmRow } from "@/app/alarms/model";

function numberValue(value: string) {
  const parsed = Number(value || "0");
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function buildAlarmRows(): Promise<AlarmRow[]> {
  const [lots, items] = await Promise.all([getRows("LOTS"), getRows("ITEMS")]);
  const today = todayKST();
  const calculatedAt = new Date().toISOString();
  const alarms: AlarmRow[] = [];
  const currentLots: Array<Record<string, string> & { inventory_status: string }> = lots.map((lot) => ({
    ...lot,
    inventory_status: deriveInventoryStatus(lot, today),
  }));

  for (const lot of currentLots) {
    if (lot.receipt_status !== "APPROVED") continue;
    const usable = numberValue(lot.current_quantity) > 0 && !["EXHAUSTED", "DISPOSED"].includes(lot.inventory_status);

    if (lot.inventory_status === "EXPIRED") {
      alarms.push({
        id: `EXPIRED:${lot.id}`,
        alert_type: "EXPIRED",
        item_id: lot.item_id,
        item_name: lot.item_name,
        management_no: lot.management_no,
        lot_no: lot.lot_no,
        expiry_date: lot.actual_usable_expiry_date || lot.manufacturer_expiry_date,
        remaining_days: lot.actual_usable_expiry_date ? daysBetween(today, lot.actual_usable_expiry_date) : null,
        current_quantity: lot.current_quantity,
        uom: lot.uom,
        inventory_status: lot.inventory_status,
        location: lot.current_location_path,
        calculated_at: calculatedAt,
        detail: "실제 사용가능기한이 경과하여 사용과 공식 라벨 출력 대상에서 제외됩니다.",
      });
      continue;
    }

    if (!usable || !["UNOPENED", "OPENED"].includes(lot.inventory_status)) continue;
    if (lot.manufacturer_expiry_date) {
      const remaining = daysBetween(today, lot.manufacturer_expiry_date);
      if (remaining >= 1 && remaining <= 30) {
        alarms.push({
          id: `MANUFACTURER_EXPIRY_SOON:${lot.id}`,
          alert_type: "MANUFACTURER_EXPIRY_SOON",
          item_id: lot.item_id,
          item_name: lot.item_name,
          management_no: lot.management_no,
          lot_no: lot.lot_no,
          expiry_date: lot.manufacturer_expiry_date,
          remaining_days: remaining,
          current_quantity: lot.current_quantity,
          uom: lot.uom,
          inventory_status: lot.inventory_status,
          location: lot.current_location_path,
          calculated_at: calculatedAt,
          detail: `제조사 유효기간까지 ${remaining}일 남았습니다.`,
        });
      }
    }
    if (lot.opened_at && lot.post_open_expiry_date) {
      const remaining = daysBetween(today, lot.post_open_expiry_date);
      if (remaining >= 1 && remaining <= 7) {
        alarms.push({
          id: `POST_OPEN_EXPIRY_SOON:${lot.id}`,
          alert_type: "POST_OPEN_EXPIRY_SOON",
          item_id: lot.item_id,
          item_name: lot.item_name,
          management_no: lot.management_no,
          lot_no: lot.lot_no,
          expiry_date: lot.post_open_expiry_date,
          remaining_days: remaining,
          current_quantity: lot.current_quantity,
          uom: lot.uom,
          inventory_status: lot.inventory_status,
          location: lot.current_location_path,
          calculated_at: calculatedAt,
          detail: `개봉 후 사용기한까지 ${remaining}일 남았습니다.`,
        });
      }
    }
  }

  for (const item of items) {
    if (item.active_status !== "ACTIVE" || !item.minimum_stock_quantity.trim()) continue;
    const usableTotal = currentLots
      .filter(
        (lot) =>
          lot.item_id === item.id &&
          lot.receipt_status === "APPROVED" &&
          !["EXPIRED", "DISPOSED"].includes(lot.inventory_status),
      )
      .reduce((sum, lot) => sum + numberValue(lot.current_quantity), 0);
    const threshold = numberValue(item.minimum_stock_quantity);
    if (usableTotal <= threshold) {
      alarms.push({
        id: `LOW_STOCK:${item.id}`,
        alert_type: "LOW_STOCK",
        item_id: item.id,
        item_name: item.item_name,
        management_no: "품목 합계",
        lot_no: "",
        expiry_date: "",
        remaining_days: null,
        current_quantity: String(usableTotal),
        uom: item.base_uom,
        inventory_status: "LOW_STOCK",
        location: "전체 보관위치",
        calculated_at: calculatedAt,
        detail: `사용 가능 재고 ${usableTotal} ${item.base_uom}, 최소 재고 기준 ${item.minimum_stock_quantity} ${item.base_uom}`,
      });
    }
  }

  return alarms.sort((left, right) => {
    const leftDate = left.expiry_date || "9999-12-31";
    const rightDate = right.expiry_date || "9999-12-31";
    return leftDate.localeCompare(rightDate) || left.item_name.localeCompare(right.item_name);
  });
}

export function filterAlarmRows(
  rows: AlarmRow[],
  filters: { alert_type?: string; item_name?: string; management_no?: string; location?: string },
) {
  const contains = (source: string, query?: string) => !query?.trim() || source.toLowerCase().includes(query.trim().toLowerCase());
  return rows.filter(
    (row) =>
      (!filters.alert_type || row.alert_type === filters.alert_type || (filters.alert_type === "EXPIRY_SOON" && ["MANUFACTURER_EXPIRY_SOON", "POST_OPEN_EXPIRY_SOON"].includes(row.alert_type))) &&
      contains(row.item_name, filters.item_name) &&
      contains(row.management_no, filters.management_no) &&
      contains(row.location, filters.location),
  );
}

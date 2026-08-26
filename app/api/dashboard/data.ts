import { buildAlarmRows } from "@/app/api/alarms/data";
import { deriveInventoryStatus } from "@/lib/inventory";
import { todayKST } from "@/lib/kst";
import { getRows } from "@/lib/sheets";

export type DashboardLot = Record<string, string> & { inventory_status: string };

export async function buildDashboardData() {
  const [lots, alarms] = await Promise.all([getRows("LOTS"), buildAlarmRows()]);
  const today = todayKST();
  const currentLots: DashboardLot[] = lots.map((lot) => ({
    ...lot,
    inventory_status: lot.receipt_status === "APPROVED" ? deriveInventoryStatus(lot, today) : lot.inventory_status,
  }));
  const counts = {
    PENDING_APPROVAL: currentLots.filter((lot) => lot.receipt_status === "PENDING_APPROVAL").length,
    UNOPENED: currentLots.filter((lot) => lot.receipt_status === "APPROVED" && lot.inventory_status === "UNOPENED").length,
    OPENED: currentLots.filter((lot) => lot.receipt_status === "APPROVED" && lot.inventory_status === "OPENED").length,
    EXPIRY_SOON: alarms.filter((alarm) => ["MANUFACTURER_EXPIRY_SOON", "POST_OPEN_EXPIRY_SOON"].includes(alarm.alert_type)).length,
    EXPIRED: currentLots.filter((lot) => lot.receipt_status === "APPROVED" && lot.inventory_status === "EXPIRED").length,
    EXHAUSTED: currentLots.filter((lot) => lot.receipt_status === "APPROVED" && lot.inventory_status === "EXHAUSTED").length,
    DISPOSED: currentLots.filter((lot) => lot.receipt_status === "APPROVED" && lot.inventory_status === "DISPOSED").length,
    LOW_STOCK: alarms.filter((alarm) => alarm.alert_type === "LOW_STOCK").length,
  };
  return { counts, lots: currentLots, alarms, calculatedAt: new Date().toISOString() };
}

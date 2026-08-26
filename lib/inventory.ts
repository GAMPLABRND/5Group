import { addDays, daysBetween, todayKST } from "@/lib/kst";
import type { InventoryStatus } from "@/types";

export const UOMS = ["mg", "g", "kg", "μL", "mL", "L", "EA"] as const;
export function normalizeQuantity(input: unknown, uom: string, allowZero = false): string {
  const value = String(input ?? "").trim();
  const pattern = uom === "EA" ? /^\d+$/ : /^\d+(?:\.\d{1,3})?$/;
  if (!pattern.test(value)) throw new Error(uom === "EA" ? "EA 단위 수량은 정수로 입력해야 합니다." : "수량은 소수점 이하 3자리까지 입력할 수 있습니다.");
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 0 || (!allowZero && numeric === 0)) throw new Error(allowZero ? "수량은 0 이상이어야 합니다." : "수량은 0보다 커야 합니다.");
  if (uom === "EA") return String(numeric);
  return numeric.toFixed(3).replace(/\.?0+$/, "");
}
export function multiplyQuantity(quantityPerEa: unknown, ea: unknown, uom: string): string {
  const normalizedPerEa = normalizeQuantity(quantityPerEa, uom);
  const normalizedEa = normalizeQuantity(ea, "EA");
  const total = Number(normalizedPerEa) * Number(normalizedEa);
  if (!Number.isFinite(total)) throw new Error("총 재고수량을 계산할 수 없습니다.");
  return normalizeQuantity(uom === "EA" ? String(total) : total.toFixed(3), uom);
}
function scaled(value: string) { return Math.round(Number(value) * 1000); }
function fromScaled(value: number, uom: string) { return uom === "EA" ? String(value / 1000) : (value / 1000).toFixed(3).replace(/\.?0+$/, ""); }
export function subtractQuantity(current: string, used: string, uom: string) {
  const result = scaled(current) - scaled(used);
  if (result < 0) throw new Error("사용수량이 현재 재고수량을 초과하는 경우 사용등록을 저장할 수 없어야 한다.");
  return fromScaled(result, uom);
}
export function quantityLte(left: string, right: string) { return scaled(left) <= scaled(right); }
export function postOpenExpiry(openedDate: string, periodDays: number) { return addDays(openedDate, periodDays); }
export function actualUsableExpiry(manufacturerExpiry: string, openedExpiry?: string) {
  if (!openedExpiry) return manufacturerExpiry;
  return openedExpiry < manufacturerExpiry ? openedExpiry : manufacturerExpiry;
}
export function deriveInventoryStatus(lot: Record<string, string>, today = todayKST()): InventoryStatus {
  if (lot.inventory_status === "DISPOSED") return "DISPOSED";
  if (lot.actual_usable_expiry_date && daysBetween(today, lot.actual_usable_expiry_date) < 0) return "EXPIRED";
  if (Number(lot.current_quantity || "0") === 0) return "EXHAUSTED";
  return lot.opened_at ? "OPENED" : "UNOPENED";
}
export function nextFourDigitCode(rows: Record<string, string>[], field: string, prefix: string) {
  const numbers = rows.map((row) => row[field]).filter((value) => value?.startsWith(prefix)).map((value) => Number(value.slice(prefix.length))).filter(Number.isFinite);
  const next = Math.max(0, ...numbers) + 1;
  if (next > 9999) throw new Error("4자리 순번을 더 이상 부여할 수 없습니다.");
  return `${prefix}${String(next).padStart(4, "0")}`;
}

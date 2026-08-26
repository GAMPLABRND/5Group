import { deriveInventoryStatus } from "@/lib/inventory";
import { todayKST } from "@/lib/kst";
import { getRows } from "@/lib/sheets";

export type LabelPayload = Record<string, string> & { inventory_status: string; barcode_value: string };
export type LedgerTransaction = {
  id: string; transaction_at: string; transaction_type: string; receipt_quantity: string;
  use_quantity: string; current_quantity: string; uom: string; description: string; user: string; status: string;
};
export type LedgerPayload = {
  lot: Record<string, string>;
  transactions: LedgerTransaction[];
  approved: boolean;
};

export async function loadLotsWithCurrentStatus(): Promise<Record<string, string>[]> {
  const lots = await getRows("LOTS");
  return lots.map((lot): Record<string, string> => ({
    ...lot,
    inventory_status: lot.receipt_status === "APPROVED" ? deriveInventoryStatus(lot) : lot.inventory_status,
  }));
}

export function isOfficialLabelEligible(lot: Record<string, string>) {
  const status = lot.receipt_status === "APPROVED" ? deriveInventoryStatus(lot) : lot.inventory_status;
  return lot.receipt_status === "APPROVED" && (status === "UNOPENED" || status === "OPENED");
}

export function toLabelPayload(lot: Record<string, string>): LabelPayload {
  const baseQuantity = Number(lot.base_quantity || "1");
  const currentQuantity = Number(lot.current_quantity || "0");
  const currentEa = baseQuantity > 0 ? currentQuantity / baseQuantity : currentQuantity;
  return {
    ...lot,
    base_quantity: lot.base_quantity || "1",
    current_ea: Number.isInteger(currentEa) ? String(currentEa) : String(Number(currentEa.toFixed(3))),
    inventory_status: deriveInventoryStatus(lot),
    barcode_value: lot.management_no,
  } as LabelPayload;
}

export async function getLabelPayload(managementNo: string) {
  const lots = await loadLotsWithCurrentStatus();
  const lot = lots.find((row) => row.management_no === managementNo);
  if (!lot) throw new Error("라벨 대상 Lot을 찾을 수 없습니다.");
  if (!isOfficialLabelEligible(lot)) {
    throw new Error("승인대기(Pending Approval), 반려(Rejected), 만료(Expired), 소진(Exhausted) 또는 폐기(Disposed) 상태의 Lot은 공식 라벨 출력 대상에서 제외되어야 한다.");
  }
  return toLabelPayload(lot);
}

export async function buildLedger(managementNo: string): Promise<LedgerPayload> {
  const [lots, uses, adjustments, disposals] = await Promise.all([
    getRows("LOTS"), getRows("USAGE"), getRows("ADJUSTMENTS"), getRows("DISPOSALS"),
  ]);
  const lot = lots.find((row) => row.management_no === managementNo);
  if (!lot) throw new Error("관리대장 대상 Lot을 찾을 수 없습니다.");
  const transactions: LedgerTransaction[] = [];
  transactions.push({
    id: `receipt-${lot.id}`,
    transaction_at: lot.created_at || `${lot.receipt_date}T00:00:00+09:00`,
    transaction_type: "입고",
    receipt_quantity: lot.receipt_quantity,
    use_quantity: "",
    current_quantity: lot.receipt_quantity,
    uom: lot.uom,
    description: "입고 등록",
    user: `${lot.created_by_name || ""} (${lot.created_by || ""})`,
    status: lot.receipt_status,
  });
  for (const use of uses.filter((row) => row.management_no === managementNo)) {
    transactions.push({
      id: use.id, transaction_at: use.used_at, transaction_type: "사용", receipt_quantity: "", use_quantity: use.quantity,
      current_quantity: use.post_quantity, uom: use.uom, description: use.status === "INVALID" ? `${use.use_description} (무효: ${use.invalid_reason})` : use.use_description,
      user: `${use.used_by_name || ""} (${use.used_by || ""})`, status: use.status,
    });
  }
  for (const adjustment of adjustments.filter((row) => row.management_no === managementNo && row.status === "APPROVED")) {
    transactions.push({
      id: adjustment.id, transaction_at: adjustment.decided_at, transaction_type: "재고조정", receipt_quantity: "", use_quantity: "",
      current_quantity: adjustment.post_quantity, uom: adjustment.uom, description: adjustment.adjustment_reason,
      user: `${adjustment.decided_by_name || ""} (${adjustment.decided_by || ""})`, status: adjustment.status,
    });
  }
  for (const disposal of disposals.filter((row) => row.management_no === managementNo && row.status === "APPROVED")) {
    transactions.push({
      id: disposal.id, transaction_at: disposal.decided_at, transaction_type: "폐기", receipt_quantity: "", use_quantity: "",
      current_quantity: lot.current_quantity, uom: lot.uom, description: disposal.disposal_reason,
      user: `${disposal.decided_by_name || ""} (${disposal.decided_by || ""})`, status: disposal.status,
    });
  }
  transactions.sort((a, b) => a.transaction_at.localeCompare(b.transaction_at));
  return { lot: { ...lot, inventory_status: lot.receipt_status === "APPROVED" ? deriveInventoryStatus(lot) : lot.inventory_status }, transactions, approved: lot.receipt_status === "APPROVED" };
}

export function ledgerDocumentNo(managementNo: string) { return `RSMS-LEDGER-${managementNo}-${todayKST().replaceAll("-", "")}`; }
export function labelDocumentNo(managementNo: string) { return `RSMS-LABEL-${managementNo}-${todayKST().replaceAll("-", "")}`; }

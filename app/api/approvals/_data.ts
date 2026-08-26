import { getRows } from "@/lib/sheets";
import { deriveInventoryStatus } from "@/lib/inventory";

export type WorkflowType = "RECEIPT" | "ADJUSTMENT" | "DISPOSAL";
export type WorkflowDecision = "PENDING" | "APPROVED" | "REJECTED";

export type ApprovalView = Record<string, string> & {
  id: string;
  request_id: string;
  request_type: WorkflowType;
  target_id: string;
  management_no: string;
  decision: WorkflowDecision;
  item_name: string;
  item_type: string;
  lot_no: string;
  manufacturer_name: string;
  receipt_quantity: string;
  receipt_ea: string;
  base_quantity: string;
  current_quantity: string;
  uom: string;
  receipt_status: string;
  inventory_status: string;
  request_reason: string;
  requested_quantity: string;
  signature_signer: string;
  signature_signed_at: string;
  signature_meaning: string;
};

export async function loadWorkflowRows(): Promise<{
  approvals: Record<string, string>[];
  lots: Record<string, string>[];
  adjustments: Record<string, string>[];
  disposals: Record<string, string>[];
  signatures: Record<string, string>[];
}> {
  const [approvals, lots, adjustments, disposals, signatures] = await Promise.all([
    getRows("APPROVALS"),
    getRows("LOTS"),
    getRows("ADJUSTMENTS"),
    getRows("DISPOSALS"),
    getRows("ESIGNATURES"),
  ]);
  const mergedApprovals = [...approvals];
  for (const row of adjustments) {
    if (!mergedApprovals.some((approval) => approval.request_id === row.request_id || (approval.request_type === "ADJUSTMENT" && approval.target_id === row.id))) {
      mergedApprovals.push({
        id: `synthetic-adjustment-${row.id}`, request_id: row.request_id, request_type: "ADJUSTMENT", target_id: row.id,
        management_no: row.management_no, cycle_no: "1", requested_by: row.requested_by, requested_by_name: row.requested_by_name,
        requested_at: row.requested_at, decision: row.status, decision_reason: row.rejection_reason, decision_by: row.decided_by,
        decision_by_name: row.decided_by_name, decision_at: row.decided_at, signature_id: row.signature_id, synthetic: "true",
      });
    }
  }
  for (const row of disposals) {
    if (!mergedApprovals.some((approval) => approval.request_id === row.request_id || (approval.request_type === "DISPOSAL" && approval.target_id === row.id))) {
      mergedApprovals.push({
        id: `synthetic-disposal-${row.id}`, request_id: row.request_id, request_type: "DISPOSAL", target_id: row.id,
        management_no: row.management_no, cycle_no: "1", requested_by: row.requested_by, requested_by_name: row.requested_by_name,
        requested_at: row.requested_at, decision: row.status, decision_reason: row.rejection_reason, decision_by: row.decided_by,
        decision_by_name: row.decided_by_name, decision_at: row.decided_at, signature_id: row.signature_id, synthetic: "true",
      });
    }
  }
  return { approvals: mergedApprovals, lots, adjustments, disposals, signatures };
}

export function toApprovalView(
  approval: Record<string, string>,
  lots: Record<string, string>[],
  adjustments: Record<string, string>[],
  disposals: Record<string, string>[],
  signatures: Record<string, string>[] = [],
): ApprovalView {
  const requestType = approval.request_type as WorkflowType;
  const lot = lots.find((row) => row.management_no === approval.management_no) ?? {};
  const transaction = requestType === "ADJUSTMENT"
    ? adjustments.find((row) => row.id === approval.target_id || row.request_id === approval.request_id) ?? {}
    : requestType === "DISPOSAL"
      ? disposals.find((row) => row.id === approval.target_id || row.request_id === approval.request_id) ?? {}
      : {};
  const signature = signatures.find((row) => row.id === approval.signature_id || row.request_id === approval.request_id) ?? {};
  return {
    ...approval,
    request_type: requestType,
    decision: approval.decision as WorkflowDecision,
    item_name: lot.item_name ?? "",
    item_type: lot.item_type ?? "",
    lot_no: lot.lot_no ?? "",
    manufacturer_name: lot.manufacturer_name ?? "",
    receipt_quantity: lot.receipt_quantity ?? "",
    receipt_ea: lot.receipt_ea ?? "",
    base_quantity: lot.base_quantity || "1",
    current_quantity: lot.current_quantity ?? "",
    uom: lot.uom ?? "",
    receipt_status: lot.receipt_status ?? "",
    inventory_status: lot.receipt_status === "APPROVED" ? deriveInventoryStatus(lot) : lot.inventory_status ?? "",
    request_reason: requestType === "ADJUSTMENT"
      ? transaction.adjustment_reason ?? ""
      : requestType === "DISPOSAL"
        ? transaction.disposal_reason ?? ""
        : "",
    requested_quantity: requestType === "ADJUSTMENT" ? transaction.adjusted_quantity ?? "" : "",
    signature_signer: signature.signer_user_id ? `${signature.signer_name || ""} (${signature.signer_user_id})` : "",
    signature_signed_at: signature.signed_at ?? "",
    signature_meaning: signature.meaning ?? "",
  } as ApprovalView;
}

export function workflowLabel(type: WorkflowType) {
  return type === "RECEIPT" ? "입고" : type === "ADJUSTMENT" ? "재고조정" : "폐기";
}

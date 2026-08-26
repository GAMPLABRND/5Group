import { NextResponse } from "next/server";
import { getApiSession } from "@/lib/auth";
import { logAudit, newId } from "@/lib/audit";
import { beginIdempotent, completeIdempotent, IdempotencyConflict } from "@/lib/idempotency";
import { deriveInventoryStatus, normalizeQuantity } from "@/lib/inventory";
import { nowISO } from "@/lib/kst";
import { appendRow, getRows, updateRowById } from "@/lib/sheets";
import { loadWorkflowRows, toApprovalView, type WorkflowDecision, type WorkflowType } from "../../_data";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const DENIED = "권한이 없는 화면 또는 기능에 접근을 시도하면 접근이 차단되고 안내 메시지가 표시된 후 메인 화면으로 이동한다.";
type Body = { decision?: string; password?: string; reason?: string; request_id?: string };

function eventAction(type: WorkflowType, decision: Exclude<WorkflowDecision, "PENDING">) {
  if (type === "RECEIPT") return decision === "APPROVED" ? "DATA_RECEIPT_APPROVED_ESIGN" : "DATA_RECEIPT_REJECTED_ESIGN";
  if (type === "ADJUSTMENT") return decision === "APPROVED" ? "DATA_ADJUSTMENT_APPROVED_ESIGN" : "DATA_ADJUSTMENT_REJECTED_ESIGN";
  return decision === "APPROVED" ? "DATA_DISPOSAL_APPROVED_ESIGN" : "DATA_DISPOSAL_REJECTED_ESIGN";
}

export async function POST(request: Request, context: { params: Promise<{ request_id: string }> }) {
  const session = await getApiSession(["APPROVER"]);
  if (!session) return NextResponse.json({ error: DENIED }, { status: 403 });

  let body: Body;
  try { body = await request.json() as Body; }
  catch { return NextResponse.json({ error: "요청 내용을 확인할 수 없습니다." }, { status: 400 }); }
  const { request_id: approvalRequestId } = await context.params;
  const decision = body.decision?.trim().toUpperCase() as WorkflowDecision | undefined;
  const reason = body.reason?.trim() ?? "";
  if (decision !== "APPROVED" && decision !== "REJECTED") return NextResponse.json({ error: "승인 또는 반려를 선택해야 합니다." }, { status: 400 });
  if (!body.request_id?.trim()) return NextResponse.json({ error: "request_id가 필요합니다." }, { status: 400 });

  try {
    const [users, data] = await Promise.all([getRows("USERS"), loadWorkflowRows()]);
    const approval = data.approvals.find((row) => row.request_id === approvalRequestId || row.id === approvalRequestId);
    if (!approval) return NextResponse.json({ error: "승인요청을 찾을 수 없습니다." }, { status: 404 });
    if (approval.decision !== "PENDING") return NextResponse.json({ error: "이미 처리된 승인요청은 다시 승인하거나 반려할 수 없습니다." }, { status: 409 });
    const type = approval.request_type as WorkflowType;
    if (!["RECEIPT", "ADJUSTMENT", "DISPOSAL"].includes(type)) return NextResponse.json({ error: "지원하지 않는 승인요청 유형입니다." }, { status: 400 });
    if (decision === "REJECTED" && !reason) {
      const message = type === "ADJUSTMENT"
        ? "APPROVER가 재고조정 요청을 반려하는 경우 반려사유를 필수로 입력하여야 하며, 해당 반려사유는 요청 기록과 함께 저장되어야 한다."
        : type === "DISPOSAL"
          ? "APPROVER가 폐기 요청을 반려하는 경우 반려사유를 필수로 입력하여야 하며, 해당 반려사유는 요청 기록과 함께 저장되어야 한다."
          : "APPROVER가 반려하는 경우 반려사유를 필수로 입력해야 한다.";
      return NextResponse.json({ error: message }, { status: 400 });
    }
    if (!body.password) return NextResponse.json({ error: "APPROVER가 승인 처리를 실행할 때 현재 로그인한 본인의 비밀번호를 다시 입력해야 한다." }, { status: 400 });
    const user = users.find((row) => row.user_id === session.userId && row.role === "APPROVER" && row.status === "ACTIVE");
    if (!user || user.password !== body.password) {
      return NextResponse.json({ error: "전자서명 비밀번호가 현재 로그인한 APPROVER 계정의 비밀번호와 일치하지 않으면 승인 또는 반려 처리가 수행되지 않아야 한다." }, { status: 401 });
    }
    const lot = data.lots.find((row) => row.id === approval.target_id || row.management_no === approval.management_no);
    if (!lot) return NextResponse.json({ error: "승인 대상 Lot을 찾을 수 없습니다." }, { status: 404 });
    const transaction = type === "ADJUSTMENT"
      ? data.adjustments.find((row) => row.id === approval.target_id || row.request_id === approval.request_id)
      : type === "DISPOSAL"
        ? data.disposals.find((row) => row.id === approval.target_id || row.request_id === approval.request_id)
        : undefined;
    if (type === "RECEIPT" && lot.receipt_status !== "PENDING_APPROVAL") return NextResponse.json({ error: "승인대기(Pending Approval) 상태의 입고 기록만 처리할 수 있습니다." }, { status: 409 });
    if (type !== "RECEIPT" && (!transaction || transaction.status !== "PENDING")) return NextResponse.json({ error: "승인대기 상태의 요청만 처리할 수 있습니다." }, { status: 409 });
    if (type === "ADJUSTMENT" && transaction && lot.pending_adjustment_id !== transaction.id) {
      return NextResponse.json({ error: "현재 Lot의 승인대기 재고조정 요청과 일치하지 않아 처리할 수 없습니다." }, { status: 409 });
    }
    if (type === "DISPOSAL" && transaction && lot.pending_disposal_id !== transaction.id) {
      return NextResponse.json({ error: "현재 Lot의 승인대기 폐기 요청과 일치하지 않아 처리할 수 없습니다." }, { status: 409 });
    }

    const payload = { approval_request_id: approval.request_id, decision, reason };
    const operation = await beginIdempotent({ key: body.request_id, actorId: session.userId, action: `APPROVAL_${type}_${decision}`, payload });
    if (operation.replayed) return NextResponse.json(operation.response);

    const timestamp = nowISO();
    const signatureId = newId();
    const signature = {
      id: signatureId,
      request_id: approval.request_id,
      target_type: type,
      target_id: approval.target_id,
      management_no: approval.management_no,
      signer_user_id: session.userId,
      signer_name: session.name,
      signed_at: timestamp,
      meaning: decision === "APPROVED" ? "Approved" : "Rejected",
      password_verified_at: timestamp,
    };
    const before = {
      request_decision: approval.decision,
      receipt_status: lot.receipt_status,
      inventory_status: lot.inventory_status,
      current_quantity: lot.current_quantity,
    };
    const lotPatch: Record<string, string> = { updated_by: session.userId, updated_at: timestamp };
    const transactionPatch: Record<string, string> = {
      status: decision,
      rejection_reason: decision === "REJECTED" ? reason : "",
      decided_by: session.userId,
      decided_by_name: session.name,
      decided_at: timestamp,
      signature_id: signatureId,
    };

    if (type === "RECEIPT") {
      lotPatch.receipt_status = decision;
      lotPatch.rejection_reason = decision === "REJECTED" ? reason : "";
      if (decision === "APPROVED") {
        lotPatch.current_quantity = lot.receipt_quantity;
        lotPatch.actual_usable_expiry_date = lot.manufacturer_expiry_date;
        lotPatch.inventory_status = deriveInventoryStatus({ ...lot, ...lotPatch, inventory_status: "UNOPENED" });
      }
    } else if (type === "ADJUSTMENT" && transaction) {
      lotPatch.pending_adjustment_id = "";
      if (decision === "APPROVED") {
        const nextQuantity = normalizeQuantity(transaction.adjusted_quantity, lot.uom, true);
        lotPatch.current_quantity = nextQuantity;
        lotPatch.inventory_status = deriveInventoryStatus({ ...lot, current_quantity: nextQuantity });
        transactionPatch.post_quantity = nextQuantity;
      } else {
        transactionPatch.post_quantity = lot.current_quantity;
      }
    } else if (type === "DISPOSAL" && transaction) {
      lotPatch.pending_disposal_id = "";
      lotPatch.inventory_status = decision === "APPROVED" ? "DISPOSED" : transaction.pre_inventory_status;
    }

    await appendRow("ESIGNATURES", signature);
    if (transaction) await updateRowById(type === "ADJUSTMENT" ? "ADJUSTMENTS" : "DISPOSALS", transaction.id, transactionPatch);
    await updateRowById("LOTS", lot.id, lotPatch);
    const approvalRecordId = approval.synthetic === "true" ? newId() : approval.id;
    const approvalPatch = {
      decision,
      decision_reason: decision === "REJECTED" ? reason : "",
      decision_by: session.userId,
      decision_by_name: session.name,
      decision_at: timestamp,
      signature_id: signatureId,
    };
    if (approval.synthetic === "true") {
      await appendRow("APPROVALS", { ...approval, id: approvalRecordId, synthetic: undefined, ...approvalPatch });
    } else {
      await updateRowById("APPROVALS", approval.id, approvalPatch);
    }

    const after = {
      request_decision: decision,
      receipt_status: lotPatch.receipt_status ?? lot.receipt_status,
      inventory_status: lotPatch.inventory_status ?? lot.inventory_status,
      current_quantity: lotPatch.current_quantity ?? lot.current_quantity,
      signature: {
        signer_user_id: session.userId,
        signer_name: session.name,
        signed_at: timestamp,
        meaning: signature.meaning,
      },
    };
    await logAudit({
      category: "DATA",
      actor: { id: session.userId, name: session.name, role: session.role },
      action: eventAction(type, decision),
      target: `${type}:${approval.target_id}|management_number:${approval.management_no}`,
      before,
      after,
      reason: decision === "REJECTED" ? reason : type === "ADJUSTMENT" ? transaction?.adjustment_reason : type === "DISPOSAL" ? transaction?.disposal_reason : "",
    });
    const response = {
      message: "전자서명이 되었습니다.",
      row: toApprovalView({ ...approval, id: approvalRecordId, decision, decision_reason: reason, decision_by: session.userId, decision_by_name: session.name, decision_at: timestamp, signature_id: signatureId }, [{ ...lot, ...lotPatch }], type === "ADJUSTMENT" && transaction ? [{ ...transaction, ...transactionPatch }] : data.adjustments, type === "DISPOSAL" && transaction ? [{ ...transaction, ...transactionPatch }] : data.disposals, [signature]),
      signature: { ...signature, password_verified_at: timestamp },
    };
    await completeIdempotent(operation.id, approvalRecordId, response);
    return NextResponse.json(response);
  } catch (error) {
    console.error("[approvals:decision]", error);
    if (error instanceof IdempotencyConflict) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: error instanceof Error ? error.message : "승인 처리에 실패했습니다. 저장 완료로 처리되지 않았습니다. 다시 시도해 주세요." }, { status: 500 });
  }
}

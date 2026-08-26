"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Banner, Button, Card, DescList, Field, Modal, NoticeBox, PageTitle, Select, StatusBadge, Table, Td, Textarea, TextInput } from "@/components/ui";
import { toKST } from "@/lib/kst";
import { newRequestId } from "@/lib/request-id";
import { STATUS_LABELS, type Role } from "@/types";

type Row = Record<string, string> & {
  id: string; request_id: string; request_type: "RECEIPT" | "ADJUSTMENT" | "DISPOSAL";
  management_no: string; decision: string; item_name: string; item_type: string; lot_no: string;
  manufacturer_name: string; receipt_quantity: string; receipt_ea: string; base_quantity: string; current_quantity: string; uom: string;
  receipt_status: string; inventory_status: string; request_reason: string; requested_quantity: string;
  signature_signer: string; signature_signed_at: string; signature_meaning: string;
};

const TYPE_LABEL = { RECEIPT: "입고", ADJUSTMENT: "재고조정", DISPOSAL: "폐기" } as const;
const WORKFLOW_STATUS_LABELS: Record<string, string> = {
  DRAFT: "임시저장(Draft)", PENDING: "승인대기(Pending Approval)", PENDING_APPROVAL: "승인대기(Pending Approval)",
  APPROVED: "승인완료(Approved)", REJECTED: "반려(Rejected)", UNOPENED: "미개봉(Unopened)", OPENED: "개봉(Opened)",
  EXHAUSTED: "소진(Exhausted)", EXPIRED: "만료(Expired)", DISPOSED: "폐기(Disposed)",
};
const statusLabel = (value: string) => WORKFLOW_STATUS_LABELS[value] ?? STATUS_LABELS[value] ?? value;

export default function ApprovalsClient({ userId, userName, role }: { userId: string; userName: string; role: Role }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [decisionFilter, setDecisionFilter] = useState("PENDING");
  const [typeFilter, setTypeFilter] = useState("");
  const [selected, setSelected] = useState<Row | null>(null);
  const [signDecision, setSignDecision] = useState<"APPROVED" | "REJECTED" | null>(null);
  const [password, setPassword] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    try {
      const query = new URLSearchParams();
      if (decisionFilter) query.set("decision", decisionFilter);
      if (typeFilter) query.set("request_type", typeFilter);
      const response = await fetch(`/api/approvals?${query.toString()}`, { cache: "no-store" });
      const body = await response.json() as { rows?: Row[]; error?: string };
      if (!response.ok) throw new Error(body.error || "승인요청을 조회하지 못했습니다.");
      setRows(body.rows ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "승인요청을 조회하지 못했습니다.");
    } finally { setLoading(false); }
  }, [decisionFilter, typeFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const pendingCount = useMemo(() => rows.filter((row) => row.decision === "PENDING").length, [rows]);

  function beginSign(decision: "APPROVED" | "REJECTED") {
    setSignDecision(decision);
    setPassword("");
    setReason("");
    setError("");
  }

  async function submitDecision() {
    if (!selected || !signDecision || submitting) return;
    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(`/api/approvals/${encodeURIComponent(selected.request_id)}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ request_id: newRequestId(), decision: signDecision, password, reason }),
      });
      const body = await response.json() as { message?: string; error?: string };
      if (!response.ok) throw new Error(body.error || "승인 처리에 실패했습니다.");
      setSuccess(body.message || "전자서명이 되었습니다.");
      setSignDecision(null);
      setSelected(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "승인 처리에 실패했습니다.");
    } finally { setSubmitting(false); }
  }

  const detailItems = selected ? [
    { label: "요청 유형", value: TYPE_LABEL[selected.request_type] },
    { label: "관리번호", value: selected.management_no },
    { label: "품목유형", value: selected.item_type || "해당 없음" },
    { label: "품목명", value: selected.item_name || "해당 없음" },
    { label: "제조사", value: selected.manufacturer_name || "해당 없음" },
    { label: "Lot No.", value: selected.lot_no || "해당 없음" },
    { label: "입고수량 (EA)", value: selected.receipt_ea ? `${selected.receipt_ea} EA` : "해당 없음" },
    { label: "기준 단위", value: selected.base_quantity && selected.uom ? `1 EA당 ${selected.base_quantity} ${selected.uom}` : "해당 없음" },
    { label: "총 입고수량", value: selected.receipt_quantity ? `${selected.receipt_quantity} ${selected.uom}` : "해당 없음" },
    { label: "현재 재고", value: selected.current_quantity ? `${selected.current_quantity} ${selected.uom}` : "해당 없음" },
    { label: "조정 후 수량", value: selected.requested_quantity ? `${selected.requested_quantity} ${selected.uom}` : "해당 없음" },
    { label: selected.request_type === "RECEIPT" ? "입고 상태" : "Lot 입고 상태", value: selected.receipt_status ? statusLabel(selected.receipt_status) : "해당 없음" },
    { label: "재고 상태", value: selected.inventory_status ? statusLabel(selected.inventory_status) : "해당 없음" },
    { label: "요청자", value: `${selected.requested_by_name || ""} (${selected.requested_by || ""})` },
    { label: "요청 일시", value: toKST(selected.requested_at, true) },
    { label: "요청 사유", value: selected.request_reason || "해당 없음", full: true },
    { label: "요청 처리 상태", value: statusLabel(selected.decision) },
    { label: "처리자", value: selected.decision_by ? `${selected.decision_by_name} (${selected.decision_by})` : "해당 없음" },
    { label: "처리 일시", value: selected.decision_at ? toKST(selected.decision_at, true) : "해당 없음" },
    { label: "전자서명자", value: selected.signature_signer || "해당 없음" },
    { label: "전자서명 일시", value: selected.signature_signed_at ? toKST(selected.signature_signed_at, true) : "해당 없음" },
    { label: "서명 의미", value: selected.signature_meaning || "해당 없음" },
    { label: "반려사유", value: selected.decision_reason || "해당 없음", full: true },
  ] : [];

  return (
    <>
      <PageTitle title="승인관리" description="입고, 재고조정과 폐기 요청의 상세를 확인하고 전자서명으로 승인 또는 반려합니다." actions={<Button variant="secondary" onClick={() => void load()} disabled={loading}>새로고침</Button>} />
      <NoticeBox title="전자서명 처리 원칙">APPROVER는 현재 로그인한 본인의 비밀번호를 다시 입력해야 합니다. 처리된 요청과 전자서명 이력은 변경하거나 삭제할 수 없습니다.</NoticeBox>
      {error ? <Banner kind="error">{error}</Banner> : null}
      {success ? <Banner kind="success">{success}</Banner> : null}
      <Card title={`승인요청 목록${decisionFilter === "PENDING" ? ` (${pendingCount}건)` : ""}`}>
        <div className="mb-5 grid gap-4 md:grid-cols-2">
          <Field label="처리상태">
            <Select value={decisionFilter} onChange={(event) => setDecisionFilter(event.target.value)}>
              <option value="">전체</option><option value="PENDING">승인대기</option><option value="APPROVED">승인완료</option><option value="REJECTED">반려</option>
            </Select>
          </Field>
          <Field label="요청유형">
            <Select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
              <option value="">전체</option><option value="RECEIPT">입고</option><option value="ADJUSTMENT">재고조정</option><option value="DISPOSAL">폐기</option>
            </Select>
          </Field>
        </div>
        <Table columns={[
          { label: "요청 일시", width: "200px" }, { label: "유형", width: "100px" }, { label: "관리번호", width: "190px" },
          { label: "품목명", width: "auto" }, { label: "요청자", width: "150px" }, { label: "요청 상태", width: "150px", align: "center" }, { label: "동작", width: "88px", align: "center" },
        ]} empty={loading ? "조회 중입니다." : "조회된 승인요청이 없습니다."}>
          {rows.map((row) => <tr key={row.id}>
            <Td nowrap code>{toKST(row.requested_at, true)}</Td><Td nowrap>{TYPE_LABEL[row.request_type]}</Td><Td code>{row.management_no}</Td>
            <Td clamp={2}>{row.item_name}</Td><Td clamp={2}>{row.requested_by_name} ({row.requested_by})</Td>
            <Td align="center"><StatusBadge value={row.decision} label={statusLabel(row.decision)} /></Td>
            <Td align="center"><Button size="sm" variant="secondary" onClick={() => setSelected(row)}>상세</Button></Td>
          </tr>)}
        </Table>
      </Card>

      <Modal open={Boolean(selected) && !signDecision} title="승인요청 상세" onClose={() => setSelected(null)} size="xl" footer={<>
        <Button variant="secondary" onClick={() => setSelected(null)}>닫기</Button>
        {role === "APPROVER" && selected?.decision === "PENDING" ? <><Button variant="danger" onClick={() => beginSign("REJECTED")}>반려 전자서명</Button><Button onClick={() => beginSign("APPROVED")}>승인 전자서명</Button></> : null}
      </>}>
        <DescList items={detailItems} />
      </Modal>

      <Modal open={Boolean(selected && signDecision)} title={signDecision === "APPROVED" ? "검토 완료 전자서명" : "반려 전자서명"} onClose={() => !submitting && setSignDecision(null)} size="lg" footer={<>
        <Button variant="secondary" onClick={() => setSignDecision(null)} disabled={submitting}>취소</Button>
        <Button variant={signDecision === "REJECTED" ? "danger" : "primary"} onClick={() => void submitDecision()} disabled={submitting}>{submitting ? "처리 중" : signDecision === "APPROVED" ? "검토 완료" : "반려"}</Button>
      </>}>
        <NoticeBox title="전자서명 고지">이 전자서명은 표시된 요청을 검토하고 승인 또는 반려한다는 의미입니다. 본인 비밀번호 확인 후 서명자, 서명 일시와 서명 의미가 영구 기록됩니다.</NoticeBox>
        <div className="mb-5"><DescList cols={1} items={[
          { label: "대상", value: selected ? `${TYPE_LABEL[selected.request_type]} ${selected.management_no}` : "" },
          { label: "서명자", value: `${userName} (${userId}, APPROVER)` },
          { label: "서명 의미", value: signDecision === "APPROVED" ? "Approved, 검토 완료" : "Rejected, 반려" },
        ]} /></div>
        <div className="grid gap-4">
          <Field label="비밀번호 재입력" required><TextInput type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} /></Field>
          {signDecision === "REJECTED" ? <Field label="반려사유" required><Textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} /></Field> : null}
        </div>
      </Modal>
    </>
  );
}

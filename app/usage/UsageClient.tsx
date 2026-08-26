"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Banner, Button, Card, DescList, Field, Modal, PageTitle, Select, StatusBadge, Table, Td, TextInput, Textarea } from "@/components/ui";
import { toKST } from "@/lib/kst";
import { newRequestId } from "@/lib/request-id";
import { STATUS_LABELS } from "@/types";

type Row = Record<string, string>;
type Mode = "open" | "use" | "invalidate" | null;
async function api(url: string, init?: RequestInit) { const response = await fetch(url, { ...init, cache: "no-store", headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } }); const body = await response.json(); if (!response.ok) throw new Error(body.error || "요청에 실패했습니다."); return body; }

export default function UsageClient() {
  const [lots, setLots] = useState<Row[]>([]);
  const [usage, setUsage] = useState<Row[]>([]);
  const [managementNo, setManagementNo] = useState("");
  const [quantity, setQuantity] = useState("");
  const [description, setDescription] = useState("");
  const [invalidReason, setInvalidReason] = useState("");
  const [selectedUse, setSelectedUse] = useState<Row | null>(null);
  const [mode, setMode] = useState<Mode>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const lot = useMemo(() => lots.find((row) => row.management_no === managementNo), [lots, managementNo]);
  const load = useCallback(async () => { try { const body = await api("/api/uses"); setLots(body.lots); setUsage(body.usage); } catch (error) { setMessage({ kind: "error", text: error instanceof Error ? error.message : String(error) }); } }, []);
  // The effect intentionally starts the initial remote read; later reads are manual.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);
  async function execute() {
    if (!mode) return;
    setBusy(true); setMessage(null);
    try {
      if (mode === "open") await api(`/api/lots/${encodeURIComponent(managementNo)}/open`, { method: "POST", body: JSON.stringify({ request_id: newRequestId() }) });
      if (mode === "use") await api(`/api/lots/${encodeURIComponent(managementNo)}/uses`, { method: "POST", body: JSON.stringify({ request_id: newRequestId(), quantity, uom: lot?.uom, use_description: description }) });
      if (mode === "invalidate" && selectedUse) await api(`/api/uses/${encodeURIComponent(selectedUse.id)}/invalidate`, { method: "POST", body: JSON.stringify({ request_id: newRequestId(), invalid_reason: invalidReason }) });
      setMessage({ kind: "success", text: mode === "open" ? "개봉 처리를 기록했습니다." : mode === "use" ? "사용기록과 재고 차감을 저장했습니다." : "사용기록을 무효 처리했습니다. 재고는 되돌리지 않았습니다." });
      setMode(null); setQuantity(""); setDescription(""); setInvalidReason(""); setSelectedUse(null); await load();
    } catch (error) { setMessage({ kind: "error", text: error instanceof Error ? error.message : String(error) }); }
    finally { setBusy(false); }
  }
  return <div>
    <PageTitle title="사용등록" description="승인된 Lot을 한 번 개봉하고, 개봉 상태의 사용기록을 저장하여 재고를 한 번만 차감합니다." actions={<Button variant="secondary" onClick={() => void load()}>새로고침</Button>} />
    {message ? <Banner kind={message.kind}>{message.text}</Banner> : null}
    <Card title="Lot 선택과 작업">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="관리번호" required><Select value={managementNo} onChange={(event) => setManagementNo(event.target.value)}><option value="">선택</option>{lots.map((row) => <option key={row.id} value={row.management_no}>{row.management_no} / {row.item_name} / {STATUS_LABELS[row.inventory_status]}</option>)}</Select></Field>
        <Field label="현재 상태"><TextInput readOnly value={lot ? `${STATUS_LABELS[lot.inventory_status]} / ${lot.current_quantity} ${lot.uom} / ${lot.actual_usable_expiry_date}` : ""} /></Field>
        <Field label="사용수량" required><TextInput inputMode="decimal" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></Field>
        <Field label="UOM"><TextInput readOnly value={lot?.uom || ""} /></Field>
        <div className="md:col-span-2"><Field label="사용내용" required><Textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} /></Field></div>
      </div>
      <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" disabled={!lot || busy} onClick={() => setMode("open")}>개봉 확인</Button><Button disabled={!lot || busy} onClick={() => setMode("use")}>사용등록 확인</Button></div>
    </Card>
    <Card title="내 사용기록">
      <Table columns={[{ label: "사용일시", width: "205px" }, { label: "관리번호", width: "190px" }, { label: "수량", width: "110px", align: "right" }, { label: "사용내용" }, { label: "상태", width: "100px", align: "center" }, { label: "동작", width: "105px", align: "center" }]} empty="사용기록이 없습니다.">
        {usage.map((row) => <tr key={row.id}><Td nowrap code>{toKST(row.used_at, true)}</Td><Td code nowrap>{row.management_no}</Td><Td num>{row.quantity} {row.uom}</Td><Td clamp={2}>{row.use_description}{row.invalid_reason ? ` / 무효사유: ${row.invalid_reason}` : ""}</Td><Td align="center"><StatusBadge value={row.status} label={STATUS_LABELS[row.status]} /></Td><Td align="center">{row.status === "VALID" ? <Button size="sm" variant="danger" onClick={() => { setSelectedUse(row); setMode("invalidate"); }}>무효</Button> : <span className="text-muted">완료</span>}</Td></tr>)}
      </Table>
    </Card>
    <Modal open={Boolean(mode)} title={mode === "open" ? "개봉 처리 확인" : mode === "use" ? "사용등록 확인" : "사용기록 무효 확인"} onClose={() => { if (!busy) setMode(null); }} footer={<><Button variant="secondary" onClick={() => setMode(null)}>취소</Button><Button variant={mode === "invalidate" ? "danger" : "primary"} disabled={busy} onClick={() => void execute()}>{busy ? "처리 중" : "확인"}</Button></>}>
      {mode === "invalidate" ? <Field label="무효사유" required><Textarea rows={3} value={invalidReason} onChange={(event) => setInvalidReason(event.target.value)} /></Field> : <DescList cols={1} items={[{ label: "관리번호", value: managementNo || "미선택" }, { label: "품목", value: lot?.item_name || "미선택" }, { label: "현재 재고", value: lot ? `${lot.current_quantity} ${lot.uom}` : "-" }, ...(mode === "use" ? [{ label: "사용수량", value: `${quantity || "미입력"} ${lot?.uom || ""}` }, { label: "사용내용", value: description || "미입력", full: true }] : [])]} />}
    </Modal>
  </div>;
}

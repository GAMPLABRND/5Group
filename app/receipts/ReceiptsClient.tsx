"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Banner, Button, Card, DescList, Field, Modal, PageTitle, Select, StatusBadge, Table, Td, TextInput, Textarea } from "@/components/ui";
import { newRequestId } from "@/lib/request-id";
import { multiplyQuantity } from "@/lib/inventory";
import { STATUS_LABELS } from "@/types";

type Row = Record<string, string>;
type Data = { receipts: Row[]; options: { items: Row[]; locations: Row[] } };
const EMPTY = { item_id: "", location_id: "", lot_no: "", receipt_date: "", manufacturer_expiry_date: "", receipt_ea: "", post_open_use_period_days: "", correction_reason: "" };

async function api(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, cache: "no-store", headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "요청에 실패했습니다.");
  return body;
}

export default function ReceiptsClient() {
  const [data, setData] = useState<Data>({ receipts: [], options: { items: [], locations: [] } });
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const selectedItem = useMemo(() => data.options.items.find((row) => row.id === form.item_id), [data, form.item_id]);
  const totalQuantity = useMemo(() => {
    if (!selectedItem || !form.receipt_ea) return "";
    try { return multiplyQuantity(selectedItem.base_quantity || "1", form.receipt_ea, selectedItem.base_uom); }
    catch { return ""; }
  }, [form.receipt_ea, selectedItem]);

  const refresh = useCallback(async () => {
    try { setData(await api("/api/receipts")); }
    catch (error) { setMessage({ kind: "error", text: error instanceof Error ? error.message : String(error) }); }
  }, []);
  // The effect intentionally starts the initial remote read; later reads are manual.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void refresh(); }, [refresh]);

  function change(name: string, value: string) { setForm((current) => ({ ...current, [name]: value })); }
  function reset() { setEditing(""); setForm(EMPTY); setConfirm(false); }
  function edit(row: Row) {
    setEditing(row.management_no);
    setForm({ item_id: row.item_id, location_id: row.current_location_id, lot_no: row.lot_no, receipt_date: row.receipt_date, manufacturer_expiry_date: row.manufacturer_expiry_date, receipt_ea: row.receipt_ea || row.receipt_quantity, post_open_use_period_days: row.post_open_use_period_days, correction_reason: "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function save() {
    setBusy(true); setMessage(null);
    try {
      const saved = await api(editing ? `/api/receipts/${encodeURIComponent(editing)}` : "/api/receipts", { method: editing ? "PATCH" : "POST", body: JSON.stringify({ ...form, request_id: newRequestId() }) }) as { receipt: Row };
      await api(`/api/receipts/${encodeURIComponent(saved.receipt.management_no)}/submit`, { method: "POST", body: JSON.stringify({ request_id: newRequestId() }) });
      setMessage({ kind: "success", text: "입고 내용을 등록하고 승인요청했습니다. APPROVER가 승인관리에서 내용을 확인한 후 전자서명합니다." });
      reset(); await refresh();
    } catch (error) { setMessage({ kind: "error", text: error instanceof Error ? error.message : String(error) }); }
    finally { setBusy(false); setConfirm(false); }
  }
  async function submit(managementNo: string) {
    setBusy(true); setMessage(null);
    try { await api(`/api/receipts/${encodeURIComponent(managementNo)}/submit`, { method: "POST", body: JSON.stringify({ request_id: newRequestId() }) }); setMessage({ kind: "success", text: "승인요청을 등록했습니다." }); await refresh(); }
    catch (error) { setMessage({ kind: "error", text: error instanceof Error ? error.message : String(error) }); }
    finally { setBusy(false); }
  }

  return <div>
    <PageTitle title="입고등록" description="등록 내용을 한 번 확인하면 즉시 승인요청되며, APPROVER가 승인관리에서 전자서명합니다." actions={<Button variant="secondary" onClick={() => void refresh()}>새로고침</Button>} />
    {message ? <Banner kind={message.kind}>{message.text}</Banner> : null}
    <Card title={editing ? `${editing} 수정 후 재요청` : "신규 입고 등록"}>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="품목" required><Select value={form.item_id} onChange={(event) => change("item_id", event.target.value)}><option value="">선택</option>{data.options.items.map((row) => <option key={row.id} value={row.id}>{row.item_code} {row.item_name}</option>)}</Select></Field>
        <Field label="품목 자동 표시"><TextInput readOnly value={selectedItem ? `${selectedItem.item_type} / ${selectedItem.detail_category} / 기본 UOM ${selectedItem.base_quantity || "1"} ${selectedItem.base_uom}` : ""} /></Field>
        <Field label="제조사"><TextInput readOnly value={selectedItem?.manufacturer_name || "품목을 선택하면 기준정보의 제조사가 표시됩니다."} /></Field>
        <Field label="보관위치" required><Select value={form.location_id} onChange={(event) => change("location_id", event.target.value)}><option value="">선택</option>{data.options.locations.map((row) => <option key={row.id} value={row.id}>{row.display_path}</option>)}</Select></Field>
        <Field label="Lot No." required><TextInput value={form.lot_no} onChange={(event) => change("lot_no", event.target.value)} /></Field>
        <Field label="입고일" required><TextInput type="date" value={form.receipt_date} onChange={(event) => change("receipt_date", event.target.value)} /></Field>
        <Field label="제조사 유효기간" required><TextInput type="date" value={form.manufacturer_expiry_date} onChange={(event) => change("manufacturer_expiry_date", event.target.value)} /></Field>
        <Field label="입고수량 (EA)" hint={selectedItem && totalQuantity ? `총 재고수량: ${totalQuantity} ${selectedItem.base_uom}` : "0보다 큰 정수로 입력하세요."} required><TextInput type="number" min="1" step="1" value={form.receipt_ea} onChange={(event) => change("receipt_ea", event.target.value)} /></Field>
        <Field label="개봉 후 사용기간 (Day)" required><TextInput type="number" min="1" step="1" value={form.post_open_use_period_days} onChange={(event) => change("post_open_use_period_days", event.target.value)} /></Field>
        {editing && data.receipts.find((row) => row.management_no === editing)?.receipt_status === "REJECTED" ? <Field label="반려 기록 수정사유" required><Textarea rows={3} value={form.correction_reason} onChange={(event) => change("correction_reason", event.target.value)} /></Field> : null}
      </div>
      <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={reset}>초기화</Button><Button disabled={busy} onClick={() => setConfirm(true)}>등록 내용 확인</Button></div>
    </Card>
    <Card title="내 입고기록">
      <Table columns={[{ label: "관리번호", width: "190px" }, { label: "품목", width: "20%" }, { label: "Lot No.", width: "14%" }, { label: "기본 UOM", width: "120px", align: "right" }, { label: "EA", width: "80px", align: "right" }, { label: "총 입고수량", width: "125px", align: "right" }, { label: "상태", width: "150px", align: "center" }, { label: "동작", width: "190px", align: "center" }]} empty="등록한 입고기록이 없습니다.">
        {data.receipts.map((row) => <tr key={row.id}><Td code nowrap>{row.management_no}</Td><Td clamp={2}>{row.item_name}</Td><Td code>{row.lot_no}</Td><Td num>{row.base_quantity || "1"} {row.uom}</Td><Td num>{row.receipt_ea || "-"}</Td><Td num>{row.receipt_quantity} {row.uom}</Td><Td align="center"><StatusBadge value={row.receipt_status} label={STATUS_LABELS[row.receipt_status]} /></Td><Td align="center"><div className="flex justify-center gap-2">{row.receipt_status === "REJECTED" ? <Button size="sm" variant="secondary" onClick={() => edit(row)}>수정 후 재요청</Button> : row.receipt_status === "DRAFT" ? <Button size="sm" disabled={busy} onClick={() => void submit(row.management_no)}>승인요청 재시도</Button> : <span className="text-muted">처리 대기</span>}</div></Td></tr>)}
      </Table>
    </Card>
    <Modal open={confirm} title="입고 등록 및 승인요청 확인" onClose={() => setConfirm(false)} footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>취소</Button><Button disabled={busy} onClick={() => void save()}>{busy ? "등록 중" : "등록하고 승인요청"}</Button></>}>
      <DescList cols={1} items={[{ label: "품목", value: selectedItem?.item_name || "미선택" }, { label: "제조사", value: selectedItem?.manufacturer_name || "미선택" }, { label: "Lot No.", value: form.lot_no || "미입력" }, { label: "입고일", value: form.receipt_date || "미입력" }, { label: "유효기간", value: form.manufacturer_expiry_date || "미입력" }, { label: "기준 단위", value: selectedItem ? `${selectedItem.base_quantity || "1"} ${selectedItem.base_uom}` : "미선택" }, { label: "입고수량 (EA)", value: form.receipt_ea || "미입력" }, { label: "총 재고수량", value: totalQuantity && selectedItem ? `${totalQuantity} ${selectedItem.base_uom}` : "계산 대기" }]} />
    </Modal>
  </div>;
}

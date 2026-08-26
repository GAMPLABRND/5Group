"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Banner, Button, Card, DescList, Field, Modal, PageTitle, Select, StatusBadge, Table, Td, TextInput } from "@/components/ui";
import { STATUS_LABELS } from "@/types";

type Row = Record<string, string>;
const EMPTY = { item_type: "", detail_category: "", item_name: "", manufacturer: "", lot_no: "", management_no: "", receipt_status: "", inventory_status: "", location: "", manufacturer_expiry_from: "", manufacturer_expiry_to: "", actual_expiry_from: "", actual_expiry_to: "" };
export type InventoryFilters = typeof EMPTY;

export default function InventoryClient({ initial = EMPTY }: { initial?: Partial<InventoryFilters> }) {
  const [filters, setFilters] = useState<InventoryFilters>(() => ({ ...EMPTY, ...initial }));
  const [rows, setRows] = useState<Row[]>([]);
  const [selected, setSelected] = useState<Row | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async (current: InventoryFilters) => {
    setError("");
    const query = new URLSearchParams(Object.entries(current).filter(([, value]) => value));
    const response = await fetch(`/api/lots?${query}`, { cache: "no-store" });
    const body = await response.json();
    if (!response.ok) { setError(body.error || "재고를 조회하지 못했습니다."); return; }
    setRows(body.lots);
  }, []);
  // The effect intentionally starts the initial remote read; later reads are manual.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load({ ...EMPTY, ...initial }); }, [initial, load]);
  function change(name: keyof InventoryFilters, value: string) { setFilters((current) => ({ ...current, [name]: value })); }
  function reset() { setFilters(EMPTY); void load(EMPTY); }
  return <div>
    <PageTitle title="재고조회" description="복합 조건과 관리번호 바코드 입력으로 Lot의 현재 투영과 전체 이력을 조회합니다." actions={<Button variant="secondary" onClick={() => void load(filters)}>새로고침</Button>} />
    {error ? <Banner kind="error">{error}</Banner> : null}
    <Card title="조회 조건">
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="품목유형"><Select value={filters.item_type} onChange={(e) => change("item_type", e.target.value)}><option value="">전체</option><option>시약</option><option>표준품</option></Select></Field>
        <Field label="상세구분"><TextInput value={filters.detail_category} onChange={(e) => change("detail_category", e.target.value)} /></Field>
        <Field label="품목명"><TextInput value={filters.item_name} onChange={(e) => change("item_name", e.target.value)} /></Field>
        <Field label="제조사"><TextInput value={filters.manufacturer} onChange={(e) => change("manufacturer", e.target.value)} /></Field>
        <Field label="Lot No."><TextInput value={filters.lot_no} onChange={(e) => change("lot_no", e.target.value)} /></Field>
        <Field label="관리번호 또는 바코드"><TextInput value={filters.management_no} onChange={(e) => change("management_no", e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void load(filters); }} /></Field>
        <Field label="입고 상태"><Select value={filters.receipt_status} onChange={(e) => change("receipt_status", e.target.value)}><option value="">전체</option>{["DRAFT", "PENDING_APPROVAL", "APPROVED", "REJECTED"].map((value) => <option key={value} value={value}>{STATUS_LABELS[value]}</option>)}</Select></Field>
        <Field label="재고 상태"><Select value={filters.inventory_status} onChange={(e) => change("inventory_status", e.target.value)}><option value="">전체</option>{["UNOPENED", "OPENED", "EXHAUSTED", "EXPIRED", "DISPOSED"].map((value) => <option key={value} value={value}>{STATUS_LABELS[value]}</option>)}</Select></Field>
        <Field label="보관위치"><TextInput value={filters.location} onChange={(e) => change("location", e.target.value)} /></Field>
        <Field label="제조사 유효기간 시작"><TextInput type="date" value={filters.manufacturer_expiry_from} onChange={(e) => change("manufacturer_expiry_from", e.target.value)} /></Field>
        <Field label="제조사 유효기간 종료"><TextInput type="date" value={filters.manufacturer_expiry_to} onChange={(e) => change("manufacturer_expiry_to", e.target.value)} /></Field>
        <Field label="실제 사용가능기한 시작"><TextInput type="date" value={filters.actual_expiry_from} onChange={(e) => change("actual_expiry_from", e.target.value)} /></Field>
        <Field label="실제 사용가능기한 종료"><TextInput type="date" value={filters.actual_expiry_to} onChange={(e) => change("actual_expiry_to", e.target.value)} /></Field>
      </div>
      <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={reset}>초기화</Button><Button onClick={() => void load(filters)}>조회</Button></div>
    </Card>
    <Card title={`재고 목록 ${rows.length}건`}>
      <Table columns={[{ label: "관리번호", width: "190px" }, { label: "품목", width: "20%" }, { label: "Lot No.", width: "13%" }, { label: "기본 UOM", width: "120px", align: "right" }, { label: "EA", width: "80px", align: "right" }, { label: "현재 재고", width: "125px", align: "right" }, { label: "재고 상태", width: "120px", align: "center" }, { label: "보관위치", width: "18%" }, { label: "동작", width: "120px", align: "center" }]} empty="조회된 재고가 없습니다.">
        {rows.map((row) => <tr key={row.id}><Td code nowrap>{row.management_no}</Td><Td clamp={2}>{row.item_name}</Td><Td code>{row.lot_no}</Td><Td num>{row.base_quantity || "1"} {row.uom}</Td><Td num>{row.receipt_ea || "-"}</Td><Td num>{row.current_quantity || "-"} {row.uom}</Td><Td align="center"><StatusBadge value={row.inventory_status || row.receipt_status} label={STATUS_LABELS[row.inventory_status || row.receipt_status]} /></Td><Td clamp={2}>{row.current_location_path}</Td><Td align="center"><div className="flex justify-center gap-2"><Button size="sm" variant="secondary" onClick={() => setSelected(row)}>상세</Button><Link className="text-sm underline" href={`/inventory/${encodeURIComponent(row.management_no)}`}>이력</Link></div></Td></tr>)}
      </Table>
    </Card>
    <Modal open={Boolean(selected)} title="Lot 상세" size="xl" onClose={() => setSelected(null)}>{selected ? <DescList items={[{ label: "관리번호", value: selected.management_no }, { label: "품목", value: `${selected.item_code} ${selected.item_name}` }, { label: "품목유형", value: `${selected.item_type} / ${selected.detail_category}` }, { label: "제조사", value: selected.manufacturer_name }, { label: "Lot No.", value: selected.lot_no }, { label: "기본 UOM", value: `${selected.base_quantity || "1"} ${selected.uom}` }, { label: "입고수량 (EA)", value: selected.receipt_ea || "-" }, { label: "총 입고수량", value: `${selected.receipt_quantity} ${selected.uom}` }, { label: "현재 재고", value: `${selected.current_quantity || "-"} ${selected.uom}` }, { label: "입고 상태", value: STATUS_LABELS[selected.receipt_status] }, { label: "재고 상태", value: STATUS_LABELS[selected.inventory_status] }, { label: "제조사 유효기간", value: selected.manufacturer_expiry_date }, { label: "개봉 후 사용기한", value: selected.post_open_expiry_date || "해당 없음" }, { label: "실제 사용가능기한", value: selected.actual_usable_expiry_date }, { label: "보관위치", value: selected.current_location_path, full: true }]} /> : null}</Modal>
  </div>;
}

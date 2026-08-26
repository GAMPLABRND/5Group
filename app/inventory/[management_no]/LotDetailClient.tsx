"use client";

import { useCallback, useEffect, useState } from "react";
import { Banner, Button, Card, DescList, PageTitle, StatusBadge, Table, Td } from "@/components/ui";
import { toKST } from "@/lib/kst";
import { STATUS_LABELS } from "@/types";

type Row = Record<string, string>;
type Detail = { lot: Row; histories: Row[]; msds: Row[] };
const TYPES: Record<string, string> = { APPROVAL: "승인요청 및 처리", OPENING: "개봉", USAGE: "사용", ADJUSTMENT: "재고조정", DISPOSAL: "폐기", LOCATION_MOVE: "보관위치 이동" };
function time(row: Row) { return row.moved_at || row.invalidated_at || row.used_at || row.opened_at || row.decided_at || row.requested_at || row.updated_at || row.created_at || ""; }

export default function LotDetailClient({ managementNo }: { managementNo: string }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => { const response = await fetch(`/api/lots/${encodeURIComponent(managementNo)}`, { cache: "no-store" }); const body = await response.json(); if (!response.ok) setError(body.error || "상세를 조회하지 못했습니다."); else { setDetail(body); setError(""); } }, [managementNo]);
  // The effect intentionally starts the initial remote read; later reads are manual.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);
  return <div><PageTitle title="Lot 상세" description={`${managementNo}의 입고, 승인, 개봉, 사용, 조정, 폐기와 보관위치 이력을 시간 순서로 조회합니다.`} actions={<Button variant="secondary" onClick={() => void load()}>새로고침</Button>} />
    {error ? <Banner kind="error">{error}</Banner> : null}
    {detail ? <><Card title="현재 Lot 투영"><DescList items={[{ label: "관리번호", value: detail.lot.management_no }, { label: "품목", value: `${detail.lot.item_code} ${detail.lot.item_name}` }, { label: "제조사", value: detail.lot.manufacturer_name }, { label: "Lot No.", value: detail.lot.lot_no }, { label: "입고상태", value: <StatusBadge value={detail.lot.receipt_status} label={STATUS_LABELS[detail.lot.receipt_status]} /> }, { label: "재고상태", value: <StatusBadge value={detail.lot.inventory_status} label={STATUS_LABELS[detail.lot.inventory_status]} /> }, { label: "현재 재고", value: `${detail.lot.current_quantity || "-"} ${detail.lot.uom}` }, { label: "실제 사용가능기한", value: detail.lot.actual_usable_expiry_date }, { label: "현재 보관위치", value: detail.lot.current_location_path, full: true }, { label: "반려사유", value: detail.lot.rejection_reason || "해당 없음", full: true }]} /></Card>
    <Card title="전체 이력"><Table columns={[{ label: "발생일시", width: "210px" }, { label: "이력 유형", width: "150px" }, { label: "상태", width: "140px", align: "center" }, { label: "수량", width: "120px", align: "right" }, { label: "사용자", width: "140px" }, { label: "내용과 사유" }]} empty="이력이 없습니다.">{detail.histories.map((row, index) => <tr key={`${row.history_type}-${row.id}-${index}`}><Td nowrap code>{time(row) ? toKST(time(row), true) : "-"}</Td><Td>{TYPES[row.history_type] || row.history_type}</Td><Td align="center"><StatusBadge value={row.status || row.decision || row.resulting_status || ""} label={STATUS_LABELS[row.status || row.decision || row.resulting_status] || "기록"} /></Td><Td num>{row.quantity || row.adjusted_quantity || row.pre_quantity || "-"} {row.uom || ""}</Td><Td clamp={2}>{row.moved_by_name || row.used_by_name || row.opened_by_name || row.decision_by_name || row.requested_by_name || "-"}</Td><Td clamp={2}>{row.move_reason || row.use_description || row.adjustment_reason || row.disposal_reason || row.decision_reason || row.invalid_reason || "-"}</Td></tr>)}</Table></Card>
    {detail.msds.length ? <Card title="MSDS 자료"><ul className="space-y-2">{detail.msds.map((row) => <li key={row.id}><a className="underline" href={row.reference_url} target="_blank" rel="noreferrer">{row.document_name}</a></li>)}</ul></Card> : null}</> : null}
  </div>;
}

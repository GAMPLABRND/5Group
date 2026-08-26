"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Banner, Button, Card, DescList, NoticeBox, PageTitle, Select, StatusBadge, Table, Td } from "@/components/ui";
import { toKST } from "@/lib/kst";
import { STATUS_LABELS } from "@/types";

type Lot = Record<string, string>;
type Transaction = { id: string; transaction_at: string; transaction_type: string; receipt_quantity: string; use_quantity: string; current_quantity: string; uom: string; description: string; user: string; status: string };
type Ledger = { lot: Lot; transactions: Transaction[]; approved: boolean };
const RECEIPT_LABELS: Record<string, string> = { DRAFT: "임시저장(Draft)", PENDING_APPROVAL: "승인대기(Pending Approval)", APPROVED: "승인완료(Approved)", REJECTED: "반려(Rejected)" };
const EXPORT_LINK_CLASS = "inline-flex min-h-11 items-center justify-center rounded-md border border-hairline bg-canvas px-4 text-sm font-semibold text-ink hover:bg-surface-soft";

export default function LedgersClient() {
  const [type, setType] = useState("");
  const [rows, setRows] = useState<Lot[]>([]);
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/print/ledgers${type ? `?item_type=${encodeURIComponent(type)}` : ""}`, { cache: "no-store" });
      const body = await response.json() as { rows?: Lot[]; error?: string };
      if (!response.ok) throw new Error(body.error || "관리대장 목록을 불러오지 못했습니다.");
      setRows(body.rows ?? []);
    } catch (err) { setError(err instanceof Error ? err.message : "관리대장 목록을 불러오지 못했습니다."); }
    finally { setLoading(false); }
  }, [type]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const typeQuery = type ? `?item_type=${encodeURIComponent(type)}` : "";

  async function view(managementNo: string) {
    setError("");
    try {
      const response = await fetch(`/api/print/ledgers/${encodeURIComponent(managementNo)}`, { cache: "no-store" });
      const body = await response.json() as { ledger?: Ledger; error?: string };
      if (!response.ok || !body.ledger) throw new Error(body.error || "관리대장을 불러오지 못했습니다.");
      setLedger(body.ledger);
    } catch (err) { setError(err instanceof Error ? err.message : "관리대장을 불러오지 못했습니다."); }
  }

  return <>
    <PageTitle title="관리대장" description="시약과 표준품의 입고, 사용, 조정과 현재 재고 이력을 관리번호별로 조회하고 인쇄합니다." actions={<div className="flex flex-wrap justify-end gap-2">
      <a className={EXPORT_LINK_CLASS} href={`/api/export/inventory${typeQuery}`}>재고 Excel 저장</a>
      <a className={EXPORT_LINK_CLASS} href={`/api/export/ledger${typeQuery}`}>관리대장 Excel 저장</a>
      <Button variant="secondary" onClick={() => void load()} disabled={loading}>새로고침</Button>
    </div>} />
    <NoticeBox title="관리대장 구성">시약은 시약 관리대장, 표준품은 표준품 관리대장으로 표시합니다. 출력물에는 CI, 문서번호, 출력자, 출력 일시와 서명란을 포함합니다.</NoticeBox>
    {error ? <Banner kind="error">{error}</Banner> : null}
    <Card title="관리대장 대상 Lot">
      <div className="mb-5 max-w-sm"><Select aria-label="품목유형" value={type} onChange={(event) => setType(event.target.value)}><option value="">전체 품목유형</option><option value="시약">시약</option><option value="표준품">표준품</option></Select></div>
      <Table columns={[
        { label: "관리번호", width: "190px" }, { label: "품목유형", width: "100px" }, { label: "품목명", width: "auto" }, { label: "Lot No.", width: "150px" },
        { label: "현재 재고", width: "130px", align: "right" }, { label: "입고 상태", width: "120px", align: "center" }, { label: "동작", width: "88px", align: "center" },
      ]} empty={loading ? "조회 중입니다." : "조회된 Lot이 없습니다."}>
        {rows.map((row) => <tr key={row.id}><Td code>{row.management_no}</Td><Td nowrap>{row.item_type}</Td><Td clamp={2}>{row.item_name}</Td><Td code>{row.lot_no}</Td><Td num>{row.current_quantity || "0"} {row.uom}</Td><Td align="center"><StatusBadge value={row.receipt_status} label={RECEIPT_LABELS[row.receipt_status] ?? STATUS_LABELS[row.receipt_status] ?? row.receipt_status} /></Td><Td align="center"><Button size="sm" variant="secondary" onClick={() => void view(row.management_no)}>조회</Button></Td></tr>)}
      </Table>
    </Card>
    {ledger ? <Card title={`${ledger.lot.item_type === "표준품" ? "표준품" : "시약"} 관리대장`}>
      {!ledger.approved ? <Banner kind="warn">승인완료 전 기록으로 DRAFT 관리대장입니다.</Banner> : null}
      <DescList items={[
        { label: "관리번호", value: ledger.lot.management_no }, { label: "품목명", value: ledger.lot.item_name }, { label: "제조사", value: ledger.lot.manufacturer_name },
        { label: "Lot No.", value: ledger.lot.lot_no }, { label: "유효기간", value: ledger.lot.manufacturer_expiry_date }, { label: "보관위치", value: ledger.lot.current_location_path },
        { label: "보관조건", value: `${ledger.lot.storage_condition}${ledger.lot.storage_condition_detail ? ` (${ledger.lot.storage_condition_detail})` : ""}`, full: true },
      ]} />
      <div className="mt-5"><Table columns={[
        { label: "거래 일시", width: "200px" }, { label: "구분", width: "90px" }, { label: "입고수량", width: "110px", align: "right" }, { label: "사용수량", width: "110px", align: "right" },
        { label: "현재 재고", width: "110px", align: "right" }, { label: "사용내용과 사유", width: "auto" }, { label: "사용자", width: "160px" },
      ]} empty="거래 이력이 없습니다.">
        {ledger.transactions.map((row) => <tr key={row.id}><Td nowrap code>{toKST(row.transaction_at, true)}</Td><Td nowrap>{row.transaction_type}</Td><Td num>{row.receipt_quantity ? `${row.receipt_quantity} ${row.uom}` : ""}</Td><Td num>{row.use_quantity ? `${row.use_quantity} ${row.uom}` : ""}</Td><Td num>{row.current_quantity} {row.uom}</Td><Td clamp={2}>{row.description}</Td><Td clamp={2}>{row.user}</Td></tr>)}
      </Table></div>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <a className={EXPORT_LINK_CLASS} href={`/api/export/usage_history?management_no=${encodeURIComponent(ledger.lot.management_no)}`}>사용이력 Excel 저장</a>
        <a className={EXPORT_LINK_CLASS} href={`/api/export/ledger?item_type=${encodeURIComponent(ledger.lot.item_type)}&management_no=${encodeURIComponent(ledger.lot.management_no)}`}>선택 관리대장 Excel 저장</a>
        <Link className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-5 text-sm font-semibold text-on-primary" href={`/print/ledgers/${encodeURIComponent(ledger.lot.management_no)}`}>인쇄 화면</Link>
      </div>
    </Card> : null}
  </>;
}

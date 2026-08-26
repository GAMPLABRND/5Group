import Link from "next/link";
import { Banner, DocTable, PrintHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { nowKST, toKST } from "@/lib/kst";
import PrintAction from "../../PrintAction";
import { buildLedger, ledgerDocumentNo } from "../../_data";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function LedgerPrintPage({ params }: { params: Promise<{ management_no: string }> }) {
  const session = await requireRole(["ADMIN", "TESTER", "APPROVER"]);
  const { management_no } = await params;
  const managementNo = decodeURIComponent(management_no);
  const ledger = await buildLedger(managementNo);
  const docNo = ledgerDocumentNo(managementNo);
  const lot = ledger.lot;
  return <>
    <div className="no-print mb-3 flex justify-end"><Link className="inline-flex min-h-11 items-center justify-center rounded-md border border-hairline bg-canvas px-5 text-sm font-semibold text-ink hover:bg-surface-soft" href="/ledgers">닫기</Link></div>
    <PrintAction endpoint={`/api/print/ledgers/${encodeURIComponent(managementNo)}`} label="관리대장 인쇄" />
    <article className="print-area print-landscape relative bg-white p-5 text-black">
      {!ledger.approved ? <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[92px] font-semibold text-black/10">DRAFT</div> : null}
      <PrintHeader title={`${lot.item_type === "표준품" ? "표준품" : "시약"} 관리대장`} docNo={docNo} printedBy={`${session.name} (${session.userId})`} printedAt={nowKST(true)} />
      {!ledger.approved ? <Banner kind="warn">승인완료 전 기록입니다. 공식 관리대장이 아니며 DRAFT로 출력됩니다.</Banner> : null}
      <DocTable columns={[{ label: "관리번호", width: "18%" }, { label: "품목명", width: "22%" }, { label: "제조사", width: "15%" }, { label: "Lot No.", width: "15%" }, { label: "유효기간", width: "12%" }, { label: "보관위치", width: "18%" }]}>
        <tr><td>{lot.management_no}</td><td>{lot.item_name}</td><td>{lot.manufacturer_name}</td><td>{lot.lot_no}</td><td>{lot.manufacturer_expiry_date}</td><td>{lot.current_location_path}</td></tr>
      </DocTable>
      <div className="my-3 text-[11px]">보관조건: {lot.storage_condition}{lot.storage_condition_detail ? ` (${lot.storage_condition_detail})` : ""}</div>
      <DocTable columns={[
        { label: "거래 일시", width: "17%" }, { label: "구분", width: "8%" }, { label: "입고수량", width: "10%", align: "right" }, { label: "사용수량", width: "10%", align: "right" },
        { label: "현재 재고", width: "10%", align: "right" }, { label: "사용내용과 사유", width: "27%" }, { label: "사용자", width: "18%" },
      ]}>
        {ledger.transactions.map((row) => <tr key={row.id}><td>{toKST(row.transaction_at, true)}</td><td>{row.transaction_type}</td><td className="text-right">{row.receipt_quantity ? `${row.receipt_quantity} ${row.uom}` : ""}</td><td className="text-right">{row.use_quantity ? `${row.use_quantity} ${row.uom}` : ""}</td><td className="text-right">{row.current_quantity} {row.uom}</td><td>{row.description}</td><td>{row.user}</td></tr>)}
      </DocTable>
      <div className="mt-5 grid grid-cols-2 border-[1.5px] border-black text-[11px]">
        <div className="min-h-20 border-r-[1.5px] border-black p-2"><div className="font-semibold">검토자 서명</div></div>
        <div className="min-h-20 p-2"><div className="font-semibold">승인자 서명</div></div>
      </div>
    </article>
  </>;
}

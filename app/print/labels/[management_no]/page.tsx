import { Banner, DescList, PrintHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { nowKST } from "@/lib/kst";
import Barcode from "@/app/labels/Barcode";
import PrintAction from "../../PrintAction";
import { getLabelPayload, labelDocumentNo } from "../../_data";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function LabelPrintPage({ params }: { params: Promise<{ management_no: string }> }) {
  const session = await requireRole(["ADMIN", "TESTER", "APPROVER"]);
  const { management_no } = await params;
  const managementNo = decodeURIComponent(management_no);
  const label = await getLabelPayload(managementNo);
  const docNo = labelDocumentNo(managementNo);
  return <>
    {session.role === "TESTER" ? <PrintAction endpoint={`/api/labels/${encodeURIComponent(managementNo)}/print`} label="공식 라벨 인쇄" /> : <div className="no-print"><Banner kind="info">현재 역할은 라벨 미리보기만 가능하며 공식 출력은 TESTER만 수행할 수 있습니다.</Banner></div>}
    <article className="print-area mx-auto max-w-[760px] bg-white p-6 text-black">
      <PrintHeader title="시약 및 표준품 공식 라벨" docNo={docNo} printedBy={`${session.name} (${session.userId})`} printedAt={nowKST(true)} />
      <div className="rounded-none border-[1.5px] border-black p-5">
        <DescList cols={1} items={[
          { label: "관리번호", value: label.management_no }, { label: "품목유형", value: label.item_type }, { label: "품목명", value: label.item_name },
          { label: "제조사", value: label.manufacturer_name }, { label: "Lot No.", value: label.lot_no }, { label: "현재 재고", value: `${label.current_ea} EA (EA당 ${label.base_quantity} ${label.uom})` },
          { label: "보관위치", value: label.current_location_path }, { label: "보관조건", value: `${label.storage_condition}${label.storage_condition_detail ? ` (${label.storage_condition_detail})` : ""}` },
          { label: "제조사 유효기간", value: label.manufacturer_expiry_date },
          ...(label.inventory_status === "OPENED" ? [{ label: "개봉일", value: label.opened_at.slice(0, 10) }, { label: "실제 사용가능기한", value: label.actual_usable_expiry_date }] : []),
        ]} />
        <div className="mt-6 border-t border-black pt-4"><Barcode value={label.barcode_value} /></div>
      </div>
    </article>
  </>;
}

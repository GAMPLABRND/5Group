"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Barcode from "./Barcode";
import { Banner, Button, Card, DescList, Modal, NoticeBox, PageTitle, StatusBadge, Table, Td } from "@/components/ui";
import { STATUS_LABELS, type Role } from "@/types";

type LabelRow = Record<string, string> & { inventory_status: string; barcode_value: string };
const INVENTORY_LABELS: Record<string, string> = { UNOPENED: "미개봉(Unopened)", OPENED: "개봉(Opened)", EXHAUSTED: "소진(Exhausted)", EXPIRED: "만료(Expired)", DISPOSED: "폐기(Disposed)" };

export default function LabelsClient({ role }: { role: Role }) {
  const [rows, setRows] = useState<LabelRow[]>([]);
  const [selected, setSelected] = useState<LabelRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/labels", { cache: "no-store" });
      const body = await response.json() as { rows?: LabelRow[]; error?: string };
      if (!response.ok) throw new Error(body.error || "라벨 대상 목록을 조회하지 못했습니다.");
      setRows(body.rows ?? []);
    } catch (err) { setError(err instanceof Error ? err.message : "라벨 대상 목록을 조회하지 못했습니다."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  return <>
    <PageTitle title="라벨 출력" description="승인완료이고 미개봉 또는 개봉 상태인 Lot만 공식 라벨을 미리보기하고 출력합니다." actions={<Button variant="secondary" onClick={() => void load()} disabled={loading}>새로고침</Button>} />
    <NoticeBox title="공식 라벨 출력조건">승인대기, 반려, 만료, 소진 또는 폐기 상태의 Lot은 공식 라벨 대상에서 제외됩니다. 미리보기와 출력 시 서버가 최신 상태를 다시 검사합니다.</NoticeBox>
    {error ? <Banner kind="error">{error}</Banner> : null}
    <Card title="공식 라벨 대상">
      <Table columns={[
        { label: "관리번호", width: "190px" }, { label: "품목유형", width: "100px" }, { label: "품목명", width: "auto" },
        { label: "Lot No.", width: "150px" }, { label: "현재 재고", width: "130px", align: "right" }, { label: "상태", width: "110px", align: "center" }, { label: "동작", width: "88px", align: "center" },
      ]} empty={loading ? "조회 중입니다." : "출력 가능한 Lot이 없습니다."}>
        {rows.map((row) => <tr key={row.id}><Td code>{row.management_no}</Td><Td nowrap>{row.item_type}</Td><Td clamp={2}>{row.item_name}</Td><Td code>{row.lot_no}</Td><Td num>{row.current_ea} EA</Td><Td align="center"><StatusBadge value={row.inventory_status} label={INVENTORY_LABELS[row.inventory_status] ?? STATUS_LABELS[row.inventory_status] ?? row.inventory_status} /></Td><Td align="center"><Button size="sm" variant="secondary" onClick={() => setSelected(row)}>미리보기</Button></Td></tr>)}
      </Table>
    </Card>
    <Modal open={Boolean(selected)} title="공식 라벨 미리보기" onClose={() => setSelected(null)} size="lg" footer={<>
      <Button variant="secondary" onClick={() => setSelected(null)}>닫기</Button>
      {selected && role === "TESTER" ? <Link className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-5 text-sm font-semibold text-on-primary" href={`/print/labels/${encodeURIComponent(selected.management_no)}`}>출력 화면</Link> : null}
    </>}>
      {selected ? <div className="rounded-lg border-[1.5px] border-black bg-white p-5 text-black">
        <DescList cols={1} items={[
          { label: "관리번호", value: selected.management_no }, { label: "품목유형", value: selected.item_type }, { label: "품목명", value: selected.item_name },
          { label: "제조사", value: selected.manufacturer_name }, { label: "Lot No.", value: selected.lot_no }, { label: "현재 재고", value: `${selected.current_ea} EA (EA당 ${selected.base_quantity} ${selected.uom})` },
          { label: "보관위치", value: selected.current_location_path }, { label: "보관조건", value: `${selected.storage_condition}${selected.storage_condition_detail ? ` (${selected.storage_condition_detail})` : ""}` },
          { label: "제조사 유효기간", value: selected.manufacturer_expiry_date },
          ...(selected.inventory_status === "OPENED" ? [{ label: "개봉일", value: selected.opened_at?.slice(0, 10) }, { label: "실제 사용가능기한", value: selected.actual_usable_expiry_date }] : []),
        ]} />
        <div className="mt-5"><Barcode value={selected.barcode_value} /></div>
      </div> : null}
      {role !== "TESTER" ? <div className="mt-4"><Banner kind="info">현재 역할은 라벨 미리보기만 가능하며 공식 출력은 TESTER만 수행할 수 있습니다.</Banner></div> : null}
    </Modal>
  </>;
}

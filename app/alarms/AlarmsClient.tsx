"use client";

import { useState } from "react";
import type { AlarmRow, AlertType } from "@/app/alarms/model";
import { ALERT_LABELS } from "@/app/alarms/model";
import { Banner, Button, Card, DescList, Field, Modal, PageTitle, Select, StatusBadge, Table, Td, TextInput } from "@/components/ui";
import { toKST } from "@/lib/kst";
import { STATUS_LABELS } from "@/types";

type AlarmFilters = { alert_type?: string; item_name?: string; management_no?: string; location?: string };
const ALERT_FILTER_LABELS = { EXPIRY_SOON: "유효기간 임박 전체", ...ALERT_LABELS } as const;

export default function AlarmsClient({ initial, initialRows }: { initial: AlarmFilters; initialRows: AlarmRow[] }) {
  const [filters, setFilters] = useState<AlarmFilters>(initial);
  const [rows, setRows] = useState<AlarmRow[]>(initialRows);
  const [selected, setSelected] = useState<AlarmRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = async (query: AlarmFilters) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      Object.entries(query).forEach(([key, value]) => { if (value?.trim()) params.set(key, value.trim()); });
      const response = await fetch(`/api/alarms?${params.toString()}`, { cache: "no-store" });
      const body = (await response.json()) as { rows?: AlarmRow[]; error?: string };
      if (!response.ok) throw new Error(body.error || "알람을 조회하지 못했습니다.");
      setRows(body.rows ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "알람을 조회하지 못했습니다.");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    const empty = { alert_type: "", item_name: "", management_no: "", location: "" };
    setFilters(empty);
    void load(empty);
  };

  return (
    <div>
      <PageTitle
        title="알람"
        description="제조사 유효기간, 개봉 후 사용기한, 만료와 최소 재고 기준을 현재 KST 날짜로 다시 계산합니다."
        actions={<Button type="button" variant="secondary" onClick={() => void load(filters)} disabled={loading}>새로고침</Button>}
      />
      {error ? <Banner kind="error">{error}</Banner> : null}
      <Card title="조회 조건">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Field label="알람 유형">
            <Select value={filters.alert_type ?? ""} onChange={(event) => setFilters({ ...filters, alert_type: event.target.value })}>
              <option value="">전체</option>
              {Object.entries(ALERT_FILTER_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </Field>
          <Field label="품목명"><TextInput value={filters.item_name ?? ""} onChange={(event) => setFilters({ ...filters, item_name: event.target.value })} /></Field>
          <Field label="관리번호"><TextInput value={filters.management_no ?? ""} onChange={(event) => setFilters({ ...filters, management_no: event.target.value })} /></Field>
          <Field label="보관위치"><TextInput value={filters.location ?? ""} onChange={(event) => setFilters({ ...filters, location: event.target.value })} /></Field>
        </div>
        <div className="mt-5 flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={reset}>초기화</Button>
          <Button type="button" onClick={() => void load(filters)} disabled={loading}>{loading ? "조회 중" : "조회"}</Button>
        </div>
      </Card>
      <Card title={`현재 알람 ${rows.length}건`}>
        <Table
          columns={[
            { label: "알람 유형", width: "150px" },
            { label: "품목명" },
            { label: "관리번호", width: "170px" },
            { label: "기한", width: "140px", nowrap: false },
            { label: "잔여일", width: "105px", align: "right", nowrap: false },
            { label: "현재 재고", width: "110px", align: "right" },
            { label: "재고 상태", width: "105px", align: "center" },
            { label: "상세", width: "88px", align: "center" },
          ]}
          empty={loading ? "알람을 조회하고 있습니다." : "현재 조건에 해당하는 알람이 없습니다."}
        >
          {rows.map((row) => (
            <tr key={row.id}>
              <Td clamp={2}>{ALERT_LABELS[row.alert_type as AlertType] ?? row.alert_type}</Td>
              <Td clamp={2}>{row.item_name}</Td>
              <Td code nowrap>{row.management_no}</Td>
              <Td code>{row.expiry_date || "해당 없음"}</Td>
              <Td num>{row.remaining_days === null ? "해당 없음" : `${row.remaining_days}일`}</Td>
              <Td num nowrap>{row.current_quantity} {row.uom}</Td>
              <Td align="center"><StatusBadge value={row.inventory_status} label={row.inventory_status === "LOW_STOCK" ? "재고 부족" : STATUS_LABELS[row.inventory_status] ?? row.inventory_status} /></Td>
              <Td align="center"><Button type="button" size="sm" variant="secondary" onClick={() => setSelected(row)}>상세</Button></Td>
            </tr>
          ))}
        </Table>
      </Card>
      {selected ? (
        <Modal open title="알람 상세" size="xl" onClose={() => setSelected(null)} footer={<Button type="button" variant="secondary" onClick={() => setSelected(null)}>닫기</Button>}>
          <DescList items={[
            { label: "알람 유형", value: ALERT_LABELS[selected.alert_type] },
            { label: "품목명", value: selected.item_name },
            { label: "관리번호", value: selected.management_no },
            { label: "Lot No.", value: selected.lot_no || "해당 없음" },
            { label: "기한", value: selected.expiry_date || "해당 없음" },
            { label: "잔여일", value: selected.remaining_days === null ? "해당 없음" : `${selected.remaining_days}일` },
            { label: "현재 재고", value: `${selected.current_quantity} ${selected.uom}` },
            { label: "보관위치", value: selected.location },
            { label: "재고 상태", value: STATUS_LABELS[selected.inventory_status] ?? selected.inventory_status },
            { label: "계산 일시", value: toKST(selected.calculated_at, true) },
            { label: "판정 내용", value: selected.detail, full: true },
          ]} />
        </Modal>
      ) : null}
    </div>
  );
}

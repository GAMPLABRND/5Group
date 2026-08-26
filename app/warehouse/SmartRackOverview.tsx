"use client";

import { useMemo, useState } from "react";
import { Button, Modal, StatusBadge, TextInput } from "@/components/ui";
import { toKST } from "@/lib/kst";
import { STATUS_LABELS } from "@/types";
import { buildRackCells, cellRisk, riskCounts, type RackCell, type RackLayout, type RackRisk, type WarehouseLocation, type WarehouseRow } from "./rack-model";

const RISK_STYLE: Record<RackRisk, string> = {
  danger: "border-red-300 bg-red-100 text-red-950 hover:bg-red-200",
  warning: "border-amber-300 bg-amber-100 text-amber-950 hover:bg-amber-200",
  normal: "border-emerald-300 bg-emerald-100 text-emerald-950 hover:bg-emerald-200",
  empty: "border-line bg-surface-soft text-ink-muted hover:bg-surface-strong",
};

const SUMMARY_STYLE = {
  total: "border-brand-teal/25 bg-brand-teal text-white",
  danger: "border-red-200 bg-red-50 text-red-900",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  normal: "border-emerald-200 bg-emerald-50 text-emerald-900",
} as const;

function currentStockBreakdown(lot: WarehouseRow) {
  const baseQuantity = Number(lot.base_quantity || "1");
  const currentQuantity = Number(lot.current_quantity || "0");
  if (!Number.isFinite(baseQuantity) || baseQuantity <= 0 || !Number.isFinite(currentQuantity)) {
    return `${lot.current_quantity || "0"} ${lot.uom}`;
  }
  const currentEa = currentQuantity / baseQuantity;
  const formattedEa = Number.isInteger(currentEa) ? String(currentEa) : String(Number(currentEa.toFixed(3)));
  return `${lot.base_quantity || "1"} ${lot.uom} × ${formattedEa} EA = ${lot.current_quantity || "0"} ${lot.uom}`;
}

function CellButton({ cell, todayKst, selected, compact, onSelect }: { cell: RackCell; todayKst: string; selected?: boolean; compact?: boolean; onSelect: (cell: RackCell) => void }) {
  const risk = cellRisk(cell, todayKst);
  const counts = riskCounts(cell.lots, todayKst);
  const position = `${cell.column}열 ${cell.level}단`;
  const tooltip = `${position}\n총 Lot ${cell.lots.length}건\n위험 ${counts.danger}건 · 주의 ${counts.warning}건 · 정상 ${counts.normal}건`;
  return <button
    type="button"
    title={tooltip}
    aria-label={`${tooltip.replaceAll("\n", ", ")}${selected ? ", 현재 선택" : ""}`}
    onClick={() => onSelect(cell)}
    className={`group relative flex ${compact ? "min-h-16" : "min-h-20"} min-w-[76px] flex-col items-center justify-center rounded-md border px-2 py-2 text-center transition focus:outline-none focus:ring-2 focus:ring-ink focus:ring-offset-2 ${RISK_STYLE[risk]} ${selected ? "ring-2 ring-ink ring-offset-2" : ""}`}
  >
    <span className="text-[11px] font-bold">{position}</span>
    <span className="mt-1 text-[15px] font-semibold">{cell.lots.length}건</span>
    <span role="tooltip" className="pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 z-30 hidden w-48 -translate-x-1/2 rounded-md bg-surface-dark px-3 py-2 text-left text-[11px] font-medium leading-5 text-white shadow-modal group-hover:block group-focus-visible:block">
      <strong className="block text-xs">{position}</strong>
      <span className="block">총 Lot {cell.lots.length}건</span>
      <span className="block">위험 {counts.danger} · 주의 {counts.warning} · 정상 {counts.normal}</span>
    </span>
  </button>;
}

function RackGrid({ layout, locations, todayKst, selectedKey, compact, onSelect }: { layout: RackLayout; locations: WarehouseLocation[]; todayKst: string; selectedKey?: string; compact?: boolean; onSelect: (cell: RackCell) => void }) {
  const cells = useMemo(() => buildRackCells(layout, locations), [layout, locations]);
  const byPosition = useMemo(() => new Map(cells.map((cell) => [`${cell.column}\u0000${cell.level}`, cell])), [cells]);
  const minWidth = 54 + layout.columns.length * (compact ? 82 : 90);
  return <div className="overflow-x-auto pb-2 pt-16">
    <div className="grid gap-2" style={{ gridTemplateColumns: `52px repeat(${layout.columns.length}, minmax(${compact ? 76 : 84}px, 1fr))`, minWidth }}>
      <div aria-hidden="true" />
      {layout.columns.map((column) => <div key={column} className="flex items-center justify-center text-xs font-bold text-ink-muted">{column}열</div>)}
      {layout.levels.map((level) => <div key={level} className="contents">
        <div className="flex items-center justify-center text-xs font-bold text-ink-muted">{level}단</div>
        {layout.columns.map((column) => { const cell = byPosition.get(`${column}\u0000${level}`)!; return <CellButton key={cell.key} cell={cell} todayKst={todayKst} selected={cell.key === selectedKey} compact={compact} onSelect={onSelect} />; })}
      </div>)}
    </div>
  </div>;
}

export default function SmartRackOverview({ layouts, locations, lots, todayKst, onShowHistory }: { layouts: RackLayout[]; locations: WarehouseLocation[]; lots: WarehouseRow[]; todayKst: string; onShowHistory?: (managementNo: string) => void }) {
  const [selection, setSelection] = useState<{ layout: RackLayout; cell: RackCell } | null>(null);
  const [query, setQuery] = useState("");
  const summary = useMemo(() => riskCounts(lots, todayKst), [lots, todayKst]);
  const byWarehouse = useMemo(() => layouts.reduce((groups, layout) => {
    const group = groups.get(layout.warehouse) ?? [];
    group.push(layout);
    groups.set(layout.warehouse, group);
    return groups;
  }, new Map<string, RackLayout[]>()), [layouts]);
  const selectedLots = useMemo(() => {
    if (!selection) return [];
    const normalized = query.trim().toLowerCase();
    return selection.cell.lots.filter((lot) => !normalized || lot.item_name.toLowerCase().includes(normalized) || lot.lot_no.toLowerCase().includes(normalized));
  }, [query, selection]);

  function selectOverview(layout: RackLayout, cell: RackCell) {
    setSelection({ layout, cell });
    setQuery("");
  }

  function switchCell(cell: RackCell) {
    setSelection((current) => current ? { ...current, cell } : current);
  }

  return <>
    <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {([
        ["total", "전체", summary.total], ["danger", "위험", summary.danger], ["warning", "주의", summary.warning], ["normal", "정상", summary.normal],
      ] as const).map(([key, label, value]) => <div key={key} className={`rounded-lg border p-5 ${SUMMARY_STYLE[key]}`}><div className="text-sm font-semibold opacity-80">{label}</div><div className="mt-1 text-[30px] font-semibold leading-none">{value}건</div></div>)}
    </div>

    <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-hairline bg-surface-soft px-4 py-3 text-xs text-body">
      <span className="font-bold text-ink">셀 대표색</span>
      <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-sm bg-red-200" />만료 또는 D-30 이내</span>
      <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-sm bg-amber-200" />D-31~90</span>
      <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-sm bg-emerald-200" />D-91 이상</span>
      <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-sm bg-surface-strong" />유효 Lot 없음</span>
      <span className="ml-auto text-ink-muted">폐기 Lot은 대표색과 요약 건수에서 제외</span>
    </div>

    <div className="space-y-8">
      {[...byWarehouse.entries()].map(([warehouse, rackLayouts]) => <section key={warehouse}>
        <div className="mb-3 flex items-end justify-between gap-3"><div><h2 className="text-[21px] font-semibold text-ink">{warehouse}</h2><p className="mt-1 text-sm text-muted">{rackLayouts.length}개 Rack · 열/단 셀을 선택하면 Lot 상세를 확인합니다.</p></div></div>
        <div className="grid w-full grid-cols-1 gap-5">
          {rackLayouts.map((layout) => <article key={`${layout.warehouse}-${layout.rack}`} className="w-full min-w-0 rounded-lg border border-hairline bg-white p-5">
            <div className="flex items-center justify-between gap-3"><div><h3 className="text-[18px] font-semibold text-ink">Rack {layout.rack}</h3><p className="mt-1 text-xs text-muted">{layout.levels.length}단 × {layout.columns.length}열</p></div><span className="rounded-pill bg-surface-card px-3 py-1 text-xs font-semibold">높은 단부터 표시</span></div>
            <RackGrid layout={layout} locations={locations} todayKst={todayKst} onSelect={(cell) => selectOverview(layout, cell)} />
          </article>)}
        </div>
      </section>)}
    </div>

    <Modal open={Boolean(selection)} title={selection ? `${selection.layout.warehouse} · Rack ${selection.layout.rack} 상세` : "Rack 상세"} size="xl" onClose={() => setSelection(null)} footer={<Button variant="secondary" onClick={() => setSelection(null)}>닫기</Button>}>
      {selection ? <div className="grid max-h-[calc(100vh-10rem)] gap-6 overflow-y-auto pr-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(320px,0.95fr)]">
        <section className="min-w-0 rounded-lg border border-hairline bg-surface-soft p-4">
          <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Rack {selection.layout.rack} 위치 선택</h3><span className="text-xs font-semibold text-primary">{selection.cell.column}열 {selection.cell.level}단 선택</span></div>
          <RackGrid layout={selection.layout} locations={locations} todayKst={todayKst} selectedKey={selection.cell.key} compact onSelect={switchCell} />
        </section>
        <section className="min-w-0">
          <div className="mb-4"><h3 className="text-[17px] font-semibold text-ink">{selection.cell.column}열 {selection.cell.level}단 Lot</h3><p className="mt-1 text-xs text-muted">셀 전환은 현재 조회 데이터만 사용하며 서버를 다시 호출하지 않습니다.</p></div>
          <TextInput aria-label="선택 위치 Lot 검색" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="품목명 또는 Lot No. 검색" />
          <div className="mt-4 max-h-[460px] space-y-3 overflow-y-auto pr-1">
            {selectedLots.length ? selectedLots.map((lot) => <article key={lot.id} className="rounded-lg border border-hairline bg-white p-4">
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="cell-code text-xs text-ink-muted">{lot.management_no}</div><h4 className="mt-1 break-words text-[15px] font-semibold text-ink">{lot.item_name}</h4><div className="mt-1 text-xs text-body">Lot No. {lot.lot_no}</div></div><StatusBadge value={lot.inventory_status} label={STATUS_LABELS[lot.inventory_status] ?? lot.inventory_status} /></div>
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-md bg-surface-soft p-3 text-xs"><div><dt className="font-semibold text-ink-muted">제조사</dt><dd className="mt-0.5 break-words text-ink">{lot.manufacturer_name}</dd></div><div><dt className="font-semibold text-ink-muted">현재 재고</dt><dd className="mt-0.5 break-words font-semibold text-ink">{currentStockBreakdown(lot)}</dd></div><div className="col-span-2"><dt className="font-semibold text-ink-muted">실제 사용가능기한</dt><dd className="mt-0.5 text-ink">{lot.actual_usable_expiry_date || "해당 없음"}</dd></div></dl>
              <div className="mt-3 flex flex-wrap items-end justify-between gap-2 border-t border-line pt-3 text-xs text-muted"><span>마지막 위치 이동일: {lot.last_location_moved_at ? toKST(lot.last_location_moved_at, true) : "이동이력 없음"}</span>{onShowHistory && lot.last_location_moved_at ? <button type="button" className="font-semibold text-ink underline" onClick={() => { onShowHistory(lot.management_no); setSelection(null); }}>이동이력 보기</button> : null}</div>
            </article>) : <div className="rounded-lg border border-dashed border-line px-4 py-10 text-center text-sm text-muted">검색 조건에 맞는 Lot이 없습니다.</div>}
          </div>
        </section>
      </div> : null}
    </Modal>
  </>;
}

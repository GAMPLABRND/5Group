"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Banner, Button, Card, DescList, Field, Modal, PageTitle, Select, StatusBadge, Table, Td, TextInput, Textarea } from "@/components/ui";
import { toKST } from "@/lib/kst";
import { newRequestId } from "@/lib/request-id";
import { STATUS_LABELS } from "@/types";
import SmartRackOverview from "./SmartRackOverview";
import type { RackLayout, WarehouseLocation, WarehouseRow } from "./rack-model";

type WarehouseResponse = {
  hierarchy: WarehouseLocation[];
  locations: WarehouseRow[];
  lots: WarehouseRow[];
  moves: WarehouseRow[];
  rack_layouts: RackLayout[];
  layout_source: string;
  rack_settings: { cell_capacity: number | null };
  today_kst: string;
};

async function api(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, cache: "no-store", headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "요청에 실패했습니다.");
  return body;
}

export default function WarehouseClient({ canMove }: { canMove: boolean }) {
  const [hierarchy, setHierarchy] = useState<WarehouseLocation[]>([]);
  const [locations, setLocations] = useState<WarehouseRow[]>([]);
  const [lots, setLots] = useState<WarehouseRow[]>([]);
  const [moves, setMoves] = useState<WarehouseRow[]>([]);
  const [rackLayouts, setRackLayouts] = useState<RackLayout[]>([]);
  const [todayKst, setTodayKst] = useState("");
  const [layoutSource, setLayoutSource] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<WarehouseRow[]>([]);
  const [moveLot, setMoveLot] = useState<WarehouseRow | null>(null);
  const [toLocationId, setToLocationId] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [historyManagementNo, setHistoryManagementNo] = useState("");
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const target = useMemo(() => locations.find((row) => row.id === toLocationId), [locations, toLocationId]);

  const load = useCallback(async () => {
    try {
      const body = await api("/api/warehouse") as WarehouseResponse;
      setHierarchy(body.hierarchy);
      setLocations(body.locations);
      setLots(body.lots);
      setMoves(body.moves);
      setRackLayouts(body.rack_layouts);
      setTodayKst(body.today_kst);
      setLayoutSource(body.layout_source);
      setResults(body.lots);
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : String(error) });
    }
  }, []);

  // The effect intentionally starts the initial remote read; later reads are manual.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  async function search() {
    try {
      const body = await api(`/api/warehouse/search?q=${encodeURIComponent(query)}`);
      setResults(body.results);
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : String(error) });
    }
  }

  async function move() {
    if (!moveLot) return;
    setBusy(true);
    setMessage(null);
    try {
      await api(`/api/lots/${encodeURIComponent(moveLot.management_no)}/location-moves`, { method: "POST", body: JSON.stringify({ request_id: newRequestId(), to_location_id: toLocationId, move_reason: reason }) });
      setMessage({ kind: "success", text: "보관위치 이동이력과 현재 보관위치를 저장했습니다." });
      setMoveLot(null);
      setToLocationId("");
      setReason("");
      await load();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(false);
    }
  }

  function showHistory(managementNo: string) {
    setHistoryManagementNo(managementNo);
    window.setTimeout(() => document.getElementById("location-move-history")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }

  return <div>
    <PageTitle title="창고 모니터링" description="창고, Rack, 열, 단 계층별 배치와 Lot의 현재 위치 및 이동이력을 조회합니다." actions={<Button variant="secondary" onClick={() => void load()}>새로고침</Button>} />
    {message ? <Banner kind={message.kind}>{message.text}</Banner> : null}
    {layoutSource === "DEMO_SEED" ? <Banner kind="info">현재 랙 규격은 UI 검증용 데모 설정입니다. 자동배치와 셀 수용량 제한은 적용하지 않습니다.</Banner> : null}

    <Card title="스마트랙 위치 계층과 배치">
      {rackLayouts.length && todayKst ? <SmartRackOverview layouts={rackLayouts} locations={hierarchy} lots={lots} todayKst={todayKst} onShowHistory={showHistory} /> : <div className="py-10 text-center text-sm text-muted">랙 배치정보를 조회하고 있습니다.</div>}
    </Card>

    <Card title="품목과 Lot 위치 검색">
      <div className="mb-4 flex gap-2"><TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="품목명, Lot No. 또는 관리번호" onKeyDown={(event) => { if (event.key === "Enter") void search(); }} /><Button onClick={() => void search()}>검색</Button><Button variant="secondary" onClick={() => { setQuery(""); setResults(lots); }}>초기화</Button></div>
      <Table columns={[{ label: "관리번호", width: "190px" }, { label: "품목", width: "25%" }, { label: "Lot No.", width: "16%" }, { label: "현재 위치" }, { label: "상태", width: "110px", align: "center" }, { label: "동작", width: "100px", align: "center" }]} empty="검색 결과가 없습니다.">
        {results.map((row) => <tr key={row.id}><Td code nowrap>{row.management_no}</Td><Td clamp={2}>{row.item_name}</Td><Td code>{row.lot_no}</Td><Td clamp={2}>{row.current_location_path}</Td><Td align="center"><StatusBadge value={row.inventory_status} label={STATUS_LABELS[row.inventory_status]} /></Td><Td align="center">{canMove && row.inventory_status !== "DISPOSED" ? <Button size="sm" onClick={() => setMoveLot(row)}>이동</Button> : <span className="text-muted">조회만</span>}</Td></tr>)}
      </Table>
    </Card>

    <div id="location-move-history" className="scroll-mt-6">
      <Card title="보관위치 이동이력">
        {historyManagementNo ? <div className="mb-4 flex items-center justify-between gap-3 rounded-md border border-primary/25 bg-primary-soft px-4 py-3 text-sm"><span><strong>{historyManagementNo}</strong> 이동이력을 강조 표시합니다.</span><Button size="sm" variant="secondary" onClick={() => setHistoryManagementNo("")}>강조 해제</Button></div> : null}
        <Table columns={[{ label: "이동일시", width: "205px" }, { label: "관리번호", width: "190px" }, { label: "이전 위치", width: "22%" }, { label: "새 위치", width: "22%" }, { label: "이동자", width: "120px" }, { label: "사유" }]} empty="이동이력이 없습니다.">
          {moves.map((row) => <tr key={row.id} className={historyManagementNo === row.management_no ? "bg-primary-soft" : ""}><Td code nowrap>{toKST(row.moved_at, true)}</Td><Td code nowrap>{row.management_no}</Td><Td clamp={2}>{row.from_location_path}</Td><Td clamp={2}>{row.to_location_path}</Td><Td>{row.moved_by_name}</Td><Td clamp={2}>{row.move_reason}</Td></tr>)}
        </Table>
      </Card>
    </div>

    <Modal open={Boolean(moveLot)} title="보관위치 변경 등록" onClose={() => setMoveLot(null)} footer={<><Button variant="secondary" onClick={() => setMoveLot(null)}>취소</Button><Button disabled={busy} onClick={() => void move()}>{busy ? "저장 중" : "이동 저장"}</Button></>}>
      <DescList cols={1} items={[{ label: "관리번호", value: moveLot?.management_no || "" }, { label: "현재 위치", value: moveLot?.current_location_path || "" }, { label: "새 위치", value: target?.display_path || "미선택" }]} />
      <div className="mt-4 space-y-4"><Field label="새 보관위치" required><Select value={toLocationId} onChange={(event) => setToLocationId(event.target.value)}><option value="">선택</option>{locations.filter((row) => row.active_status === "ACTIVE" && row.id !== moveLot?.current_location_id).map((row) => <option key={row.id} value={row.id}>{row.display_path}</option>)}</Select></Field><Field label="이동사유" required><Textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} /></Field></div>
    </Modal>
  </div>;
}

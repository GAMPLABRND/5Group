"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Banner, Button, Card, DescList, Field, Modal, NoticeBox, PageTitle, Select, StatusBadge, Table, Td, Textarea, TextInput } from "@/components/ui";
import { toKST } from "@/lib/kst";
import { newRequestId } from "@/lib/request-id";

type Row = Record<string, string>;
type Data = { items: Row[]; manufacturers: Row[]; locations: Row[]; msds: Row[] };
type Kind = "item" | "manufacturer" | "location" | "msds";
export type MasterDataSection = "items" | "manufacturers" | "locations";
const EMPTY: Data = { items: [], manufacturers: [], locations: [], msds: [] };
const ITEM_INITIAL: Row = { item_type: "시약", detail_category: "일반시약", item_name: "", manufacturer_id: "", base_uom: "mL", base_quantity: "1", storage_condition: "실온(15~25℃)", storage_condition_detail: "", maximum_opened_quantity: "", minimum_stock_quantity: "", msds_document_name: "", msds_reference_url: "", active_status: "ACTIVE" };
const MFR_INITIAL: Row = { manufacturer_name: "", active_status: "ACTIVE" };
const LOCATION_INITIAL: Row = { warehouse: "", rack: "", column: "", level: "", active_status: "ACTIVE" };

function roleStatus(value: string) { return value === "ACTIVE" ? "활성" : "비활성"; }
function visible(row: Row, query: string) { return !query || Object.values(row).some((value) => value.toLowerCase().includes(query.toLowerCase())); }

function itemDisplay(row: Row) { return [row.item_code, row.item_name].filter(Boolean).join(" · "); }
function dateTime(value: string) { return value ? toKST(value, true) : ""; }

function detailItems(kind: Kind, row: Row, items: Row[]) {
  const itemById = Object.fromEntries(items.map((item) => [item.id, itemDisplay(item)]));
  const definitions: Record<Kind, { key: string; label: string; value?: (value: string) => string }[]> = {
    item: [
      { key: "item_code", label: "품목코드" }, { key: "item_type", label: "품목유형" }, { key: "detail_category", label: "상세구분" },
      { key: "item_name", label: "품목명" }, { key: "manufacturer_name", label: "제조사" }, { key: "base_uom", label: "단위" }, { key: "base_quantity", label: "1 EA당 수량" }, { key: "storage_condition", label: "보관조건" },
      { key: "storage_condition_detail", label: "보관조건 상세내용" }, { key: "maximum_opened_quantity", label: "동일 품목 총 개봉 수량 한도" },
      { key: "minimum_stock_quantity", label: "최소 재고수량" }, { key: "active_status", label: "상태", value: roleStatus },
      { key: "created_by", label: "등록자" }, { key: "created_at", label: "등록일시", value: dateTime }, { key: "updated_by", label: "수정자" }, { key: "updated_at", label: "수정일시", value: dateTime },
    ],
    manufacturer: [
      { key: "manufacturer_name", label: "제조사명" }, { key: "active_status", label: "상태", value: roleStatus },
      { key: "created_by", label: "등록자" }, { key: "created_at", label: "등록일시", value: dateTime }, { key: "updated_by", label: "수정자" }, { key: "updated_at", label: "수정일시", value: dateTime },
    ],
    location: [
      { key: "warehouse", label: "창고" }, { key: "rack", label: "Rack" }, { key: "column", label: "열(Column)" }, { key: "level", label: "단(Level)" },
      { key: "display_path", label: "보관위치 경로" }, { key: "active_status", label: "상태", value: roleStatus },
      { key: "created_by", label: "등록자" }, { key: "created_at", label: "등록일시", value: dateTime }, { key: "updated_by", label: "수정자" }, { key: "updated_at", label: "수정일시", value: dateTime },
    ],
    msds: [
      { key: "item_id", label: "품목", value: (value) => itemById[value] || "연결된 품목 정보 없음" }, { key: "document_name", label: "문서명" },
      { key: "reference_url", label: "MSDS URL" }, { key: "registered_by", label: "등록자" }, { key: "registered_at", label: "등록일시", value: dateTime }, { key: "active_status", label: "상태", value: roleStatus },
    ],
  };
  return definitions[kind]
    .map(({ key, label, value }) => ({ label, value: value ? value(row[key] || "") : row[key] || "" }))
    .filter((item) => item.value);
}

const SECTION_META: Record<MasterDataSection, { title: string; description: string; placeholder: string }> = {
  items: { title: "품목등록", description: "품목 기준정보와 연결된 MSDS 참조를 함께 등록하고 조회합니다.", placeholder: "품목코드 또는 품목명" },
  manufacturers: { title: "제조사등록", description: "제조사 기준정보를 등록하고 조회합니다.", placeholder: "제조사명" },
  locations: { title: "보관위치등록", description: "창고, Rack, 열과 단으로 구성된 보관위치를 등록하고 조회합니다.", placeholder: "창고 또는 보관위치 경로" },
};

export default function MasterDataClient({ canEdit, section }: { canEdit: boolean; section: MasterDataSection }) {
  const [data, setData] = useState<Data>(EMPTY);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [item, setItem] = useState<Row>(ITEM_INITIAL);
  const [manufacturer, setManufacturer] = useState<Row>(MFR_INITIAL);
  const [location, setLocation] = useState<Row>(LOCATION_INITIAL);
  const [detail, setDetail] = useState<{ kind: Kind; row: Row } | null>(null);
  const [editing, setEditing] = useState<{ kind: Kind; row: Row } | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/master-data", { cache: "no-store" });
      const body = await response.json() as Data & { error?: string };
      if (!response.ok) throw new Error(body.error ?? "기준정보 조회에 실패했습니다.");
      setData(body);
    } catch (error) { setNotice({ kind: "error", text: error instanceof Error ? error.message : "기준정보 조회에 실패했습니다." }); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const filtered = useMemo(() => ({
    items: data.items.filter((row) => visible(row, query)),
    manufacturers: data.manufacturers.filter((row) => visible(row, query)),
    locations: data.locations.filter((row) => visible(row, query)),
    msds: data.msds.filter((row) => visible(row, query)),
  }), [data, query]);
  const locationsByWarehouse = useMemo(() => {
    const groups = new Map<string, Row[]>();
    const rows = [...filtered.locations].sort((left, right) =>
      left.warehouse.localeCompare(right.warehouse, "ko") ||
      left.rack.localeCompare(right.rack, "ko", { numeric: true }) ||
      left.column.localeCompare(right.column, "ko", { numeric: true }) ||
      left.level.localeCompare(right.level, "ko", { numeric: true }),
    );
    for (const row of rows) {
      const warehouse = row.warehouse || "미지정 창고";
      groups.set(warehouse, [...(groups.get(warehouse) ?? []), row]);
    }
    return [...groups.entries()];
  }, [filtered.locations]);

  async function mutate(url: string, method: "POST" | "PATCH", payload: Row) {
    setSaving(true); setNotice(null);
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify({ ...payload, request_id: newRequestId() }) });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "저장에 실패했습니다.");
      setNotice({ kind: "success", text: "기준정보가 저장되었습니다." });
      setEditing(null); setReason("");
      await load();
      return true;
    } catch (error) { setNotice({ kind: "error", text: error instanceof Error ? error.message : "저장에 실패했습니다." }); return false; }
    finally { setSaving(false); }
  }

  async function create(event: FormEvent, kind: Kind, values: Row) {
    event.preventDefault();
    const plural = kind === "item" ? "items" : kind === "manufacturer" ? "manufacturers" : kind === "location" ? "locations" : "msds";
    if (await mutate(`/api/master-data/${plural}`, "POST", values)) {
      if (kind === "item") setItem(ITEM_INITIAL);
      if (kind === "manufacturer") setManufacturer(MFR_INITIAL);
      if (kind === "location") setLocation(LOCATION_INITIAL);
    }
  }

  function patchEditing(key: string, value: string) {
    setEditing((current) => current ? { ...current, row: { ...current.row, [key]: value } } : current);
  }

  async function saveEdit() {
    if (!editing) return;
    const plural = editing.kind === "item" ? "items" : editing.kind === "manufacturer" ? "manufacturers" : editing.kind === "location" ? "locations" : "msds";
    await mutate(`/api/master-data/${plural}/${editing.row.id}`, "PATCH", { ...editing.row, change_reason: reason });
  }

  const meta = SECTION_META[section];
  return (
    <>
      <PageTitle title={meta.title} description={meta.description} actions={<Button variant="secondary" onClick={() => void load()} disabled={loading}>{loading ? "조회 중" : "새로고침"}</Button>} />
      <NoticeBox title={canEdit ? "관리자 변경 권한" : "읽기 전용 권한"}>{canEdit ? "모든 수정과 상태 변경에는 사유가 필요하며 물리 삭제 없이 변경 전후 값이 감사추적에 기록됩니다." : "사용자와 검토자는 기준정보를 조회할 수 있으며 등록, 수정, 상태 변경은 관리자만 수행합니다."}</NoticeBox>
      {notice ? <Banner kind={notice.kind}>{notice.text}</Banner> : null}
      <Card title="조회 조건">
        <div className="flex flex-col gap-3 md:flex-row md:items-end">
          <div className="flex-1"><Field label="검색"><TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder={meta.placeholder} /></Field></div>
          <Button variant="secondary" onClick={() => setQuery("")}>초기화</Button>
        </div>
      </Card>

      {canEdit ? (
        <>
          {section === "items" ? <Card title="품목 등록">
            <form onSubmit={(event) => void create(event, "item", item)} className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <Field label="품목유형" required><Select value={item.item_type} onChange={(event) => setItem({ ...item, item_type: event.target.value, detail_category: event.target.value === "시약" ? "일반시약" : "RS" })}><option>시약</option><option>표준품</option></Select></Field>
              <Field label="상세구분" required><Select value={item.detail_category} onChange={(event) => setItem({ ...item, detail_category: event.target.value })}>{(item.item_type === "시약" ? ["표준시약", "일반시약"] : ["RS", "IRS", "WS", "HPRS"]).map((value) => <option key={value}>{value}</option>)}</Select></Field>
              <Field label="품목명" required><TextInput value={item.item_name} onChange={(event) => setItem({ ...item, item_name: event.target.value })} /></Field>
              <Field label="제조사" required><Select value={item.manufacturer_id} onChange={(event) => setItem({ ...item, manufacturer_id: event.target.value })}><option value="">선택</option>{data.manufacturers.filter((row) => row.active_status === "ACTIVE").map((row) => <option key={row.id} value={row.id}>{row.manufacturer_name}</option>)}</Select></Field>
              <Field label="단위" required><Select value={item.base_uom} onChange={(event) => setItem({ ...item, base_uom: event.target.value })}>{["mg", "g", "kg", "μL", "mL", "L", "EA"].map((value) => <option key={value}>{value}</option>)}</Select></Field>
              <Field label="1 EA당 수량" required><TextInput inputMode="decimal" value={item.base_quantity} onChange={(event) => setItem({ ...item, base_quantity: event.target.value })} /></Field>
              <Field label="보관조건" required><Select value={item.storage_condition} onChange={(event) => setItem({ ...item, storage_condition: event.target.value })}>{["실온(15~25℃)", "냉장(2~8℃)", "냉동(-20℃ 이하)", "기타"].map((value) => <option key={value}>{value}</option>)}</Select></Field>
              <Field label="보관조건 상세내용" required={item.storage_condition === "기타"}><TextInput value={item.storage_condition_detail} onChange={(event) => setItem({ ...item, storage_condition_detail: event.target.value })} disabled={item.storage_condition !== "기타"} /></Field>
              <Field label="동일 품목 총 개봉 수량 한도" hint="비워 두면 한도를 적용하지 않습니다."><TextInput inputMode="decimal" value={item.maximum_opened_quantity} onChange={(event) => setItem({ ...item, maximum_opened_quantity: event.target.value })} /></Field>
              <Field label="최소 재고수량" hint="비워 두면 재고 부족 알람을 적용하지 않습니다."><TextInput inputMode="decimal" value={item.minimum_stock_quantity} onChange={(event) => setItem({ ...item, minimum_stock_quantity: event.target.value })} /></Field>
              <Field label="MSDS 문서명" hint="MSDS를 함께 등록할 때 URL과 같이 입력합니다."><TextInput value={item.msds_document_name} onChange={(event) => setItem({ ...item, msds_document_name: event.target.value })} /></Field>
              <Field label="MSDS URL" hint="http 또는 https 주소를 입력합니다."><TextInput type="url" value={item.msds_reference_url} onChange={(event) => setItem({ ...item, msds_reference_url: event.target.value })} placeholder="https://" /></Field>
              <div className="md:col-span-2 lg:col-span-4 flex justify-end"><Button type="submit" disabled={saving}>품목 등록</Button></div>
            </form>
          </Card> : null}
          {section === "manufacturers" ? <Card title="제조사 등록">
            <form onSubmit={(event) => void create(event, "manufacturer", manufacturer)} className="flex flex-col gap-4 md:flex-row md:items-end"><div className="flex-1"><Field label="제조사명" required><TextInput value={manufacturer.manufacturer_name} onChange={(event) => setManufacturer({ ...manufacturer, manufacturer_name: event.target.value })} /></Field></div><Button type="submit" disabled={saving}>제조사 등록</Button></form>
          </Card> : null}
          {section === "locations" ? <Card title="보관위치 등록">
            <form onSubmit={(event) => void create(event, "location", location)} className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {(["warehouse", "rack", "column", "level"] as const).map((key) => <Field key={key} label={key === "warehouse" ? "창고" : key === "rack" ? "Rack" : key === "column" ? "열(Column)" : "단(Level)"} required><TextInput value={location[key]} onChange={(event) => setLocation({ ...location, [key]: event.target.value })} /></Field>)}
              <div className="md:col-span-2 lg:col-span-4 flex justify-end"><Button type="submit" disabled={saving}>보관위치 등록</Button></div>
            </form>
          </Card> : null}
        </>
      ) : null}

      {section === "items" ? <Card title="품목 목록">
        <Table columns={[{ label: "품목코드", width: "120px" }, { label: "유형과 상세", width: "150px" }, { label: "품목명" }, { label: "제조사", width: "145px" }, { label: "단위", width: "80px" }, { label: "1 EA당 수량", width: "120px", align: "right" }, { label: "보관조건", width: "170px" }, { label: "상태", width: "90px", align: "center" }, { label: "동작", width: "130px", align: "center" }]} empty="등록된 품목이 없습니다.">{filtered.items.map((row) => <tr key={row.id}><Td code nowrap>{row.item_code}</Td><Td>{row.item_type} / {row.detail_category}</Td><Td clamp={2}>{row.item_name}</Td><Td clamp={2}>{row.manufacturer_name || "미지정"}</Td><Td code nowrap>{row.base_uom}</Td><Td num>{row.base_quantity || "1"} {row.base_uom}</Td><Td clamp={2}>{row.storage_condition}{row.storage_condition_detail ? `: ${row.storage_condition_detail}` : ""}</Td><Td align="center"><StatusBadge value={row.active_status} label={roleStatus(row.active_status)} /></Td><Td align="center"><div className="flex justify-center gap-1"><Button size="sm" variant="secondary" onClick={() => setDetail({ kind: "item", row })}>상세</Button>{canEdit ? <Button size="sm" variant="secondary" onClick={() => { setEditing({ kind: "item", row: { ...row, base_quantity: row.base_quantity || "1" } }); setReason(""); }}>수정</Button> : null}</div></Td></tr>)}</Table>
      </Card> : null}
      {section === "manufacturers" ? <Card title="제조사 목록">
        <Table columns={[{ label: "제조사명" }, { label: "상태", width: "100px", align: "center" }, { label: "변경일시", width: "210px" }, { label: "동작", width: "130px", align: "center" }]} empty="등록된 제조사가 없습니다.">{filtered.manufacturers.map((row) => <tr key={row.id}><Td clamp={2}>{row.manufacturer_name}</Td><Td align="center"><StatusBadge value={row.active_status} label={roleStatus(row.active_status)} /></Td><Td code nowrap>{toKST(row.updated_at, true)}</Td><Td align="center"><div className="flex justify-center gap-1"><Button size="sm" variant="secondary" onClick={() => setDetail({ kind: "manufacturer", row })}>상세</Button>{canEdit ? <Button size="sm" variant="secondary" onClick={() => { setEditing({ kind: "manufacturer", row: { ...row } }); setReason(""); }}>수정</Button> : null}</div></Td></tr>)}</Table>
      </Card> : null}
      {section === "locations" ? locationsByWarehouse.length ? locationsByWarehouse.map(([warehouse, rows]) => <Card key={warehouse} title={`${warehouse} 보관위치 목록 (${rows.length}건)`}>
        <Table columns={[{ label: "Rack", width: "110px" }, { label: "열(Column)", width: "120px" }, { label: "단(Level)", width: "110px" }, { label: "보관위치 경로" }, { label: "상태", width: "100px", align: "center" }, { label: "변경일시", width: "210px" }, { label: "동작", width: "130px", align: "center" }]} empty={`${warehouse}에 등록된 보관위치가 없습니다.`}>{rows.map((row) => <tr key={row.id}><Td code nowrap>{row.rack}</Td><Td code nowrap>{row.column}</Td><Td code nowrap>{row.level}</Td><Td clamp={2}>{row.display_path}</Td><Td align="center"><StatusBadge value={row.active_status} label={roleStatus(row.active_status)} /></Td><Td code nowrap>{toKST(row.updated_at, true)}</Td><Td align="center"><div className="flex justify-center gap-1"><Button size="sm" variant="secondary" onClick={() => setDetail({ kind: "location", row })}>상세</Button>{canEdit ? <Button size="sm" variant="secondary" onClick={() => { setEditing({ kind: "location", row: { ...row } }); setReason(""); }}>수정</Button> : null}</div></Td></tr>)}</Table>
      </Card>) : <Card title="보관위치 목록"><Table columns={[{ label: "보관위치" }]} empty="검색 조건에 해당하는 보관위치가 없습니다." /></Card> : null}

      <Modal open={Boolean(detail)} title="기준정보 상세" onClose={() => setDetail(null)} size="xl">
        {detail ? <>
          <DescList items={detailItems(detail.kind, detail.row, data.items)} />
          {detail.kind === "item" ? <div className="mt-6"><h3 className="mb-3 text-[15px] font-semibold">MSDS 자료</h3>{data.msds.filter((row) => row.item_id === detail.row.id && row.active_status === "ACTIVE").length ? <ul className="space-y-2">{data.msds.filter((row) => row.item_id === detail.row.id && row.active_status === "ACTIVE").map((row) => <li key={row.id}><a className="font-semibold text-primary underline" href={row.reference_url} target="_blank" rel="noreferrer">{row.document_name}</a></li>)}</ul> : <p className="text-muted">등록된 MSDS 자료가 없습니다.</p>}</div> : null}
        </> : null}
      </Modal>
      <Modal open={Boolean(editing)} title="기준정보 수정" onClose={() => setEditing(null)} size="lg" footer={<><Button variant="secondary" onClick={() => setEditing(null)}>취소</Button><Button onClick={() => void saveEdit()} disabled={saving || !reason.trim()}>저장</Button></>}>
        {editing ? <div className="space-y-4">
          {editing.kind === "item" ? <div className="grid gap-4 md:grid-cols-2"><Field label="품목코드"><TextInput value={editing.row.item_code} readOnly /></Field><Field label="품목명" required><TextInput value={editing.row.item_name} onChange={(event) => patchEditing("item_name", event.target.value)} /></Field><Field label="제조사" required><Select value={editing.row.manufacturer_id || ""} onChange={(event) => patchEditing("manufacturer_id", event.target.value)}><option value="">선택</option>{data.manufacturers.filter((row) => row.active_status === "ACTIVE" || row.id === editing.row.manufacturer_id).map((row) => <option key={row.id} value={row.id}>{row.manufacturer_name}{row.active_status !== "ACTIVE" ? " (비활성)" : ""}</option>)}</Select></Field><Field label="상세구분" required><Select value={editing.row.detail_category} onChange={(event) => patchEditing("detail_category", event.target.value)}>{(editing.row.item_type === "시약" ? ["표준시약", "일반시약"] : ["RS", "IRS", "WS", "HPRS"]).map((value) => <option key={value}>{value}</option>)}</Select></Field><Field label="단위" required><Select value={editing.row.base_uom} onChange={(event) => patchEditing("base_uom", event.target.value)}>{["mg", "g", "kg", "μL", "mL", "L", "EA"].map((value) => <option key={value}>{value}</option>)}</Select></Field><Field label="1 EA당 수량" required><TextInput inputMode="decimal" value={editing.row.base_quantity || "1"} onChange={(event) => patchEditing("base_quantity", event.target.value)} /></Field><Field label="보관조건" required><Select value={editing.row.storage_condition} onChange={(event) => patchEditing("storage_condition", event.target.value)}>{["실온(15~25℃)", "냉장(2~8℃)", "냉동(-20℃ 이하)", "기타"].map((value) => <option key={value}>{value}</option>)}</Select></Field><Field label="보관조건 상세내용"><TextInput value={editing.row.storage_condition_detail} onChange={(event) => patchEditing("storage_condition_detail", event.target.value)} /></Field><Field label="동일 품목 총 개봉 수량 한도"><TextInput value={editing.row.maximum_opened_quantity} onChange={(event) => patchEditing("maximum_opened_quantity", event.target.value)} /></Field><Field label="최소 재고수량"><TextInput value={editing.row.minimum_stock_quantity} onChange={(event) => patchEditing("minimum_stock_quantity", event.target.value)} /></Field></div> : null}
          {editing.kind === "manufacturer" ? <Field label="제조사명" required><TextInput value={editing.row.manufacturer_name} onChange={(event) => patchEditing("manufacturer_name", event.target.value)} /></Field> : null}
          {editing.kind === "location" ? <div className="grid gap-4 md:grid-cols-2">{(["warehouse", "rack", "column", "level"] as const).map((key) => <Field key={key} label={key === "warehouse" ? "창고" : key === "rack" ? "Rack" : key === "column" ? "열(Column)" : "단(Level)"} required><TextInput value={editing.row[key]} onChange={(event) => patchEditing(key, event.target.value)} /></Field>)}</div> : null}
          {editing.kind === "msds" ? <div className="space-y-4"><Field label="품목" required><Select value={editing.row.item_id} onChange={(event) => patchEditing("item_id", event.target.value)}>{data.items.map((row) => <option key={row.id} value={row.id}>{row.item_code} {row.item_name}</option>)}</Select></Field><Field label="문서명" required><TextInput value={editing.row.document_name} onChange={(event) => patchEditing("document_name", event.target.value)} /></Field><Field label="MSDS URL" required><TextInput type="url" value={editing.row.reference_url} onChange={(event) => patchEditing("reference_url", event.target.value)} /></Field></div> : null}
          <Field label="상태" required><Select value={editing.row.active_status} onChange={(event) => patchEditing("active_status", event.target.value)}><option value="ACTIVE">활성</option><option value="INACTIVE">비활성</option></Select></Field>
          <Field label="수정사유" required><Textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} /></Field>
        </div> : null}
      </Modal>
    </>
  );
}

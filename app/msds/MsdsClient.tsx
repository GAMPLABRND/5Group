"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Banner, Button, Card, Field, PageTitle, StatusBadge, Table, Td, TextInput } from "@/components/ui";

type Row = Record<string, string>;
type Data = { items: Row[]; msds: Row[]; error?: string };

export default function MsdsClient() {
  const [items, setItems] = useState<Row[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/master-data", { cache: "no-store" });
      const body = await response.json() as Data;
      if (!response.ok) throw new Error(body.error || "MSDS 자료를 조회하지 못했습니다.");
      setItems(body.items ?? []);
      setRows(body.msds ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "MSDS 자료를 조회하지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const itemById = useMemo(() => Object.fromEntries(items.map((item) => [item.id, item])), [items]);
  const filtered = useMemo(() => rows.filter((row) => {
    const item = itemById[row.item_id];
    return !query || `${item?.item_code ?? ""} ${item?.item_name ?? ""} ${row.document_name} ${row.reference_url}`.toLowerCase().includes(query.toLowerCase());
  }), [itemById, query, rows]);

  return <>
    <PageTitle title="MSDS 조회" description="등록된 품목별 MSDS 자료를 조회하고 원문 링크를 엽니다." actions={<Button variant="secondary" onClick={() => void load()} disabled={loading}>{loading ? "조회 중" : "새로고침"}</Button>} />
    {error ? <Banner kind="error">{error}</Banner> : null}
    <Card title="조회 조건">
      <div className="flex flex-col gap-3 md:flex-row md:items-end"><div className="flex-1"><Field label="자동 검색"><TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="품목코드, 품목명 또는 문서명" /></Field></div><Button variant="secondary" onClick={() => setQuery("")}>초기화</Button></div>
    </Card>
    <Card title={`MSDS 목록 ${filtered.length}건`}>
      <Table columns={[{ label: "품목코드", width: "130px" }, { label: "품목명" }, { label: "문서명" }, { label: "상태", width: "95px", align: "center" }, { label: "링크", width: "110px", align: "center" }]} empty={loading ? "MSDS 자료를 조회하고 있습니다." : "등록된 MSDS 자료가 없습니다."}>
        {filtered.map((row) => { const item = itemById[row.item_id]; return <tr key={row.id}><Td code nowrap>{item?.item_code || "-"}</Td><Td clamp={2}>{item?.item_name || "연결된 품목 없음"}</Td><Td clamp={2}>{row.document_name}</Td><Td align="center"><StatusBadge value={row.active_status} label={row.active_status === "ACTIVE" ? "활성" : "비활성"} /></Td><Td align="center"><a className="inline-flex min-h-9 items-center justify-center rounded-md border border-hairline bg-canvas px-3 text-xs font-semibold text-ink hover:bg-surface-soft" href={row.reference_url} target="_blank" rel="noreferrer">MSDS 열기</a></Td></tr>; })}
      </Table>
    </Card>
  </>;
}

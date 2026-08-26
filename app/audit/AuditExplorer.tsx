"use client";

import { useState } from "react";
import { Banner, Button, Card, DescList, Field, Modal, PageTitle, Select, Table, Td, TextInput } from "@/components/ui";
import { toKST } from "@/lib/kst";
import type { AuditRow } from "@/types";

type Filters = { category?: string; actor_id?: string; from_kst?: string; to_kst?: string; action?: string; management_number?: string };

const CATEGORY_LABELS: Record<string, string> = { SECURITY: "보안", DATA: "데이터" };
const ACTION_LABELS: Record<string, string> = {
  SEC_LOGIN_SUCCESS: "로그인 성공", SEC_LOGIN_FAILURE: "로그인 실패", SEC_LOGOUT: "로그아웃", SEC_AUTO_LOGOUT: "자동 로그아웃",
  SEC_ACCOUNT_LOCKED: "계정 잠금", SEC_ACCOUNT_UNLOCKED: "계정 잠금 해제", SEC_PERMISSION_DENIED: "권한 거부",
  SEC_USER_CREATED: "계정 등록", SEC_ROLE_CHANGED: "역할 변경", SEC_USER_STATUS_CHANGED: "계정 상태 변경", SEC_USER_PROFILE_UPDATED: "계정 정보 변경",
  SEC_PASSWORD_CHANGED: "비밀번호 변경", SEC_PASSWORD_RESET: "비밀번호 초기화", SEC_PASSWORD_EXPIRED: "비밀번호 만료",
  DATA_MASTER_CREATED: "기준정보 등록", DATA_MASTER_UPDATED: "기준정보 수정", DATA_MASTER_STATUS_CHANGED: "기준정보 상태 변경",
  DATA_RECEIPT_SAVED: "입고 저장", DATA_RECEIPT_APPROVAL_REQUESTED: "입고 승인 요청", DATA_RECEIPT_APPROVED_ESIGN: "입고 승인 전자서명", DATA_RECEIPT_REJECTED_ESIGN: "입고 반려 전자서명",
  DATA_LOT_OPENED: "Lot 개봉", DATA_USAGE_REGISTERED: "사용 등록", DATA_USAGE_INVALIDATED: "사용 기록 무효화",
  DATA_ADJUSTMENT_REQUESTED: "재고조정 요청", DATA_ADJUSTMENT_APPROVED_ESIGN: "재고조정 승인 전자서명", DATA_ADJUSTMENT_REJECTED_ESIGN: "재고조정 반려 전자서명",
  DATA_DISPOSAL_REQUESTED: "폐기 요청", DATA_DISPOSAL_APPROVED_ESIGN: "폐기 승인 전자서명", DATA_DISPOSAL_REJECTED_ESIGN: "폐기 반려 전자서명", DATA_LOCATION_MOVED: "보관위치 이동",
  DATA_PRINT: "문서 인쇄", DATA_EXPORT: "데이터 내보내기", SYSTEM_SEED_INITIALIZED: "교육 데이터 초기화", SYSTEM_QA_FIXED_PASSWORD_APPLIED: "QA 비밀번호 적용",
};
const FIELD_LABELS: Record<string, string> = {
  receipt_status: "입고 상태", inventory_status: "재고 상태", current_quantity: "현재 재고", quantity: "수량", uom: "단위",
  role: "역할", status: "상태", lock_state: "잠금 상태", failed_login_count: "연속 로그인 실패", password_state: "비밀번호 상태",
  must_change_password: "비밀번호 변경 필요", name: "성명", location: "보관위치", location_path: "보관위치", opened_at: "개봉일시",
  opened_by: "개봉자", signer_user_id: "서명자 ID", meaning: "서명 의미", decision: "결정", active_status: "활성 상태",
  item_code: "품목코드", item_name: "품목명", document_name: "문서명", reference_url: "참조 URL",
};

function actionLabel(value: string) { return ACTION_LABELS[value] ?? value.replace(/^(SEC|DATA|SYSTEM)_/, "").split("_").join(" "); }
function auditDateTime(value: string) { return toKST(value, true).replace(" (KST)", ""); }
function parseObject(value: string): Record<string, unknown> | null {
  try { const parsed = JSON.parse(value || "{}"); return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null; }
  catch { return null; }
}
function displayValue(value: unknown) {
  if (value === "") return "없음";
  if (typeof value === "boolean") return value ? "예" : "아니오";
  if (value && typeof value === "object") return JSON.stringify(value);
  return String(value ?? "없음");
}
function targetSummary(target: string) {
  const managementNo = target.match(/management_number:([^|]+)/)?.[1];
  if (managementNo) return `관리번호 ${managementNo}`;
  const [kind] = target.split(":");
  return ({ USER: "계정", ITEM: "품목", MANUFACTURER: "제조사", LOCATION: "보관위치", MSDS: "MSDS", LOT: "Lot", USAGE: "사용 기록", ROUTE: "화면 접근" } as Record<string, string>)[kind] ?? "기록";
}
function changeSummary(row: AuditRow) {
  const before = parseObject(row.before_value);
  const after = parseObject(row.after_value);
  if (!before || !after) return `${targetSummary(row.target)} · ${row.before_value || "없음"} → ${row.after_value || "없음"}`;
  const changes = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]))
    .filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map((key) => {
      const label = FIELD_LABELS[key] ?? key.split("_").join(" ");
      return key in before ? `${label}: ${displayValue(before[key])} → ${displayValue(after[key])}` : `${label}: ${displayValue(after[key])}`;
    });
  return `${targetSummary(row.target)} · ${changes.join(", ") || "변경 값 없음"}`;
}

function paramsFor(filters: Filters) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value?.trim()) params.set(key, value.trim()); });
  return params;
}

export default function AuditExplorer({ initial, initialRows, canReport }: { initial: Filters; initialRows: AuditRow[]; canReport: boolean }) {
  const [filters, setFilters] = useState(initial);
  const [rows, setRows] = useState<AuditRow[]>(initialRows);
  const [selected, setSelected] = useState<AuditRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = async (query: Filters) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/audit?${paramsFor(query).toString()}`, { cache: "no-store" });
      const body = (await response.json()) as { rows?: AuditRow[]; error?: string };
      if (!response.ok) throw new Error(body.error || "감사추적을 조회하지 못했습니다.");
      setRows(body.rows ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "감사추적을 조회하지 못했습니다.");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    const empty = { category: "", actor_id: "", from_kst: "", to_kst: "", action: "", management_number: "" };
    setFilters(empty);
    void load(empty);
  };
  const query = paramsFor(filters).toString();

  return (
    <div>
      <PageTitle
        title="감사추적"
        description="보안과 데이터 변경 이력을 조건별로 조회합니다. 감사추적은 추가만 가능하며 수정하거나 삭제할 수 없습니다."
        actions={<Button type="button" variant="secondary" onClick={() => void load(filters)} disabled={loading}>새로고침</Button>}
      />
      {error ? <Banner kind="error">{error}</Banner> : null}
      <Card title="조회 조건">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Field label="분류"><Select value={filters.category ?? ""} onChange={(event) => setFilters({ ...filters, category: event.target.value })}><option value="">전체</option><option value="SECURITY">보안</option><option value="DATA">데이터</option></Select></Field>
          <Field label="행위자"><TextInput value={filters.actor_id ?? ""} onChange={(event) => setFilters({ ...filters, actor_id: event.target.value })} placeholder="사용자 ID 또는 이름" /></Field>
          <Field label="행위 유형"><TextInput value={filters.action ?? ""} onChange={(event) => setFilters({ ...filters, action: event.target.value })} placeholder="예: DATA_EXPORT" /></Field>
          <Field label="시작일"><TextInput type="date" value={filters.from_kst ?? ""} onChange={(event) => setFilters({ ...filters, from_kst: event.target.value })} /></Field>
          <Field label="종료일"><TextInput type="date" value={filters.to_kst ?? ""} onChange={(event) => setFilters({ ...filters, to_kst: event.target.value })} /></Field>
          <Field label="관리번호"><TextInput value={filters.management_number ?? ""} onChange={(event) => setFilters({ ...filters, management_number: event.target.value })} /></Field>
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <Button type="button" variant="secondary" onClick={reset}>초기화</Button>
          <Button type="button" onClick={() => void load(filters)} disabled={loading}>{loading ? "조회 중" : "조회"}</Button>
          {canReport ? <a className="inline-flex min-h-11 items-center justify-center rounded-md border border-hairline bg-canvas px-5 text-sm font-semibold text-ink" href={`/audit/report?${query}`}>보고서</a> : null}
          {canReport ? <a className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-5 text-sm font-semibold text-on-primary" href={`/api/audit/export?${query}`}>CSV 저장</a> : null}
        </div>
      </Card>
      <Card title={`감사추적 ${rows.length}건`}>
        <Table
          columns={[
            { label: "일시", width: "200px" },
            { label: "분류", width: "90px" },
            { label: "행위자", width: "130px" },
            { label: "행위", width: "170px" },
            { label: "변경 요약" },
            { label: "사유", width: "120px" },
            { label: "상세", width: "88px", align: "center" },
          ]}
          empty={loading ? "감사추적을 조회하고 있습니다." : "조회 조건에 해당하는 감사추적이 없습니다."}
        >
          {rows.map((row) => (
            <tr key={row.id}>
              <Td code nowrap>{auditDateTime(row.timestamp_kst)}</Td>
              <Td>{CATEGORY_LABELS[row.category] ?? row.category}</Td>
              <Td clamp={2}>{row.actor_name ? `${row.actor_name} (${row.actor_id})` : row.actor_id}</Td>
              <Td clamp={2}>{actionLabel(row.action)}</Td>
              <Td clamp={3}>{changeSummary(row)}</Td>
              <Td clamp={2}>{row.reason || "해당 없음"}</Td>
              <Td align="center"><Button type="button" size="sm" variant="secondary" onClick={() => setSelected(row)}>상세</Button></Td>
            </tr>
          ))}
        </Table>
      </Card>
      {selected ? (
        <Modal open title="감사추적 상세" size="xl" onClose={() => setSelected(null)} footer={<Button type="button" variant="secondary" onClick={() => setSelected(null)}>닫기</Button>}>
          <DescList items={[
            { label: "ID", value: selected.id },
            { label: "기록 일시", value: auditDateTime(selected.timestamp_kst) },
            { label: "분류", value: CATEGORY_LABELS[selected.category] ?? selected.category },
            { label: "행위자 ID", value: selected.actor_id },
            { label: "행위자명", value: selected.actor_name || "해당 없음" },
            { label: "역할", value: selected.role },
            { label: "행위", value: actionLabel(selected.action) },
            { label: "대상", value: selected.target },
            { label: "변경 전", value: selected.before_value, full: true },
            { label: "변경 후", value: selected.after_value, full: true },
            { label: "사유", value: selected.reason || "해당 없음", full: true },
          ]} />
        </Modal>
      ) : null}
    </div>
  );
}

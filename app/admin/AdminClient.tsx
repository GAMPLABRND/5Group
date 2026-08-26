"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Banner, Button, Card, DescList, Field, Modal, NoticeBox, PageTitle, Select, StatusBadge, Table, Td, Textarea, TextInput } from "@/components/ui";
import { INITIAL_PASSWORD } from "@/lib/brand";
import { toKST } from "@/lib/kst";
import { newRequestId } from "@/lib/request-id";
import { ROLE_LABELS, STATUS_LABELS, type Role } from "@/types";

type User = Record<string, string> & { id: string; user_id: string; name: string; role: Role; status: string; lock_state: string; password_state: string };
const NEW_USER = { user_id: "", name: "", role: "TESTER", status: "ACTIVE", temporary_password: INITIAL_PASSWORD };
type UserFilters = { user_id: string; name: string; role: string; status: string; lock_state: string; password_state: string };
const EMPTY_FILTERS: UserFilters = { user_id: "", name: "", role: "", status: "", lock_state: "", password_state: "" };

export default function AdminClient() {
  const [users, setUsers] = useState<User[]>([]);
  const [filters, setFilters] = useState<UserFilters>(EMPTY_FILTERS);
  const [form, setForm] = useState(NEW_USER);
  const [selected, setSelected] = useState<User | null>(null);
  const [editing, setEditing] = useState<User | null>(null);
  const [action, setAction] = useState<{ type: "unlock" | "reset"; user: User } | null>(null);
  const [reason, setReason] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState(INITIAL_PASSWORD);
  const [notice, setNotice] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/users", { cache: "no-store" });
      const body = await response.json() as { users?: User[]; error?: string };
      if (!response.ok) throw new Error(body.error ?? "계정 조회에 실패했습니다.");
      setUsers(body.users ?? []);
    } catch (error) { setNotice({ kind: "error", text: error instanceof Error ? error.message : "계정 조회에 실패했습니다." }); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const filtered = useMemo(() => users.filter((user) =>
    (!filters.user_id || user.user_id.toLowerCase().includes(filters.user_id.toLowerCase())) &&
    (!filters.name || user.name.toLowerCase().includes(filters.name.toLowerCase())) &&
    (!filters.role || user.role === filters.role) &&
    (!filters.status || user.status === filters.status) &&
    (!filters.lock_state || user.lock_state === filters.lock_state) &&
    (!filters.password_state || user.password_state === filters.password_state)
  ), [filters, users]);

  async function request(url: string, method: "POST" | "PATCH", body: Record<string, unknown>) {
    setSaving(true); setNotice(null);
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify({ ...body, request_id: newRequestId() }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "저장에 실패했습니다.");
      setNotice({ kind: "success", text: "계정 보안 설정이 저장되었습니다." });
      await load();
      return true;
    } catch (error) { setNotice({ kind: "error", text: error instanceof Error ? error.message : "저장에 실패했습니다." }); return false; }
    finally { setSaving(false); }
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    if (await request("/api/admin/users", "POST", form)) setForm(NEW_USER);
  }

  async function saveEdit() {
    if (!editing) return;
    if (await request(`/api/admin/users/${editing.id}`, "PATCH", { name: editing.name, role: editing.role, status: editing.status, reason })) {
      setEditing(null); setReason("");
    }
  }

  async function runAction() {
    if (!action) return;
    const url = `/api/admin/users/${action.user.id}/${action.type === "unlock" ? "unlock" : "reset-password"}`;
    const body = action.type === "reset" ? { reason, temporary_password: temporaryPassword } : { reason };
    if (await request(url, "POST", body)) { setAction(null); setReason(""); setTemporaryPassword(INITIAL_PASSWORD); }
  }

  return (
    <>
      <PageTitle title="관리자 설정" description="개별 계정, 역할, 활성 상태와 잠금을 관리합니다." actions={<Button variant="secondary" onClick={() => void load()} disabled={loading}>{loading ? "조회 중" : "새로고침"}</Button>} />
      <NoticeBox title="빠른 QA 비밀번호 정책">모든 계정은 고정 비밀번호 1234를 사용하며 비밀번호 변경과 만료를 적용하지 않습니다. 로그인 5회 연속 실패 시 잠금되고 15분 비활동 시 서버 세션이 종료됩니다.</NoticeBox>
      {notice ? <Banner kind={notice.kind}>{notice.text}</Banner> : null}
      <Card title="계정 등록">
        <form onSubmit={(event) => void create(event)} className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          <Field label="사용자 ID" required><TextInput value={form.user_id} onChange={(event) => setForm({ ...form, user_id: event.target.value })} autoComplete="off" /></Field>
          <Field label="성명" required><TextInput value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
          <Field label="역할" required><Select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}><option value="ADMIN">관리자 (ADMIN)</option><option value="TESTER">사용자 (TESTER)</option><option value="APPROVER">검토자 (APPROVER)</option></Select></Field>
          <Field label="초기 상태" required><Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option value="ACTIVE">활성</option><option value="INACTIVE">비활성</option></Select></Field>
          <Field label="QA 고정 비밀번호" hint="모든 계정에 1234가 적용됩니다."><TextInput type="password" value={INITIAL_PASSWORD} readOnly /></Field>
          <div className="md:col-span-2 lg:col-span-5 flex justify-end"><Button type="submit" disabled={saving}>계정 등록</Button></div>
        </form>
      </Card>
      <Card title="계정 목록">
        <Table columns={[{ label: "사용자 ID", width: "130px" }, { label: "성명" }, { label: "역할", width: "150px" }, { label: "계정 상태", width: "110px", align: "center" }, { label: "잠금", width: "110px", align: "center" }, { label: "비밀번호 상태", width: "170px", align: "center" }, { label: "동작", width: "230px", align: "center" }]} empty="등록된 계정이 없습니다." filterRow={<tr className="border-t border-hairline bg-white">
          <th className="p-2"><TextInput aria-label="사용자 ID 필터" className="min-h-9 px-2 py-1 text-xs" value={filters.user_id} onChange={(event) => setFilters({ ...filters, user_id: event.target.value })} placeholder="필터" /></th>
          <th className="p-2"><TextInput aria-label="성명 필터" className="min-h-9 px-2 py-1 text-xs" value={filters.name} onChange={(event) => setFilters({ ...filters, name: event.target.value })} placeholder="필터" /></th>
          <th className="p-2"><Select aria-label="역할 필터" className="min-h-9 px-2 py-1 text-xs" value={filters.role} onChange={(event) => setFilters({ ...filters, role: event.target.value })}><option value="">전체</option><option value="ADMIN">관리자</option><option value="TESTER">사용자</option><option value="APPROVER">검토자</option></Select></th>
          <th className="p-2"><Select aria-label="계정 상태 필터" className="min-h-9 px-2 py-1 text-xs" value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="">전체</option><option value="ACTIVE">활성</option><option value="INACTIVE">비활성</option></Select></th>
          <th className="p-2"><Select aria-label="잠금 필터" className="min-h-9 px-2 py-1 text-xs" value={filters.lock_state} onChange={(event) => setFilters({ ...filters, lock_state: event.target.value })}><option value="">전체</option><option value="UNLOCKED">해제</option><option value="LOCKED">잠김</option></Select></th>
          <th className="p-2"><Select aria-label="비밀번호 상태 필터" className="min-h-9 px-2 py-1 text-xs" value={filters.password_state} onChange={(event) => setFilters({ ...filters, password_state: event.target.value })}><option value="">전체</option><option value="CURRENT">정상</option><option value="TEMPORARY">임시</option><option value="EXPIRED">만료</option></Select></th>
          <th className="p-2 text-center"><Button size="sm" variant="secondary" onClick={() => setFilters(EMPTY_FILTERS)}>필터 초기화</Button></th>
        </tr>}>
          {filtered.map((user) => <tr key={user.id}><Td code nowrap>{user.user_id}</Td><Td clamp={2}>{user.name}</Td><Td>{ROLE_LABELS[user.role]} ({user.role})</Td><Td align="center"><StatusBadge value={user.status} label={STATUS_LABELS[user.status] ?? user.status} /></Td><Td align="center"><StatusBadge value={user.lock_state} label={STATUS_LABELS[user.lock_state] ?? user.lock_state} /></Td><Td align="center"><StatusBadge value={user.password_state} label={STATUS_LABELS[user.password_state] ?? user.password_state} /></Td><Td align="center"><div className="flex flex-wrap justify-center gap-1"><Button size="sm" variant="secondary" onClick={() => setSelected(user)}>상세</Button><Button size="sm" variant="secondary" onClick={() => { setEditing({ ...user }); setReason(""); }}>수정</Button>{user.lock_state === "LOCKED" ? <Button size="sm" variant="secondary" onClick={() => { setAction({ type: "unlock", user }); setReason(""); }}>잠금 해제</Button> : null}<Button size="sm" variant="danger" onClick={() => { setAction({ type: "reset", user }); setReason(""); setTemporaryPassword(INITIAL_PASSWORD); }}>초기화</Button></div></Td></tr>)}
        </Table>
      </Card>

      <Modal open={Boolean(selected)} title="계정 상세" onClose={() => setSelected(null)} size="lg">{selected ? <DescList items={[{ label: "사용자 ID", value: selected.user_id }, { label: "성명", value: selected.name }, { label: "역할", value: `${ROLE_LABELS[selected.role]} (${selected.role})` }, { label: "계정 상태", value: STATUS_LABELS[selected.status] ?? selected.status }, { label: "잠금 상태", value: STATUS_LABELS[selected.lock_state] ?? selected.lock_state }, { label: "연속 실패", value: selected.failed_login_count }, { label: "비밀번호 상태", value: STATUS_LABELS[selected.password_state] ?? selected.password_state }, { label: "비밀번호 변경 필요", value: selected.must_change_password === "true" ? "예" : "아니오" }, { label: "비밀번호 변경일시", value: selected.password_changed_at ? toKST(selected.password_changed_at, true) : "없음" }, { label: "비밀번호 만료일시", value: selected.password_expires_at ? toKST(selected.password_expires_at, true) : "없음" }, { label: "생성일시", value: toKST(selected.created_at, true) }, { label: "변경일시", value: toKST(selected.updated_at, true) }]} /> : null}</Modal>
      <Modal open={Boolean(editing)} title="계정 정보 수정" onClose={() => setEditing(null)} footer={<><Button variant="secondary" onClick={() => setEditing(null)}>취소</Button><Button onClick={() => void saveEdit()} disabled={saving || !reason.trim()}>저장</Button></>}>
        {editing ? <div className="space-y-4"><Field label="사용자 ID"><TextInput value={editing.user_id} readOnly /></Field><Field label="성명" required><TextInput value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} /></Field><Field label="역할" required><Select value={editing.role} onChange={(event) => setEditing({ ...editing, role: event.target.value as Role })}><option value="ADMIN">관리자 (ADMIN)</option><option value="TESTER">사용자 (TESTER)</option><option value="APPROVER">검토자 (APPROVER)</option></Select></Field><Field label="계정 상태" required><Select value={editing.status} onChange={(event) => setEditing({ ...editing, status: event.target.value })}><option value="ACTIVE">활성</option><option value="INACTIVE">비활성</option></Select></Field><Field label="변경사유" required><Textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} /></Field></div> : null}
      </Modal>
      <Modal open={Boolean(action)} title={action?.type === "unlock" ? "계정 잠금 해제" : "비밀번호 초기화"} onClose={() => setAction(null)} footer={<><Button variant="secondary" onClick={() => setAction(null)}>취소</Button><Button variant={action?.type === "reset" ? "danger" : "primary"} onClick={() => void runAction()} disabled={saving || !reason.trim()}>확인</Button></>}>
        {action ? <div className="space-y-4"><NoticeBox>{action.user.name} ({action.user.user_id}) 계정에 적용합니다. 기존 기록과 서명자의 사용자 ID 및 성명 스냅샷은 유지됩니다.</NoticeBox>{action.type === "reset" ? <Field label="QA 고정 비밀번호"><TextInput type="password" value={INITIAL_PASSWORD} readOnly /></Field> : null}<Field label="사유" required><Textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} /></Field></div> : null}
      </Modal>
    </>
  );
}

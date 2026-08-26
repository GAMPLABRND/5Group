"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Banner, Button, Card, Field, NoticeBox, PageTitle, TextInput } from "@/components/ui";
import { newRequestId } from "@/lib/request-id";

export default function PasswordForm({ required, userId }: { required: boolean; userId: string }) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch("/api/password/change", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ request_id: newRequestId(), current_password: currentPassword, new_password: newPassword, confirm_password: confirmPassword }),
      });
      const data = await response.json() as { error?: string; message?: string; redirect_to?: string };
      if (!response.ok) throw new Error(data.error ?? "비밀번호 변경에 실패했습니다.");
      setMessage({ kind: "success", text: data.message ?? "비밀번호가 변경되었습니다." });
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
      router.push(data.redirect_to ?? "/");
      router.refresh();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "비밀번호 변경에 실패했습니다." });
    } finally { setLoading(false); }
  }

  return (
    <>
      <PageTitle title="비밀번호 변경" description={`${userId} 계정의 본인 비밀번호를 변경합니다.`} />
      {required ? <Banner kind="warn">임시 또는 만료 비밀번호입니다. 비밀번호를 변경한 뒤 업무 화면을 사용할 수 있습니다.</Banner> : null}
      <NoticeBox title="비밀번호 정책">12자 이상이며 영문 대문자, 소문자, 숫자, 특수문자를 각각 한 자 이상 포함해야 합니다. 최근 사용한 5개의 정상 비밀번호는 다시 사용할 수 없습니다.</NoticeBox>
      {message ? <Banner kind={message.kind}>{message.text}</Banner> : null}
      <Card title="본인 확인과 새 비밀번호">
        <form onSubmit={submit} className="max-w-2xl space-y-4">
          <Field label="현재 비밀번호" required><TextInput type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></Field>
          <Field label="새 비밀번호" required><TextInput type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></Field>
          <Field label="새 비밀번호 확인" required><TextInput type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></Field>
          <div className="flex justify-end"><Button type="submit" disabled={loading || !currentPassword || !newPassword || !confirmPassword}>{loading ? "저장 중" : "비밀번호 변경"}</Button></div>
        </form>
      </Card>
    </>
  );
}

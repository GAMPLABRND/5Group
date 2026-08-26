import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { beginIdempotent, completeIdempotent } from "@/lib/idempotency";
import { logAudit, newId } from "@/lib/audit";
import { nowISO } from "@/lib/kst";
import { TAB_HEADERS } from "@/lib/schema";
import { appendRow, ensureTab, getRows, updateRowById } from "@/lib/sheets";
import { QA_FIXED_PASSWORD_MODE } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const PASSWORD_PATTERN = /^(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).{12,}$/;

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (QA_FIXED_PASSWORD_MODE) return NextResponse.json({ error: "빠른 QA 모드에서는 모든 계정의 비밀번호를 1234로 고정하여 변경할 수 없습니다." }, { status: 403 });
  try {
    const body = await req.json() as Record<string, unknown>;
    const currentPassword = String(body.current_password ?? "");
    const newPassword = String(body.new_password ?? "");
    const confirmPassword = String(body.confirm_password ?? "");
    if (!currentPassword) throw new Error("현재 비밀번호를 입력해야 합니다.");
    if (!PASSWORD_PATTERN.test(newPassword)) throw new Error("새 비밀번호는 12자 이상이며 영문 대문자, 소문자, 숫자, 특수문자를 각각 포함해야 합니다.");
    if (newPassword !== confirmPassword) throw new Error("새 비밀번호와 비밀번호 확인이 일치하지 않습니다.");

    const [users, history] = await Promise.all([getRows("USERS"), getRows("PASSWORD_HISTORY").catch(() => [])]);
    const user = users.find((row) => row.user_id === session.userId);
    if (!user || user.password !== currentPassword) throw new Error("현재 비밀번호가 올바르지 않습니다.");
    const recent = history.filter((row) => row.user_id === session.userId).sort((a, b) => Date.parse(b.changed_at) - Date.parse(a.changed_at)).slice(0, 5);
    if (newPassword === user.password || recent.some((row) => row.password === newPassword)) throw new Error("최근 사용한 5개의 비밀번호는 다시 사용할 수 없습니다.");

    const operation = await beginIdempotent({
      key: String(body.request_id ?? ""), actorId: session.userId, action: "SEC_PASSWORD_CHANGED",
      payload: { user_id: session.userId, current_password: currentPassword, new_password: newPassword },
    });
    if (operation.replayed) return NextResponse.json(operation.response);

    const changedAt = nowISO();
    const expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
    if (user.password_state !== "TEMPORARY") {
      await ensureTab("PASSWORD_HISTORY", [...TAB_HEADERS.PASSWORD_HISTORY]);
      if (recent.length < 5) {
        await appendRow("PASSWORD_HISTORY", { id: newId(), user_id: session.userId, password: user.password, changed_at: changedAt });
      } else {
        await updateRowById("PASSWORD_HISTORY", recent[4].id, { password: user.password, changed_at: changedAt });
      }
    }
    await updateRowById("USERS", user.id, {
      password: newPassword,
      password_state: "CURRENT",
      must_change_password: "false",
      password_changed_at: changedAt,
      password_expires_at: expiresAt,
      failed_login_count: 0,
      lock_state: "UNLOCKED",
      updated_at: changedAt,
    });
    await logAudit({
      category: "SECURITY",
      actor: { id: session.userId, name: session.name, role: session.role },
      action: "SEC_PASSWORD_CHANGED",
      target: `USER:${user.id}`,
      before: { password_changed: false, password_state: user.password_state, must_change_password: user.must_change_password },
      after: { password_changed: true, password_state: "CURRENT", must_change_password: false, password_expires_at: expiresAt, password_history_count: Math.min(5, recent.length + (user.password_state === "TEMPORARY" ? 0 : 1)) },
    });
    const response = { ok: true, message: "비밀번호가 변경되었습니다.", redirect_to: "/" };
    await completeIdempotent(operation.id, user.id, response);
    return NextResponse.json(response);
  } catch (error) {
    const message = error instanceof Error ? error.message : "비밀번호 변경에 실패했습니다.";
    const conflict = "status" in Object(error) && (error as { status?: number }).status === 409;
    const status = conflict ? 409 : error instanceof SyntaxError || message.includes("입력") || message.includes("비밀번호") || message.includes("일치") || message.includes("사용") ? 400 : 500;
    if (status >= 500) console.error("[password] 변경 실패", error);
    return NextResponse.json({ error: status >= 500 ? "저장에 실패했습니다. 저장 완료로 처리되지 않았습니다. 다시 시도해 주세요." : message }, { status });
  }
}

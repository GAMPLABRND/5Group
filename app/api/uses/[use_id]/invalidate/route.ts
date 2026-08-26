import { NextResponse } from "next/server";
import { getRows, updateRowById } from "@/lib/sheets";
import { logAudit } from "@/lib/audit";
import { beginIdempotent, completeIdempotent, IdempotencyConflict } from "@/lib/idempotency";
import { nowISO } from "@/lib/kst";
import { ApiError, errorResponse, readJson, requestId, requireApiRole, text } from "@/app/api/lots/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ use_id: string }> }) {
  try {
    const session = await requireApiRole(["TESTER"]);
    const useId = decodeURIComponent((await params).use_id);
    const body = await readJson(request);
    const key = requestId(body);
    const reason = text(body.invalid_reason);
    if (!reason) throw new ApiError("무효 처리 시 무효사유를 필수로 입력하고 원 사용기록, 무효 처리자 및 무효 처리일시를 유지하여야 한다.", 400, { invalid_reason: "무효사유를 입력하세요." });
    const payload = { use_id: useId, invalid_reason: reason };
    let operation;
    try { operation = await beginIdempotent({ key, actorId: session.userId, action: "USE_INVALIDATE", payload }); }
    catch (error) { if (error instanceof IdempotencyConflict) throw new ApiError(error.message, error.status); throw error; }
    if (operation.replayed) return NextResponse.json(operation.response);
    const usageRows = await getRows("USAGE");
    const usage = usageRows.find((row) => row.id === useId);
    if (!usage) throw new ApiError("사용기록을 찾을 수 없습니다.", 404);
    if (usage.used_by !== session.userId) throw new ApiError("TESTER는 본인이 등록한 사용기록에 한하여 잘못 등록된 기록을 '무효(Invalid)' 상태로 처리할 수 있어야 한다.", 403);
    if (usage.status !== "VALID") throw new ApiError("이미 무효 처리된 사용기록입니다.");
    const patch = { status: "INVALID", invalid_reason: reason, invalidated_by: session.userId, invalidated_at: nowISO() };
    await updateRowById("USAGE", usage.id, patch);
    const after = { ...usage, ...patch };
    await logAudit({ category: "DATA", actor: { id: session.userId, name: session.name, role: session.role }, action: "DATA_USAGE_INVALIDATED", target: `USAGE:${usage.id}|management_number:${usage.management_no}`, before: usage, after, reason });
    const response = { ok: true, usage: after, stock_reversed: false };
    await completeIdempotent(operation.id, usage.id, response);
    return NextResponse.json(response);
  } catch (error) { return errorResponse(error); }
}

import { NextResponse } from "next/server";
import { appendRow, getRows, updateRowById } from "@/lib/sheets";
import { newId, logAudit } from "@/lib/audit";
import { beginIdempotent, completeIdempotent, IdempotencyConflict } from "@/lib/idempotency";
import { deriveInventoryStatus } from "@/lib/inventory";
import { nowISO } from "@/lib/kst";
import { ApiError, errorResponse, findLot, readJson, requestId, requireApiRole, text } from "@/app/api/lots/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ management_no: string }> }) {
  try {
    const session = await requireApiRole(["TESTER"]);
    const managementNo = decodeURIComponent((await params).management_no);
    const body = await readJson(request);
    const key = requestId(body);
    const toLocationId = text(body.to_location_id);
    const reason = text(body.move_reason);
    if (!toLocationId || !reason) throw new ApiError("보관위치와 이동사유를 입력해야 합니다.", 400, { to_location_id: !toLocationId ? "보관위치를 선택하세요." : "", move_reason: !reason ? "이동사유를 입력하세요." : "" });
    const payload = { management_no: managementNo, to_location_id: toLocationId, move_reason: reason };
    let operation;
    try { operation = await beginIdempotent({ key, actorId: session.userId, action: "LOCATION_MOVE", payload }); }
    catch (error) { if (error instanceof IdempotencyConflict) throw new ApiError(error.message, error.status); throw error; }
    if (operation.replayed) return NextResponse.json(operation.response);
    const [{ row }, locations, moves] = await Promise.all([findLot(managementNo), getRows("LOCATIONS"), getRows("LOCATION_MOVES")]);
    if (row.receipt_status !== "APPROVED" || deriveInventoryStatus(row) === "DISPOSED") throw new ApiError("TESTER는 승인완료 상태이며 폐기되지 않은 Lot에 대해 현재 보관위치를 변경 등록할 수 있어야 한다.");
    const target = locations.find((location) => location.id === toLocationId);
    if (!target || target.active_status !== "ACTIVE") throw new ApiError("비활성 상태의 보관위치는 신규 입고 등록 및 보관위치 변경 시 선택할 수 없어야 하며, 기존 기록에서는 기존 보관위치 정보가 유지되어야 한다.");
    if (!row.current_location_id || locations.filter((location) => location.id === row.current_location_id).length > 1) throw new ApiError("하나의 Lot은 동일 시점에 하나의 현재 보관위치만 가지도록 관리되어야 한다.");
    if (row.current_location_id === target.id) throw new ApiError("현재 보관위치와 다른 위치를 선택하세요.");
    const now = nowISO();
    const move = { id: newId(), request_id: key, management_no: managementNo, from_location_id: row.current_location_id, from_location_path: row.current_location_path, to_location_id: target.id, to_location_path: target.display_path, move_reason: reason, moved_by: session.userId, moved_by_name: session.name, moved_at: now };
    await appendRow("LOCATION_MOVES", move);
    const patch = { current_location_id: target.id, current_location_path: target.display_path, updated_by: session.userId, updated_at: now };
    await updateRowById("LOTS", row.id, patch);
    await logAudit({ category: "DATA", actor: { id: session.userId, name: session.name, role: session.role }, action: "DATA_LOCATION_MOVED", target: `LOCATION_MOVE:${move.id}|management_number:${managementNo}`, before: { location_id: row.current_location_id, location_path: row.current_location_path }, after: { location_id: target.id, location_path: target.display_path, moved_by: session.userId, moved_at: now }, reason });
    const response = { ok: true, lot: { ...row, ...patch }, move, prior_move_count: moves.filter((candidate) => candidate.management_no === managementNo).length };
    await completeIdempotent(operation.id, move.id, response);
    return NextResponse.json(response, { status: 201 });
  } catch (error) { return errorResponse(error); }
}

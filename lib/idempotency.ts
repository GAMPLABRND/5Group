import { createHash } from "node:crypto";
import { appendRow, ensureTab, getRows, updateRowById } from "@/lib/sheets";
import { newId } from "@/lib/audit";
import { nowISO } from "@/lib/kst";
import { TAB_HEADERS } from "@/lib/schema";

export class IdempotencyConflict extends Error { status = 409; }
function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, stable(item)]));
  return value;
}
export function requestHash(payload: unknown) { return createHash("sha256").update(JSON.stringify(stable(payload))).digest("hex"); }

export async function beginIdempotent(input: { key: string; actorId: string; action: string; payload: unknown }) {
  const key = input.key.trim();
  if (!key) throw new Error("request_id가 필요합니다.");
  await ensureTab("IDEMPOTENCY", [...TAB_HEADERS.IDEMPOTENCY]);
  const hash = requestHash(input.payload);
  const rows = await getRows("IDEMPOTENCY");
  const existing = rows.find((row) => row.key === key && row.actor_id === input.actorId && row.action === input.action);
  if (existing) {
    if (existing.request_hash !== hash) throw new IdempotencyConflict("같은 request_id에 다른 요청 내용을 사용할 수 없습니다.");
    if (existing.status !== "COMPLETED") throw new IdempotencyConflict("같은 요청이 처리 중입니다. 잠시 후 다시 확인해 주세요.");
    return { id: existing.id, replayed: true as const, response: JSON.parse(existing.response_json || "null") as unknown };
  }
  const id = newId();
  await appendRow("IDEMPOTENCY", { id, key, actor_id: input.actorId, action: input.action, request_hash: hash, target_id: "", status: "PENDING", response_json: "", created_at: nowISO(), completed_at: "" });
  return { id, replayed: false as const, response: null };
}

export async function completeIdempotent(id: string, targetId: string, response: unknown) {
  await updateRowById("IDEMPOTENCY", id, { target_id: targetId, status: "COMPLETED", response_json: JSON.stringify(response), completed_at: nowISO() });
}

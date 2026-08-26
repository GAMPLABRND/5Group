import { appendRow, ensureTab } from "@/lib/sheets";
import { nowISO } from "@/lib/kst";
import { TAB_HEADERS } from "@/lib/schema";
import type { AuditCategory } from "@/types";

export const AUDIT_TAB = "AUDIT";
export const AUDIT_HEADER = [...TAB_HEADERS.AUDIT];
export function newId(): string { return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`; }

const SECRET_KEY = /(password|private[_-]?key|token|cookie|secret)/i;
function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, SECRET_KEY.test(key) ? "[REDACTED]" : redact(item)]));
  }
  return value;
}
export function auditJson(value: unknown): string {
  if (value === undefined || value === null || value === "") return "{}";
  if (typeof value === "string") return value;
  const normalized = redact(value);
  if (normalized && typeof normalized === "object" && !Array.isArray(normalized)) {
    return JSON.stringify(Object.fromEntries(Object.entries(normalized as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))));
  }
  return JSON.stringify(normalized);
}

export type AuditEntry = {
  category: AuditCategory;
  actor: { id: string; name?: string; role?: string };
  action: string;
  target?: string;
  before?: unknown;
  after?: unknown;
  reason?: string;
};

export async function logAudit(entry: AuditEntry) {
  const row = {
    id: newId(), category: entry.category, actor_id: entry.actor.id, actor_name: entry.actor.name ?? "",
    role: entry.actor.role ?? "", action: entry.action, target: entry.target ?? "", before_value: auditJson(entry.before),
    after_value: auditJson(entry.after), reason: entry.reason ?? "", timestamp_kst: nowISO(),
  };
  try { await appendRow(AUDIT_TAB, row); }
  catch { await ensureTab(AUDIT_TAB, AUDIT_HEADER); await appendRow(AUDIT_TAB, row); }
  return row;
}

export async function logAuditSafe(entry: AuditEntry) {
  try { return await logAudit(entry); }
  catch (error) { console.error("[audit] 감사추적 기록 실패:", error); return null; }
}

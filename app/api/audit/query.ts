import { auditJson } from "@/lib/audit";
import { todayKST } from "@/lib/kst";
import { getRows } from "@/lib/sheets";
import type { AuditRow } from "@/types";

export type AuditFilters = {
  category?: string;
  actor_id?: string;
  from_kst?: string;
  to_kst?: string;
  action?: string;
  management_number?: string;
};

const SECRET_TEXT = /(password|temporary[_-]?password|private[_-]?key|token|cookie|secret|비밀번호)\s*[:=]\s*[^,}\s]+/gi;

function sanitizeValue(value: string) {
  if (!value) return "{}";
  try {
    return auditJson(JSON.parse(value));
  } catch {
    return value.replace(SECRET_TEXT, "$1:[REDACTED]");
  }
}

export function sanitizeAuditRow(row: Record<string, string>): AuditRow {
  return {
    id: row.id,
    category: row.category,
    actor_id: row.actor_id,
    actor_name: row.actor_name,
    role: row.role,
    action: row.action,
    target: row.target,
    before_value: sanitizeValue(row.before_value),
    after_value: sanitizeValue(row.after_value),
    reason: sanitizeValue(row.reason) === "{}" ? "" : sanitizeValue(row.reason),
    timestamp_kst: row.timestamp_kst,
  };
}

export async function queryAuditRows(filters: AuditFilters) {
  const rows = (await getRows("AUDIT")).map(sanitizeAuditRow);
  const actor = filters.actor_id?.trim().toLowerCase();
  const action = filters.action?.trim().toLowerCase();
  const management = filters.management_number?.trim().toLowerCase();
  return rows
    .filter((row) => {
      const date = todayKST(row.timestamp_kst);
      return (
        (!filters.category || row.category === filters.category) &&
        (!actor || row.actor_id.toLowerCase().includes(actor) || row.actor_name.toLowerCase().includes(actor)) &&
        (!action || row.action.toLowerCase().includes(action)) &&
        (!management || row.target.toLowerCase().includes(management)) &&
        (!filters.from_kst || date >= filters.from_kst) &&
        (!filters.to_kst || date <= filters.to_kst)
      );
    })
    .sort((left, right) => Date.parse(right.timestamp_kst) - Date.parse(left.timestamp_kst));
}

export function filtersFromSearch(search: URLSearchParams): AuditFilters {
  return {
    category: search.get("category") ?? "",
    actor_id: search.get("actor_id") ?? "",
    from_kst: search.get("from_kst") ?? "",
    to_kst: search.get("to_kst") ?? "",
    action: search.get("action") ?? "",
    management_number: search.get("management_number") ?? "",
  };
}

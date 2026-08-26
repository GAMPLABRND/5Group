export const ROLES = ["ADMIN", "TESTER", "APPROVER"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = { ADMIN: "관리자", TESTER: "사용자", APPROVER: "검토자" };
export const RECEIPT_STATUSES = ["DRAFT", "PENDING_APPROVAL", "APPROVED", "REJECTED"] as const;
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];
export const INVENTORY_STATUSES = ["UNOPENED", "OPENED", "EXHAUSTED", "EXPIRED", "DISPOSED"] as const;
export type InventoryStatus = (typeof INVENTORY_STATUSES)[number];
export const REQUEST_DECISIONS = ["PENDING", "APPROVED", "REJECTED"] as const;
export type RequestDecision = (typeof REQUEST_DECISIONS)[number];

export const STATUS_LABELS: Record<string, string> = {
  DRAFT: "임시저장", PENDING: "승인대기", PENDING_APPROVAL: "승인대기", APPROVED: "승인완료",
  REJECTED: "반려", UNOPENED: "미개봉", OPENED: "개봉", EXHAUSTED: "소진", EXPIRED: "만료",
  DISPOSED: "폐기", VALID: "유효", INVALID: "무효", ACTIVE: "활성", INACTIVE: "비활성",
  LOCKED: "잠금", UNLOCKED: "잠금 해제", TEMPORARY: "임시 비밀번호 변경 필요", CURRENT: "정상",
  COMPLETED: "이수완료",
};

export type PasswordState = "TEMPORARY" | "CURRENT" | "EXPIRED";
export type Session = {
  sessionId: string; userId: string; name: string; role: Role;
  passwordState: PasswordState; mustChangePassword: boolean;
};

export type UserRow = {
  id: string; user_id: string; name: string; password: string; role: string; status: string;
  lock_state: string; failed_login_count: string; password_state: string; must_change_password: string;
  password_changed_at: string; password_expires_at: string; created_at: string; updated_at: string;
};
export type AccountOption = { user_id: string; name: string; role: string; initial: boolean };
export type AuditCategory = "SECURITY" | "DATA";
export type AuditRow = {
  id: string; category: string; actor_id: string; actor_name: string; role: string; action: string;
  target: string; before_value: string; after_value: string; reason: string; timestamp_kst: string;
};
export type ItemRow = Record<string, string> & {
  id: string; item_code: string; item_type: string; detail_category: string; item_name: string;
  manufacturer_id: string; manufacturer_name: string; base_uom: string; active_status: string;
};
export type LotRow = Record<string, string> & {
  id: string; management_no: string; item_id: string; item_type: string; item_name: string;
  receipt_status: string; current_quantity: string; uom: string; inventory_status: string;
  actual_usable_expiry_date: string; current_location_id: string; current_location_path: string;
};
export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

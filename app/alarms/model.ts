export type AlertType =
  | "MANUFACTURER_EXPIRY_SOON"
  | "POST_OPEN_EXPIRY_SOON"
  | "EXPIRED"
  | "LOW_STOCK";

export type AlarmRow = {
  id: string;
  alert_type: AlertType;
  item_id: string;
  item_name: string;
  management_no: string;
  lot_no: string;
  expiry_date: string;
  remaining_days: number | null;
  current_quantity: string;
  uom: string;
  inventory_status: string;
  location: string;
  calculated_at: string;
  detail: string;
};

export const ALERT_LABELS: Record<AlertType, string> = {
  MANUFACTURER_EXPIRY_SOON: "제조사 유효기간 임박",
  POST_OPEN_EXPIRY_SOON: "개봉 후 사용기한 임박",
  EXPIRED: "만료",
  LOW_STOCK: "재고 부족",
};

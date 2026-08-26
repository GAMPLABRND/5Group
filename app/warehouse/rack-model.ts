export type WarehouseRow = Record<string, string>;
export type WarehouseLocation = WarehouseRow & { lots: WarehouseRow[]; lot_count: number };
export type RackLayout = { warehouse: string; rack: string; columns: string[]; levels: string[]; cell_capacity?: number };
export type RackRisk = "danger" | "warning" | "normal" | "empty";
export type RackCell = { key: string; warehouse: string; rack: string; column: string; level: string; location?: WarehouseLocation; lots: WarehouseRow[] };

export function rackKey(warehouse: string, rack: string) { return `${warehouse}\u0000${rack}`; }
export function cellKey(warehouse: string, rack: string, column: string, level: string) { return `${rackKey(warehouse, rack)}\u0000${column}\u0000${level}`; }

export function buildRackCells(layout: RackLayout, locations: WarehouseLocation[]): RackCell[] {
  const locationByCell = new Map(locations.map((location) => [cellKey(location.warehouse, location.rack, location.column, location.level), location]));
  return layout.levels.flatMap((level) => layout.columns.map((column) => {
    const key = cellKey(layout.warehouse, layout.rack, column, level);
    const location = locationByCell.get(key);
    return { key, warehouse: layout.warehouse, rack: layout.rack, column, level, location, lots: location?.lots ?? [] };
  }));
}

export function lotRisk(lot: WarehouseRow, todayKst: string): RackRisk {
  if (lot.inventory_status === "DISPOSED") return "empty";
  if (lot.inventory_status === "EXPIRED") return "danger";
  const expiry = lot.actual_usable_expiry_date || lot.manufacturer_expiry_date;
  if (!expiry) return "empty";
  const today = Date.parse(`${todayKst}T00:00:00+09:00`);
  const expires = Date.parse(`${expiry.slice(0, 10)}T00:00:00+09:00`);
  if (!Number.isFinite(today) || !Number.isFinite(expires)) return "empty";
  const days = Math.floor((expires - today) / 86_400_000);
  if (days <= 30) return "danger";
  if (days <= 90) return "warning";
  return "normal";
}

export function cellRisk(cell: RackCell, todayKst: string): RackRisk {
  const risks = cell.lots.map((lot) => lotRisk(lot, todayKst));
  if (risks.includes("danger")) return "danger";
  if (risks.includes("warning")) return "warning";
  if (risks.includes("normal")) return "normal";
  return "empty";
}

export function riskCounts(lots: WarehouseRow[], todayKst: string) {
  const active = lots.filter((lot) => lot.inventory_status !== "DISPOSED");
  return active.reduce((counts, lot) => {
    const risk = lotRisk(lot, todayKst);
    if (risk !== "empty") counts[risk] += 1;
    return counts;
  }, { total: active.length, danger: 0, warning: 0, normal: 0 });
}

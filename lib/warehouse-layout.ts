export type RackLayout = {
  warehouse: string;
  rack: string;
  columns: string[];
  levels: string[];
  cell_capacity?: number;
};

type DemoRackLayout = RackLayout & { seed_prefix: string };

// 교육용 UI 검증 레이아웃. 실제 배치 기준이 확정되면 API 또는 별도 설정 공급자로 교체한다.
// 셀 최대 보관 수량은 아직 정해지지 않아 cell_capacity를 지정하지 않는다.
const DEMO_RACK_LAYOUTS: DemoRackLayout[] = [
  { warehouse: "품질관리실", rack: "A", columns: ["01", "02", "03", "04", "05", "06"], levels: ["05", "04", "03", "02", "01"], seed_prefix: "qa-a" },
  { warehouse: "품질관리실", rack: "B", columns: ["01", "02", "03", "04", "05"], levels: ["04", "03", "02", "01"], seed_prefix: "qa-b" },
  { warehouse: "교육용 창고", rack: "C", columns: ["01", "02", "03", "04", "05", "06", "07", "08"], levels: ["05", "04", "03", "02", "01"], seed_prefix: "training-c" },
];

export const WAREHOUSE_LAYOUT_SOURCE = "DEMO_SEED";
export const WAREHOUSE_RACK_SETTINGS: { cell_capacity?: number } = {};

export function demoRackLayouts(): RackLayout[] {
  return DEMO_RACK_LAYOUTS.map((layout) => ({ warehouse: layout.warehouse, rack: layout.rack, columns: [...layout.columns], levels: [...layout.levels], cell_capacity: layout.cell_capacity }));
}

export function demoLocationId(seedPrefix: string, column: string, level: string) {
  return `seed:loc:${seedPrefix}-${column}-${level}`;
}

export function buildDemoLocations(): (Record<string, string> & { id: string })[] {
  return DEMO_RACK_LAYOUTS.flatMap((layout) => layout.levels.flatMap((level) => layout.columns.map((column) => ({
    id: demoLocationId(layout.seed_prefix, column, level),
    warehouse: layout.warehouse,
    rack: layout.rack,
    column,
    level,
    display_path: `${layout.warehouse} / ${layout.rack} / ${column} / ${level}`,
    active_status: "ACTIVE",
    created_by: "SYSTEM",
    created_at: "2026-08-25T09:00:00+09:00",
    updated_by: "SYSTEM",
    updated_at: "2026-08-25T09:00:00+09:00",
  }))));
}

function compareAxis(a: string, b: string) {
  const aNumber = Number(a);
  const bNumber = Number(b);
  if (Number.isFinite(aNumber) && Number.isFinite(bNumber)) return aNumber - bNumber;
  return a.localeCompare(b, "ko", { numeric: true });
}

export function resolveRackLayouts(locations: Record<string, string>[]): RackLayout[] {
  const layouts = new Map<string, RackLayout>();
  for (const layout of demoRackLayouts()) layouts.set(`${layout.warehouse}\u0000${layout.rack}`, layout);
  for (const location of locations.filter((row) => row.active_status === "ACTIVE")) {
    const key = `${location.warehouse}\u0000${location.rack}`;
    const layout = layouts.get(key) ?? { warehouse: location.warehouse, rack: location.rack, columns: [], levels: [] };
    if (!layout.columns.includes(location.column)) layout.columns.push(location.column);
    if (!layout.levels.includes(location.level)) layout.levels.push(location.level);
    layout.columns.sort(compareAxis);
    layout.levels.sort((a, b) => compareAxis(b, a));
    layouts.set(key, layout);
  }
  return [...layouts.values()].sort((a, b) => a.warehouse.localeCompare(b.warehouse, "ko") || a.rack.localeCompare(b.rack, "ko", { numeric: true }));
}

import { NextResponse } from "next/server";
import { getRows } from "@/lib/sheets";
import { todayKST } from "@/lib/kst";
import { resolveRackLayouts, WAREHOUSE_LAYOUT_SOURCE, WAREHOUSE_RACK_SETTINGS } from "@/lib/warehouse-layout";
import { errorResponse, projectedLot, requireApiRole } from "@/app/api/lots/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET() {
  try {
    await requireApiRole(["ADMIN", "TESTER", "APPROVER"]);
    const [locations, lots, moves] = await Promise.all([getRows("LOCATIONS"), getRows("LOTS"), getRows("LOCATION_MOVES")]);
    const orderedMoves = moves.sort((a, b) => b.moved_at.localeCompare(a.moved_at));
    const lastMoveByManagementNo = new Map<string, string>();
    for (const move of orderedMoves) if (!lastMoveByManagementNo.has(move.management_no)) lastMoveByManagementNo.set(move.management_no, move.moved_at);
    const lotRows: Record<string, string>[] = lots.filter((lot) => lot.receipt_status === "APPROVED").map((lot) => {
      const projected = projectedLot(lot);
      return { ...projected, last_location_moved_at: lastMoveByManagementNo.get(projected.management_no) ?? "" };
    });
    const hierarchy = locations.map((location) => {
      const placedLots = lotRows.filter((lot) => lot.current_location_id === location.id);
      return { location, lots: placedLots, lot_count: placedLots.length };
    }).sort((a, b) => a.location.display_path.localeCompare(b.location.display_path)).map((node) => ({ ...node.location, lots: node.lots, lot_count: node.lot_count }));
    return NextResponse.json({
      hierarchy,
      locations,
      lots: lotRows,
      moves: orderedMoves,
      rack_layouts: resolveRackLayouts(locations),
      layout_source: WAREHOUSE_LAYOUT_SOURCE,
      rack_settings: { cell_capacity: WAREHOUSE_RACK_SETTINGS.cell_capacity ?? null },
      today_kst: todayKST(),
    });
  } catch (error) { return errorResponse(error); }
}

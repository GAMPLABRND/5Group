import { NextResponse } from "next/server";
import { getRows } from "@/lib/sheets";
import { errorResponse, findLot, projectedLot, requireApiRole } from "@/app/api/lots/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

function eventTime(row: Record<string, string>) {
  return row.moved_at || row.invalidated_at || row.used_at || row.opened_at || row.decided_at || row.requested_at || row.updated_at || row.created_at || "";
}

export async function GET(_request: Request, { params }: { params: Promise<{ management_no: string }> }) {
  try {
    await requireApiRole(["ADMIN", "TESTER", "APPROVER"]);
    const managementNo = decodeURIComponent((await params).management_no);
    const [{ row }, approvals, openings, usage, adjustments, disposals, moves, msds] = await Promise.all([
      findLot(managementNo), getRows("APPROVALS"), getRows("OPENINGS"), getRows("USAGE"),
      getRows("ADJUSTMENTS"), getRows("DISPOSALS"), getRows("LOCATION_MOVES"), getRows("MSDS"),
    ]);
    const histories = [
      ...approvals.filter((item) => item.management_no === managementNo).map((item) => ({ ...item, history_type: "APPROVAL" })),
      ...openings.filter((item) => item.management_no === managementNo).map((item) => ({ ...item, history_type: "OPENING" })),
      ...usage.filter((item) => item.management_no === managementNo).map((item) => ({ ...item, history_type: "USAGE" })),
      ...adjustments.filter((item) => item.management_no === managementNo).map((item) => ({ ...item, history_type: "ADJUSTMENT" })),
      ...disposals.filter((item) => item.management_no === managementNo).map((item) => ({ ...item, history_type: "DISPOSAL" })),
      ...moves.filter((item) => item.management_no === managementNo).map((item) => ({ ...item, history_type: "LOCATION_MOVE" })),
    ].sort((a, b) => eventTime(a).localeCompare(eventTime(b)));
    return NextResponse.json({
      lot: projectedLot(row), histories,
      approvals: approvals.filter((item) => item.management_no === managementNo),
      openings: openings.filter((item) => item.management_no === managementNo),
      usage: usage.filter((item) => item.management_no === managementNo),
      adjustments: adjustments.filter((item) => item.management_no === managementNo),
      disposals: disposals.filter((item) => item.management_no === managementNo),
      location_moves: moves.filter((item) => item.management_no === managementNo),
      msds: msds.filter((item) => item.item_id === row.item_id && item.active_status === "ACTIVE"),
    });
  } catch (error) { return errorResponse(error); }
}

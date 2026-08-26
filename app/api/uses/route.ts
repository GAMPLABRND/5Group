import { NextResponse } from "next/server";
import { getRows } from "@/lib/sheets";
import { errorResponse, projectedLot, requireApiRole } from "@/app/api/lots/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET() {
  try {
    const session = await requireApiRole(["TESTER"]);
    const [lots, usage] = await Promise.all([getRows("LOTS"), getRows("USAGE")]);
    const selectableLots = lots
      .filter((row) => row.receipt_status === "APPROVED")
      .map(projectedLot)
      .filter((row) => !["EXPIRED", "DISPOSED"].includes(row.inventory_status));
    return NextResponse.json({ lots: selectableLots, usage: usage.filter((row) => row.used_by === session.userId).sort((a, b) => b.used_at.localeCompare(a.used_at)) });
  } catch (error) { return errorResponse(error); }
}

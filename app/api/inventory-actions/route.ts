import { NextResponse } from "next/server";
import { getRows } from "@/lib/sheets";
import { errorResponse, projectedLot, requireApiRole } from "@/app/api/lots/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET() {
  try {
    await requireApiRole(["ADMIN", "TESTER", "APPROVER"]);
    const [lots, adjustments, disposals] = await Promise.all([getRows("LOTS"), getRows("ADJUSTMENTS"), getRows("DISPOSALS")]);
    return NextResponse.json({ lots: lots.filter((row) => row.receipt_status === "APPROVED").map(projectedLot), adjustments: adjustments.sort((a, b) => b.requested_at.localeCompare(a.requested_at)), disposals: disposals.sort((a, b) => b.requested_at.localeCompare(a.requested_at)) });
  } catch (error) { return errorResponse(error); }
}


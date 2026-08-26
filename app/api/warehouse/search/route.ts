import { NextResponse } from "next/server";
import { getRows } from "@/lib/sheets";
import { errorResponse, projectedLot, requireApiRole } from "@/app/api/lots/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requireApiRole(["ADMIN", "TESTER", "APPROVER"]);
    const query = new URL(request.url).searchParams.get("q")?.trim().toLowerCase() ?? "";
    const lots = await getRows("LOTS");
    const results = lots.filter((lot) => lot.receipt_status === "APPROVED" && (!query || lot.item_name.toLowerCase().includes(query) || lot.lot_no.toLowerCase().includes(query) || lot.management_no.toLowerCase().includes(query))).map(projectedLot);
    return NextResponse.json({ results, query });
  } catch (error) { return errorResponse(error); }
}


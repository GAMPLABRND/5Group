import { NextResponse } from "next/server";
import { getRows } from "@/lib/sheets";
import { apiError, requireMasterApi } from "@/app/api/master-data/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET() {
  const auth = await requireMasterApi("/api/master-data");
  if (auth.response) return auth.response;
  try {
    const [items, manufacturers, locations, msds] = await Promise.all([
      getRows("ITEMS"), getRows("MANUFACTURERS"), getRows("LOCATIONS"), getRows("MSDS"),
    ]);
    return NextResponse.json({ items: items.map((row) => ({ ...row, base_quantity: row.base_quantity || "1" })), manufacturers, locations, msds });
  } catch (error) { return apiError(error); }
}

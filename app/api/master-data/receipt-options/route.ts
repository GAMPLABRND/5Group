import { NextResponse } from "next/server";
import { getRows } from "@/lib/sheets";
import { apiError, requireMasterApi } from "@/app/api/master-data/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET() {
  const auth = await requireMasterApi("/api/master-data/receipt-options");
  if (auth.response) return auth.response;
  try {
    const [items, manufacturers, locations] = await Promise.all([getRows("ITEMS"), getRows("MANUFACTURERS"), getRows("LOCATIONS")]);
    const activeManufacturerIds = new Set(manufacturers.filter((row) => row.active_status === "ACTIVE").map((row) => row.id));
    return NextResponse.json({
      items: items.filter((row) => row.active_status === "ACTIVE" && activeManufacturerIds.has(row.manufacturer_id)).map((row) => ({ ...row, base_quantity: row.base_quantity || "1" })),
      locations: locations.filter((row) => row.active_status === "ACTIVE"),
    });
  } catch (error) { return apiError(error); }
}

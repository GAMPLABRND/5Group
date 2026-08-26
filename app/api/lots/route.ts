import { NextResponse } from "next/server";
import { getRows } from "@/lib/sheets";
import { errorResponse, projectedLot, requireApiRole } from "@/app/api/lots/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requireApiRole(["ADMIN", "TESTER", "APPROVER"]);
    const url = new URL(request.url);
    const [lots, moves] = await Promise.all([getRows("LOTS"), getRows("LOCATION_MOVES")]);
    const filters = {
      item_type: url.searchParams.get("item_type")?.trim() ?? "",
      detail_category: url.searchParams.get("detail_category")?.trim() ?? "",
      item_name: url.searchParams.get("item_name")?.trim().toLowerCase() ?? "",
      manufacturer: url.searchParams.get("manufacturer")?.trim().toLowerCase() ?? "",
      lot_no: url.searchParams.get("lot_no")?.trim().toLowerCase() ?? "",
      management_no: (url.searchParams.get("management_no") || url.searchParams.get("barcode") || "").trim().toLowerCase(),
      receipt_status: url.searchParams.get("receipt_status")?.trim() ?? "",
      inventory_status: url.searchParams.get("inventory_status")?.trim() ?? "",
      location: url.searchParams.get("location")?.trim().toLowerCase() ?? "",
      manufacturer_expiry_from: url.searchParams.get("manufacturer_expiry_from")?.trim() ?? "",
      manufacturer_expiry_to: url.searchParams.get("manufacturer_expiry_to")?.trim() ?? "",
      actual_expiry_from: url.searchParams.get("actual_expiry_from")?.trim() ?? "",
      actual_expiry_to: url.searchParams.get("actual_expiry_to")?.trim() ?? "",
    };
    const result = lots.map((row) => {
      const baseQuantity = row.base_quantity || "1";
      const derivedEa = Number(row.receipt_quantity) / Number(baseQuantity);
      return { ...row, base_quantity: baseQuantity, receipt_ea: row.receipt_ea || (Number.isInteger(derivedEa) ? String(derivedEa) : "") };
    }).map(projectedLot).filter((row) =>
      (!filters.item_type || row.item_type === filters.item_type) &&
      (!filters.detail_category || row.detail_category === filters.detail_category) &&
      (!filters.item_name || row.item_name.toLowerCase().includes(filters.item_name)) &&
      (!filters.manufacturer || row.manufacturer_name.toLowerCase().includes(filters.manufacturer)) &&
      (!filters.lot_no || row.lot_no.toLowerCase().includes(filters.lot_no)) &&
      (!filters.management_no || row.management_no.toLowerCase().includes(filters.management_no)) &&
      (!filters.receipt_status || row.receipt_status === filters.receipt_status) &&
      (!filters.inventory_status || row.inventory_status === filters.inventory_status) &&
      (!filters.location || row.current_location_path.toLowerCase().includes(filters.location)) &&
      (!filters.manufacturer_expiry_from || row.manufacturer_expiry_date >= filters.manufacturer_expiry_from) &&
      (!filters.manufacturer_expiry_to || row.manufacturer_expiry_date <= filters.manufacturer_expiry_to) &&
      (!filters.actual_expiry_from || row.actual_usable_expiry_date >= filters.actual_expiry_from) &&
      (!filters.actual_expiry_to || row.actual_usable_expiry_date <= filters.actual_expiry_to)
    ).map((row) => ({ ...row, location_move_count: moves.filter((move) => move.management_no === row.management_no).length }));
    return NextResponse.json({ lots: result, filters });
  } catch (error) { return errorResponse(error); }
}

import { NextResponse } from "next/server";
import { logAudit, newId } from "@/lib/audit";
import { beginIdempotent, completeIdempotent } from "@/lib/idempotency";
import { nextFourDigitCode } from "@/lib/inventory";
import { nowISO } from "@/lib/kst";
import { TAB_HEADERS } from "@/lib/schema";
import { appendRow, ensureTab, getRows } from "@/lib/sheets";
import { ensureColumns } from "@/lib/sheet-columns";
import { apiError, msdsValues, requireMasterApi, validateItem } from "@/app/api/master-data/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET() {
  const auth = await requireMasterApi("/api/master-data/items");
  if (auth.response) return auth.response;
  try { return NextResponse.json({ items: (await getRows("ITEMS")).map((row) => ({ ...row, base_quantity: row.base_quantity || "1" })) }); }
  catch (error) { return apiError(error); }
}

export async function POST(req: Request) {
  const auth = await requireMasterApi("/api/master-data/items", true);
  if (auth.response) return auth.response;
  try {
    const body = await req.json() as Record<string, unknown>;
    const values = validateItem(body);
    const manufacturer = (await getRows("MANUFACTURERS")).find((row) => row.id === values.manufacturer_id && row.active_status === "ACTIVE");
    if (!manufacturer) throw new Error("활성 상태의 제조사를 선택해야 합니다.");
    const itemValues = { ...values, manufacturer_name: manufacturer.manufacturer_name };
    const hasMsds = Boolean(String(body.msds_document_name ?? "").trim() || String(body.msds_reference_url ?? "").trim());
    const msdsInput = hasMsds ? msdsValues({ item_id: "PENDING_ITEM", document_name: body.msds_document_name, reference_url: body.msds_reference_url, active_status: "ACTIVE" }) : null;
    const operation = await beginIdempotent({ key: String(body.request_id ?? ""), actorId: auth.session.userId, action: "DATA_MASTER_CREATED:ITEM", payload: { values: itemValues, msds: msdsInput } });
    if (operation.replayed) return NextResponse.json(operation.response);
    await ensureTab("ITEMS", [...TAB_HEADERS.ITEMS]);
    await ensureColumns("ITEMS", TAB_HEADERS.ITEMS);
    const rows = await getRows("ITEMS");
    const itemCode = nextFourDigitCode(rows, "item_code", itemValues.item_type === "시약" ? "RGT-" : "STD-");
    const now = nowISO();
    const row = { id: newId(), item_code: itemCode, ...itemValues, created_by: auth.session.userId, created_at: now, updated_by: auth.session.userId, updated_at: now };
    await appendRow("ITEMS", row);
    await logAudit({ category: "DATA", actor: { id: auth.session.userId, name: auth.session.name, role: auth.session.role }, action: "DATA_MASTER_CREATED", target: `ITEM:${row.id}`, before: {}, after: row });
    let msds = null;
    if (msdsInput) {
      await ensureTab("MSDS", [...TAB_HEADERS.MSDS]);
      msds = { id: newId(), ...msdsInput, item_id: row.id, registered_by: auth.session.userId, registered_at: now };
      await appendRow("MSDS", msds);
      await logAudit({ category: "DATA", actor: { id: auth.session.userId, name: auth.session.name, role: auth.session.role }, action: "DATA_MASTER_CREATED", target: `MSDS:${msds.id}`, before: {}, after: msds });
    }
    const response = { ok: true, item: row, msds };
    await completeIdempotent(operation.id, row.id, response);
    return NextResponse.json(response, { status: 201 });
  } catch (error) { return apiError(error); }
}

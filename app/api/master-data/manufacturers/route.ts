import { NextResponse } from "next/server";
import { logAudit, newId } from "@/lib/audit";
import { beginIdempotent, completeIdempotent } from "@/lib/idempotency";
import { nowISO } from "@/lib/kst";
import { TAB_HEADERS } from "@/lib/schema";
import { appendRow, ensureTab, getRows } from "@/lib/sheets";
import { apiError, requireMasterApi, status, text } from "@/app/api/master-data/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET() {
  const auth = await requireMasterApi("/api/master-data/manufacturers");
  if (auth.response) return auth.response;
  try { return NextResponse.json({ manufacturers: await getRows("MANUFACTURERS") }); }
  catch (error) { return apiError(error); }
}

export async function POST(req: Request) {
  const auth = await requireMasterApi("/api/master-data/manufacturers", true);
  if (auth.response) return auth.response;
  try {
    const body = await req.json() as Record<string, unknown>;
    const values = { manufacturer_name: text(body.manufacturer_name, "제조사명"), active_status: status(body.active_status) };
    const operation = await beginIdempotent({ key: String(body.request_id ?? ""), actorId: auth.session.userId, action: "DATA_MASTER_CREATED:MANUFACTURER", payload: values });
    if (operation.replayed) return NextResponse.json(operation.response);
    await ensureTab("MANUFACTURERS", [...TAB_HEADERS.MANUFACTURERS]);
    const rows = await getRows("MANUFACTURERS");
    if (rows.some((row) => row.manufacturer_name.toLowerCase() === values.manufacturer_name.toLowerCase())) throw new Error("이미 등록된 제조사명입니다.");
    const now = nowISO();
    const row = { id: newId(), ...values, created_by: auth.session.userId, created_at: now, updated_by: auth.session.userId, updated_at: now };
    await appendRow("MANUFACTURERS", row);
    await logAudit({ category: "DATA", actor: { id: auth.session.userId, name: auth.session.name, role: auth.session.role }, action: "DATA_MASTER_CREATED", target: `MANUFACTURER:${row.id}`, before: {}, after: row });
    const response = { ok: true, manufacturer: row };
    await completeIdempotent(operation.id, row.id, response);
    return NextResponse.json(response, { status: 201 });
  } catch (error) { return apiError(error); }
}

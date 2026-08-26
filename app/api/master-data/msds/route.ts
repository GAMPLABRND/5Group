import { NextResponse } from "next/server";
import { logAudit, newId } from "@/lib/audit";
import { beginIdempotent, completeIdempotent } from "@/lib/idempotency";
import { nowISO } from "@/lib/kst";
import { TAB_HEADERS } from "@/lib/schema";
import { appendRow, ensureTab, getRows } from "@/lib/sheets";
import { apiError, msdsValues, requireMasterApi } from "@/app/api/master-data/_shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET() {
  const auth = await requireMasterApi("/api/master-data/msds");
  if (auth.response) return auth.response;
  try { return NextResponse.json({ msds: await getRows("MSDS") }); }
  catch (error) { return apiError(error); }
}

export async function POST(req: Request) {
  const auth = await requireMasterApi("/api/master-data/msds", true);
  if (auth.response) return auth.response;
  try {
    const body = await req.json() as Record<string, unknown>;
    const values = msdsValues(body);
    const items = await getRows("ITEMS");
    if (!items.some((row) => row.id === values.item_id)) throw new Error("연결할 품목 기준정보를 찾을 수 없습니다.");
    const operation = await beginIdempotent({ key: String(body.request_id ?? ""), actorId: auth.session.userId, action: "DATA_MASTER_CREATED:MSDS", payload: values });
    if (operation.replayed) return NextResponse.json(operation.response);
    await ensureTab("MSDS", [...TAB_HEADERS.MSDS]);
    const row = { id: newId(), ...values, registered_by: auth.session.userId, registered_at: nowISO() };
    await appendRow("MSDS", row);
    await logAudit({ category: "DATA", actor: { id: auth.session.userId, name: auth.session.name, role: auth.session.role }, action: "DATA_MASTER_CREATED", target: `MSDS:${row.id}`, before: {}, after: row });
    const response = { ok: true, msds: row };
    await completeIdempotent(operation.id, row.id, response);
    return NextResponse.json(response, { status: 201 });
  } catch (error) { return apiError(error); }
}

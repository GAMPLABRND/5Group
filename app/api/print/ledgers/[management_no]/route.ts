import { NextResponse } from "next/server";
import { getApiSession } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { beginIdempotent, completeIdempotent, IdempotencyConflict } from "@/lib/idempotency";
import { buildLedger, ledgerDocumentNo } from "@/app/print/_data";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const DENIED = "권한이 없는 화면 또는 기능에 접근을 시도하면 접근이 차단되고 안내 메시지가 표시된 후 메인 화면으로 이동한다.";

export async function GET(_request: Request, context: { params: Promise<{ management_no: string }> }) {
  const session = await getApiSession(["ADMIN", "TESTER", "APPROVER"]);
  if (!session) return NextResponse.json({ error: DENIED }, { status: 403 });
  try {
    const { management_no } = await context.params;
    return NextResponse.json({ ledger: await buildLedger(decodeURIComponent(management_no)) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "관리대장을 불러오지 못했습니다." }, { status: 404 });
  }
}

export async function POST(request: Request, context: { params: Promise<{ management_no: string }> }) {
  const session = await getApiSession(["ADMIN", "TESTER", "APPROVER"]);
  if (!session) return NextResponse.json({ error: DENIED }, { status: 403 });
  let body: { request_id?: string };
  try { body = await request.json() as { request_id?: string }; } catch { body = {}; }
  if (!body.request_id?.trim()) return NextResponse.json({ error: "request_id가 필요합니다." }, { status: 400 });
  try {
    const { management_no } = await context.params;
    const managementNo = decodeURIComponent(management_no);
    const ledger = await buildLedger(managementNo);
    const payload = { management_no: managementNo, item_type: ledger.lot.item_type, print_type: "LEDGER" };
    const operation = await beginIdempotent({ key: body.request_id, actorId: session.userId, action: "LEDGER_PRINT", payload });
    if (operation.replayed) return NextResponse.json(operation.response);
    const docNo = ledgerDocumentNo(managementNo);
    await logAudit({
      category: "DATA", actor: { id: session.userId, name: session.name, role: session.role }, action: "DATA_PRINT",
      target: `LEDGER:${docNo}|management_number:${managementNo}`,
      before: {}, after: { print_type: "ledger", item_type: ledger.lot.item_type, document_number: docNo, management_no: managementNo, transaction_count: ledger.transactions.length },
    });
    const response = { ok: true, document_number: docNo };
    await completeIdempotent(operation.id, managementNo, response);
    return NextResponse.json(response);
  } catch (error) {
    console.error("[ledgers:print]", error);
    if (error instanceof IdempotencyConflict) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: error instanceof Error ? error.message : "인쇄 감사추적을 기록하지 못했습니다." }, { status: 500 });
  }
}

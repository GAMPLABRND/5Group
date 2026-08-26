import Link from "next/link";
import { redirect } from "next/navigation";
import { buildDashboardData } from "@/app/api/dashboard/data";
import { Banner, Button, Card, Kpi, PageTitle, Table, Td } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { APP_NAME } from "@/lib/brand";
import { toKST } from "@/lib/kst";
import { ROLE_LABELS } from "@/types";
import type { AlarmRow } from "@/app/alarms/model";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const KPI_ICON_PATHS = {
  PENDING_APPROVAL: "M7 3h10v4H7zM5 7h14v14H5zM8 12h8M8 16h5",
  UNOPENED: "M4 7l8-4 8 4-8 4zM4 7v10l8 4 8-4V7M12 11v10",
  OPENED: "M4 10l8 4 8-4M4 10l4-6 4 4 4-4 4 6M4 10v8l8 3 8-3v-8",
  EXPIRY_SOON: "M7 3v3M17 3v3M4 8h16M5 5h14v16H5zM12 11v4l3 2",
  EXPIRED: "M8 3h8M8 21h8M9 3c0 5 6 5 6 9s-6 4-6 9M15 3c0 5-6 5-6 9s6 4 6 9",
  EXHAUSTED: "M9 3h6v4l3 4v10H6V11l3-4zM6 17h12",
  DISPOSED: "M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6M14 11v6",
  LOW_STOCK: "M4 8h16v12H4zM8 4h8v4M8 14h8M12 11v6",
} as const;

function DashboardIcon({ name }: { name: keyof typeof KPI_ICON_PATHS }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="h-16 w-16"><path d={KPI_ICON_PATHS[name]} /></svg>;
}

const KPI_ITEMS = [
  { key: "PENDING_APPROVAL", label: "승인대기", href: "/inventory?receipt_status=PENDING_APPROVAL", tone: "lavender" },
  { key: "LOW_STOCK", label: "재고 부족", href: "/alarms?alert_type=LOW_STOCK", tone: "teal" },
  { key: "EXPIRY_SOON", label: "유효기간 임박", href: "/alarms?alert_type=EXPIRY_SOON", tone: "ochre" },
  { key: "EXPIRED", label: "만료", href: "/inventory?inventory_status=EXPIRED", tone: "pink" },
] as const;

const LIST_TONES = {
  PENDING_APPROVAL: { border: "border-t-[#8B5CF6]", badge: "bg-[#EDE9FE] text-[#5B21B6]" },
  LOW_STOCK: { border: "border-t-[#0F766E]", badge: "bg-[#CCFBF1] text-[#115E59]" },
  EXPIRY_SOON: { border: "border-t-[#D97706]", badge: "bg-[#FEF3C7] text-[#92400E]" },
  EXPIRED: { border: "border-t-[#E11D48]", badge: "bg-[#FFE4E6] text-[#9F1239]" },
} as const;

function LotStatusList({
  title, status, rows, empty,
}: {
  title: string;
  status: "PENDING_APPROVAL" | "EXPIRED";
  rows: Array<Record<string, string>>;
  empty: string;
}) {
  const tone = LIST_TONES[status];
  return (
    <Card className={`border-t-4 ${tone.border}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[18px] font-semibold text-ink">{title}</h2>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${tone.badge}`}>{rows.length}건</span>
      </div>
      <Table columns={[{ label: "관리번호", width: "170px" }, { label: "품목명" }, { label: "Lot No.", width: "135px" }, { label: "상세", width: "74px", align: "center" }]} empty={empty}>
        {rows.slice(0, 6).map((lot) => <tr key={lot.id}>
          <Td code nowrap>{lot.management_no}</Td><Td clamp={2}>{lot.item_name}</Td><Td code nowrap>{lot.lot_no}</Td>
          <Td align="center"><Link className="text-sm font-semibold text-ink underline" href={`/inventory/${encodeURIComponent(lot.management_no)}`}>보기</Link></Td>
        </tr>)}
      </Table>
    </Card>
  );
}

function AlarmStatusList({
  title, status, rows, empty, href,
}: {
  title: string;
  status: "LOW_STOCK" | "EXPIRY_SOON";
  rows: AlarmRow[];
  empty: string;
  href: string;
}) {
  const tone = LIST_TONES[status];
  return (
    <Card className={`border-t-4 ${tone.border}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[18px] font-semibold text-ink">{title}</h2>
        <Link href={href} className={`rounded-full px-3 py-1 text-xs font-bold ${tone.badge}`}>{rows.length}건 전체보기</Link>
      </div>
      <Table columns={[{ label: "품목명" }, { label: status === "LOW_STOCK" ? "현재 재고" : "기한", width: "130px" }, { label: status === "LOW_STOCK" ? "기준" : "잔여일", width: "105px", align: "right" }]} empty={empty}>
        {rows.slice(0, 6).map((alarm) => <tr key={alarm.id}>
          <Td clamp={2}>{alarm.item_name}</Td>
          <Td code nowrap>{status === "LOW_STOCK" ? `${alarm.current_quantity} ${alarm.uom}` : alarm.expiry_date}</Td>
          <Td num nowrap>{status === "LOW_STOCK" ? alarm.detail.match(/최소 재고 기준 (.+)$/)?.[1] ?? "확인" : `D-${alarm.remaining_days}`}</Td>
        </tr>)}
      </Table>
    </Card>
  );
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mustChangePassword) redirect("/password?required=1");
  const [{ denied }, data] = await Promise.all([searchParams, buildDashboardData()]);
  const pendingLots = data.lots.filter((lot) => lot.receipt_status === "PENDING_APPROVAL");
  const expiredLots = data.lots.filter((lot) => lot.receipt_status === "APPROVED" && lot.inventory_status === "EXPIRED");
  const lowStockAlarms = data.alarms.filter((alarm) => alarm.alert_type === "LOW_STOCK");
  const expirySoonAlarms = data.alarms.filter((alarm) => ["MANUFACTURER_EXPIRY_SOON", "POST_OPEN_EXPIRY_SOON"].includes(alarm.alert_type));

  return (
    <div>
      {denied ? <Banner kind="error">접근 권한이 없습니다. 메인 화면으로 이동했습니다.</Banner> : null}
      <PageTitle
        title={`${APP_NAME} 대시보드`}
        description={`${session.name} (${session.userId}, ${ROLE_LABELS[session.role]}) 님의 현재 재고 현황입니다. 집계 기준 ${toKST(data.calculatedAt, true)}`}
        actions={<form action="/"><Button type="submit" variant="secondary">새로고침</Button></form>}
      />

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {KPI_ITEMS.map((item) => (
          <Link key={item.key} href={item.href} className="group relative block min-w-0 rounded-xl focus:outline-none focus:ring-2 focus:ring-ink focus:ring-offset-2 focus:ring-offset-canvas">
            <Kpi label={item.label} value={`${data.counts[item.key]}건`} tone={item.tone} icon={<DashboardIcon name={item.key} />} />
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-x-5 xl:grid-cols-2">
        <LotStatusList title="승인대기 목록" status="PENDING_APPROVAL" rows={pendingLots} empty="승인대기 Lot이 없습니다." />
        <AlarmStatusList title="재고 부족 목록" status="LOW_STOCK" rows={lowStockAlarms} href="/alarms?alert_type=LOW_STOCK" empty="재고 부족 품목이 없습니다." />
        <AlarmStatusList title="유효기간 임박 목록" status="EXPIRY_SOON" rows={expirySoonAlarms} href="/alarms?alert_type=EXPIRY_SOON" empty="유효기간 임박 Lot이 없습니다." />
        <LotStatusList title="만료 목록" status="EXPIRED" rows={expiredLots} empty="만료 Lot이 없습니다." />
      </div>
    </div>
  );
}

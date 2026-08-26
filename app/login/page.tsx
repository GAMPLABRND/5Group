import Image from "next/image";
import { redirect } from "next/navigation";
import { Banner, NoticeBox } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { getRows } from "@/lib/sheets";
import { APP_NAME, APP_SUBTITLE, CI_SRC, FOOTER_NOTICE, INITIAL_PASSWORD, INITIAL_PASSWORD_NOTICE, ORG_NAME } from "@/lib/brand";
import type { AccountOption } from "@/types";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const REQUIRED_ENV = ["GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_PRIVATE_KEY", "GOOGLE_SHEET_ID"] as const;

const LAB_ICONS = [
  { path: "M6 3h12M8 3v7l-4 9a2 2 0 0 0 1.8 2h12.4a2 2 0 0 0 1.8-2l-4-9V3M7 15h10", left: "5%", top: "3%", size: 24, rotate: -12, color: "text-brand-pink" },
  { path: "M8 3h8M10 3v14a4 4 0 0 0 8 0V3M10 13h8", left: "31%", top: "1%", size: 26, rotate: 9, color: "text-brand-teal" },
  { path: "M5 12h3l2-5 4 10 2-5h3M5 5h.01M19 19h.01M18 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0M8 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0", left: "60%", top: "4%", size: 25, rotate: -7, color: "text-brand-lavender" },
  { path: "M4 8h16M7 4h10l2 16H5zM8 14c2-2 6-2 8 0", left: "84%", top: "2%", size: 27, rotate: 14, color: "text-brand-ochre" },
  { path: "M9 3h6v5l5 10a2 2 0 0 1-2 3H6a2 2 0 0 1-2-3L9 8zM7 16h10", left: "12%", top: "25%", size: 32, rotate: 8, color: "text-brand-lavender" },
  { path: "M8 4h8M9 4v5l-5 9a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-5-9V4M7 16h10", left: "41%", top: "23%", size: 34, rotate: -15, color: "text-brand-peach" },
  { path: "M6 20h12M9 20v-3h6v3M10 17a5 5 0 0 1 4-8M14 9l3-4 2 2-3 4M8 4l4 4-2 2-4-4zM5 14h5", left: "72%", top: "25%", size: 35, rotate: 5, color: "text-brand-teal" },
  { path: "M7 3h10v18H7zM9 7h6M9 11h6M9 15h4", left: "91%", top: "28%", size: 31, rotate: -9, color: "text-brand-pink" },
  { path: "M6 3h12M8 3v7l-4 9a2 2 0 0 0 1.8 2h12.4a2 2 0 0 0 1.8-2l-4-9V3M7 15h10", left: "1%", top: "51%", size: 40, rotate: 11, color: "text-brand-ochre" },
  { path: "M8 3h8M10 3v14a4 4 0 0 0 8 0V3M10 13h8", left: "24%", top: "48%", size: 43, rotate: -8, color: "text-brand-mint" },
  { path: "M5 12h3l2-5 4 10 2-5h3M5 5h.01M19 19h.01M18 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0M8 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0", left: "50%", top: "52%", size: 44, rotate: 16, color: "text-brand-pink" },
  { path: "M4 8h16M7 4h10l2 16H5zM8 14c2-2 6-2 8 0", left: "77%", top: "49%", size: 46, rotate: -13, color: "text-brand-peach" },
  { path: "M6 20h12M9 20v-3h6v3M10 17a5 5 0 0 1 4-8M14 9l3-4 2 2-3 4M8 4l4 4-2 2-4-4zM5 14h5", left: "-2%", top: "75%", size: 52, rotate: -10, color: "text-brand-teal" },
  { path: "M9 3h6v5l5 10a2 2 0 0 1-2 3H6a2 2 0 0 1-2-3L9 8zM7 16h10", left: "18%", top: "72%", size: 56, rotate: 13, color: "text-brand-lavender" },
  { path: "M7 3h10v18H7zM9 7h6M9 11h6M9 15h4", left: "42%", top: "76%", size: 50, rotate: -17, color: "text-brand-ochre" },
  { path: "M8 4h8M9 4v5l-5 9a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-5-9V4M7 16h10", left: "61%", top: "70%", size: 62, rotate: 8, color: "text-brand-pink" },
  { path: "M8 3h8M10 3v14a4 4 0 0 0 8 0V3M10 13h8", left: "82%", top: "74%", size: 55, rotate: -6, color: "text-brand-mint" },
] as const;

function LaboratoryIllustration() {
  return (
    <div className="relative mt-10 h-52 overflow-hidden lg:h-60" aria-hidden="true">
      {LAB_ICONS.map((icon, index) => (
        <svg
          key={`${icon.left}-${icon.top}-${index}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`absolute ${icon.color}`}
          style={{ left: icon.left, top: icon.top, width: icon.size, height: icon.size, transform: `rotate(${icon.rotate}deg)` }}
        >
          <path d={icon.path} />
        </svg>
      ))}
    </div>
  );
}

async function loadAccounts(): Promise<{ accounts: AccountOption[]; error: string }> {
  try {
    const rows = await getRows("USERS");
    return {
      accounts: rows.filter((row) => row.status === "ACTIVE").map((row) => ({ user_id: row.user_id, name: row.name, role: row.role, initial: row.password === INITIAL_PASSWORD })),
      error: "",
    };
  } catch {
    return { accounts: [], error: "계정 목록을 불러오지 못했습니다. 시트 연결과 교육용 시드 준비 여부를 확인해 주세요." };
  }
}

export default async function LoginPage() {
  const session = await getSession();
  if (session) redirect(session.mustChangePassword ? "/password?required=1" : "/");
  const missing = REQUIRED_ENV.some((key) => !process.env[key]);
  const { accounts, error } = missing ? { accounts: [], error: "" } : await loadAccounts();

  return (
    <main className="min-h-screen bg-canvas p-4 md:p-8">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-[1280px] items-stretch gap-6 lg:grid-cols-[1fr_560px]">
        <section className="order-2 flex min-w-0 min-h-[320px] flex-col justify-between rounded-xl bg-surface-soft p-8 lg:order-1 lg:p-12">
          <div className="min-w-0">
            <p className="break-keep [overflow-wrap:anywhere] text-[13px] font-semibold tracking-[0.08em] text-muted">CSV 교육용 업무 흐름</p>
            <h2 className="mt-4 max-w-2xl break-keep [overflow-wrap:anywhere] text-[32px] font-medium leading-tight tracking-[-0.5px] text-ink md:text-[40px]">기준정보부터 Lot 재고와 감사추적까지 한 흐름으로 실습합니다.</h2>
            <p className="mt-5 max-w-xl break-keep [overflow-wrap:anywhere] text-[15px] leading-7 text-body">개별 계정, 역할 권한, 전자서명, 상태 전이와 데이터 완전성 통제를 Google Sheets 기반 교육 환경에서 확인합니다.</p>
          </div>
          <LaboratoryIllustration />
        </section>

        <section className="order-1 flex min-w-0 items-center lg:order-2">
          <div className="w-full min-w-0 rounded-lg border border-hairline bg-white p-8 shadow-modal md:p-12">
            <Image src={CI_SRC} alt={ORG_NAME} width={420} height={53} className="h-auto w-full max-w-[420px]" priority />
            <h1 className="mt-8 break-keep [overflow-wrap:anywhere] text-[32px] font-medium leading-[1.1] tracking-[-1px] text-ink md:text-[40px]">{APP_NAME}</h1>
            <p className="mb-6 mt-3 break-keep [overflow-wrap:anywhere] text-[15px] text-muted">{APP_SUBTITLE}</p>
            {missing ? <Banner kind="warn">Google Sheets 연결 환경이 준비되지 않았습니다. 강사용 설정 안내에 따라 환경을 준비해 주세요.</Banner> : null}
            {error ? <Banner kind="error">{error}</Banner> : null}
            <LoginForm accounts={accounts} />
            <div className="mt-6 min-w-0 break-keep [overflow-wrap:anywhere]"><NoticeBox title="빠른 QA 계정 안내">계정 선택 시 아이디와 고정 비밀번호가 함께 입력됩니다. {INITIAL_PASSWORD_NOTICE}</NoticeBox></div>
            <p className="mt-5 break-keep [overflow-wrap:anywhere] text-center text-[12px] text-muted">{FOOTER_NOTICE}</p>
          </div>
        </section>
      </div>
    </main>
  );
}

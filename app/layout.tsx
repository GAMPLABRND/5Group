import type { Metadata } from "next";
import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import "./globals.css";
import SideNav from "@/components/SideNav";
import { getSession } from "@/lib/auth";
import { APP_NAME, APP_SUBTITLE, CI_SRC, FOOTER_COPYRIGHT, FOOTER_NOTICE, ORG_NAME, QA_FIXED_PASSWORD_MODE } from "@/lib/brand";
import { type Role } from "@/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";
export const metadata: Metadata = { title: APP_NAME, description: APP_SUBTITLE };

const MENUS: { href: string; label: string; roles: Role[]; group?: string }[] = [
  { href: "/", label: "메인", roles: ["ADMIN", "TESTER", "APPROVER"], group: "재고 운영" },
  { href: "/master-data/items", label: "품목등록", roles: ["ADMIN", "TESTER", "APPROVER"], group: "기준정보" },
  { href: "/master-data/manufacturers", label: "제조사등록", roles: ["ADMIN", "TESTER", "APPROVER"], group: "기준정보" },
  { href: "/master-data/locations", label: "보관위치등록", roles: ["ADMIN", "TESTER", "APPROVER"], group: "기준정보" },
  { href: "/receipts", label: "입고등록", roles: ["TESTER"], group: "재고 운영" },
  { href: "/approvals", label: "승인관리", roles: ["ADMIN", "TESTER", "APPROVER"], group: "재고 운영" },
  { href: "/inventory", label: "재고조회", roles: ["ADMIN", "TESTER", "APPROVER"], group: "재고 운영" },
  { href: "/usage", label: "사용등록", roles: ["TESTER"], group: "재고 운영" },
  { href: "/inventory-actions", label: "재고조정과 폐기", roles: ["ADMIN", "TESTER", "APPROVER"], group: "재고 운영" },
  { href: "/warehouse", label: "창고 모니터링", roles: ["ADMIN", "TESTER", "APPROVER"], group: "재고 운영" },
  { href: "/ledgers", label: "관리대장", roles: ["ADMIN", "TESTER", "APPROVER"], group: "조회와 출력" },
  { href: "/labels", label: "라벨 출력", roles: ["ADMIN", "TESTER", "APPROVER"], group: "조회와 출력" },
  { href: "/msds", label: "MSDS 조회", roles: ["ADMIN", "TESTER", "APPROVER"], group: "조회와 출력" },
  { href: "/alarms", label: "알람", roles: ["ADMIN", "TESTER", "APPROVER"], group: "조회와 출력" },
  { href: "/audit", label: "감사추적", roles: ["ADMIN", "TESTER", "APPROVER"], group: "데이터 완전성" },
  { href: "/password", label: "비밀번호 변경", roles: ["ADMIN", "TESTER", "APPROVER"], group: "사용자" },
  { href: "/admin", label: "관리자 설정", roles: ["ADMIN"], group: "사용자" },
  { href: "/users-info", label: "사용자 정보", roles: ["ADMIN", "TESTER", "APPROVER"], group: "사용자" },
];

export default async function RootLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) return <html lang="ko"><body className="min-h-screen">{children}</body></html>;
  const availableMenus = QA_FIXED_PASSWORD_MODE ? MENUS.filter((menu) => menu.href !== "/password") : MENUS;
  const menus = session.mustChangePassword ? availableMenus.filter((menu) => menu.href === "/password") : availableMenus.filter((menu) => menu.roles.includes(session.role));
  return (
    <html lang="ko">
      <body className="min-h-screen bg-canvas text-ink">
        <header className="no-print flex h-16 shrink-0 items-center justify-between border-b border-hairline bg-canvas px-6">
          <div className="flex min-w-0 items-center gap-5">
            <Image src={CI_SRC} alt={ORG_NAME} width={198} height={25} priority />
            <Link href="/" className="truncate text-[16px] font-semibold text-ink">{APP_NAME}</Link>
          </div>
          <div className="flex items-center gap-3 text-[13px]">
            <span className="hidden rounded-pill bg-surface-card px-3 py-1 font-semibold text-ink sm:inline">{session.name} ({session.userId}) · {session.role}</span>
            <form action="/api/logout" method="post"><button type="submit" className="min-h-11 rounded-md border border-hairline bg-canvas px-4 font-semibold hover:bg-surface-soft">로그아웃</button></form>
          </div>
        </header>
        <div className="flex min-h-[calc(100vh-4rem)]">
          <SideNav menus={menus} />
          <main className="min-w-0 flex-1 bg-canvas px-5 py-8 md:px-8 md:py-10">
            <div className="mx-auto max-w-[1280px]">{children}</div>
            <footer className="no-print mt-14 border-t border-hairline bg-surface-soft px-6 py-5 text-center text-[13px] text-muted"><div>{FOOTER_NOTICE}</div><div className="mt-1">{FOOTER_COPYRIGHT}</div></footer>
          </main>
        </div>
      </body>
    </html>
  );
}

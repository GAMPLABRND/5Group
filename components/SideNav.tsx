"use client";

// 좌측 사이드 메뉴 (design.md 5.2). 현재 경로와 일치하는 항목을 짙은 청록 배경과 흰색 전경으로 표시한다.
// 공유 파일이므로 오케스트레이터만 수정한다. 메뉴 항목은 app/layout.tsx 의 MENUS 에서 내려온다.

import Link from "next/link";
import { usePathname } from "next/navigation";

export type MenuItem = { href: string; label: string; group?: string };

const ICON_PATHS: Record<string, string> = {
  "/": "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  "/master-data": "M4 5h16v5H4zM4 14h16v5H4zM7 8h.01M7 17h.01",
  "/master-data/items": "M4 5h16v5H4zM4 14h16v5H4zM7 8h.01M7 17h.01",
  "/master-data/manufacturers": "M4 20V8l8-5 8 5v12M8 20v-7h8v7M9 8h.01M15 8h.01",
  "/master-data/locations": "M12 21s7-6.1 7-12A7 7 0 1 0 5 9c0 5.9 7 12 7 12zM12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  "/msds": "M6 2h9l4 4v16H6zM14 2v5h5M9 12h6M9 16h6",
  "/receipts": "M9 4h6l1 2h3v14H5V6h3zM9 12h6M9 16h4",
  "/approvals": "M5 12l4 4L19 6",
  "/inventory": "M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10",
  "/usage": "M12 3s5 5.2 5 9a5 5 0 0 1-10 0c0-3.8 5-9 5-9zM9.5 14.5c.6.7 1.4 1 2.5 1",
  "/inventory-actions": "M4 7h16M4 17h16M8 4v6M16 14v6",
  "/warehouse": "M3 21V9l9-5 9 5v12M7 21v-5h10v5M7 11h.01M12 11h.01M17 11h.01",
  "/ledgers": "M4 5.5A3.5 3.5 0 0 1 7.5 2H20v17H7.5A3.5 3.5 0 0 0 4 22zM4 5.5V22M8 6h8M8 10h8",
  "/labels": "M3 12V5h7l10 10-7 7L3 12zM7.5 8.5h.01",
  "/alarms": "M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 22h4",
  "/audit": "M12 8v4l3 2M21 12a9 9 0 1 1-3.1-6.8M21 4v5h-5",
  "/password": "M15 7a5 5 0 1 0 0 10h2l2-2 2 2 2-2-2-2-2 2h-2M7 12h.01",
  "/admin": "M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  "/users-info": "M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9.5 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8M17 11a4 4 0 0 1 0-8M21 20v-2a4 4 0 0 0-3-3.9",
};

function MenuIcon({ href }: { href: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0">
      <path d={ICON_PATHS[href] ?? ICON_PATHS["/"]} />
    </svg>
  );
}

export default function SideNav({ menus }: { menus: MenuItem[] }) {
  const pathname = usePathname();
  const groups = new Map<string, MenuItem[]>();
  for (const m of menus) {
    const g = m.group ?? "";
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(m);
  }
  return (
    <nav className="no-print hidden w-56 shrink-0 border-r border-hairline bg-surface-soft py-5 lg:block">
      {Array.from(groups.entries()).map(([group, items], groupIndex) => (
        <div key={group || "default"} className={`mb-2 ${groupIndex > 0 ? "mt-5 border-t border-hairline pt-4" : ""}`}>
          {group ? (
            <div className="mx-4 mb-2 px-2 text-xs font-semibold tracking-[0.08em] text-muted">
              {group}
            </div>
          ) : null}
          {items.map((m) => {
            const active = m.href === "/" ? pathname === "/" : pathname === m.href || pathname.startsWith(`${m.href}/`);
            return (
              <Link
                key={m.href}
                href={m.href}
                aria-current={active ? "page" : undefined}
                className={`mx-3 flex min-h-11 items-center gap-3 rounded-md px-4 text-[14px] transition-colors ${
                  active
                    ? "bg-brand-teal font-semibold text-on-primary"
                    : "font-medium text-body hover:bg-surface-strong hover:text-ink"
                }`}
              >
                <MenuIcon href={m.href} />
                <span className="min-w-0">{m.label}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

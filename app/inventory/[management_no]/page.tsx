import { requireRole } from "@/lib/auth";
import LotDetailClient from "./LotDetailClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function LotDetailPage({ params }: { params: Promise<{ management_no: string }> }) {
  await requireRole(["ADMIN", "TESTER", "APPROVER"]);
  return <LotDetailClient managementNo={decodeURIComponent((await params).management_no)} />;
}


import { requireRole } from "@/lib/auth";
import UsageClient from "./UsageClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function UsagePage() {
  await requireRole(["TESTER"]);
  return <UsageClient />;
}


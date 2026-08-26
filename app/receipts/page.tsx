import { requireRole } from "@/lib/auth";
import ReceiptsClient from "./ReceiptsClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function ReceiptsPage() {
  await requireRole(["TESTER"]);
  return <ReceiptsClient />;
}


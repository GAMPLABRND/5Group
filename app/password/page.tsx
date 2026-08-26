import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import PasswordForm from "./PasswordForm";
import { QA_FIXED_PASSWORD_MODE } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export default async function PasswordPage({ searchParams }: { searchParams: Promise<{ required?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (QA_FIXED_PASSWORD_MODE) redirect("/");
  const query = await searchParams;
  return <PasswordForm required={query.required === "1" || session.mustChangePassword} userId={session.userId} />;
}

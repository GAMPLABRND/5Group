"use client";

import { useState } from "react";
import { Banner, Button } from "@/components/ui";
import { newRequestId } from "@/lib/request-id";

export default function PrintAction({ endpoint, label = "인쇄" }: { endpoint: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function print() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ request_id: newRequestId() }),
      });
      const body = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(body?.error || "인쇄 감사추적을 기록하지 못했습니다.");
      window.print();
    } catch (err) { setError(err instanceof Error ? err.message : "인쇄를 시작하지 못했습니다."); }
    finally { setBusy(false); }
  }
  return <div className="no-print mb-5 flex flex-col items-end gap-2">
    <Button onClick={() => void print()} disabled={busy}>{busy ? "인쇄 준비 중" : label}</Button>
    {error ? <Banner kind="error">{error}</Banner> : null}
  </div>;
}

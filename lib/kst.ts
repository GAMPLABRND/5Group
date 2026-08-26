const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

export function nowISO(): string {
  return new Date(Date.now() + KST_OFFSET_MS).toISOString().replace("Z", "+09:00");
}
function pad(n: number): string { return String(n).padStart(2, "0"); }
function kstParts(value: string | Date) {
  const source = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(source.getTime())) return null;
  const date = new Date(source.getTime() + KST_OFFSET_MS);
  return { date, y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate(), h: date.getUTCHours(), min: date.getUTCMinutes(), s: date.getUTCSeconds() };
}
export function toKST(value: string | Date, withSeconds = false): string {
  const p = kstParts(value);
  if (!p) return String(value);
  const base = `${p.y}-${pad(p.m)}-${pad(p.d)} ${pad(p.h)}:${pad(p.min)}`;
  return withSeconds ? `${base}:${pad(p.s)} (KST)` : `${base} (KST)`;
}
export function nowKST(withSeconds = false): string { return toKST(new Date(), withSeconds); }
export function todayKST(value: string | Date = new Date()): string {
  const p = kstParts(value);
  return p ? `${p.y}-${pad(p.m)}-${pad(p.d)}` : "";
}
export function addDays(dateText: string, days: number): string {
  const match = dateText.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}
export function daysBetween(fromDate: string, toDate: string): number {
  const parse = (value: string) => {
    const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : Number.NaN;
  };
  return Math.round((parse(toDate) - parse(fromDate)) / 86_400_000);
}

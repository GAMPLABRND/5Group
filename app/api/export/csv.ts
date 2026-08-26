function safeSpreadsheetValue(value: unknown) {
  const text = String(value ?? "");
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

export function csvCell(value: unknown) {
  return `"${safeSpreadsheetValue(value).replaceAll('"', '""')}"`;
}

export function csvDocument(metadata: Array<[string, unknown]>, headers: string[], rows: unknown[][]) {
  const lines = [
    ...metadata.map(([key, value]) => `${csvCell(key)},${csvCell(value)}`),
    "",
    headers.map(csvCell).join(","),
    ...rows.map((row) => row.map(csvCell).join(",")),
  ];
  return `\uFEFF${lines.join("\r\n")}`;
}

export function downloadHeaders(filename: string) {
  return {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "no-store",
  };
}

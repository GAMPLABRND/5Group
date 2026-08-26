import { google } from "googleapis";

const auth = new google.auth.JWT({
  email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
  key: (process.env.GOOGLE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const sheets = google.sheets({ version: "v4", auth });
const spreadsheetId = process.env.GOOGLE_SHEET_ID!;

export async function appendSeedRows(tab: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return;
  const head = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${tab}!1:1`,
  });
  const header = (head.data.values?.[0] || []) as string[];
  if (header.length === 0) throw new Error(`시드 대상 탭의 헤더를 찾을 수 없습니다: ${tab}`);
  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `${tab}!A1`,
    valueInputOption: "RAW",
    requestBody: {
      values: rows.map((row) => header.map((column) => String(row[column] ?? ""))),
    },
  });
}

export async function updateSeedRows(
  tab: string,
  header: readonly string[],
  rows: { rowNumber: number; row: Record<string, unknown> }[],
) {
  if (rows.length === 0) return;
  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId,
    requestBody: {
      valueInputOption: "RAW",
      data: rows.map(({ rowNumber, row }) => ({
        range: `${tab}!A${rowNumber}`,
        values: [header.map((column) => String(row[column] ?? ""))],
      })),
    },
  });
}

import { google } from "googleapis";

const auth = new google.auth.JWT({
  email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
  key: (process.env.GOOGLE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const sheets = google.sheets({ version: "v4", auth });
const spreadsheetId = process.env.GOOGLE_SHEET_ID!;

function columnName(index: number) {
  let value = index;
  let result = "";
  while (value > 0) {
    value -= 1;
    result = String.fromCharCode(65 + (value % 26)) + result;
    value = Math.floor(value / 26);
  }
  return result;
}

export async function ensureColumns(tab: string, requiredHeaders: readonly string[]) {
  const response = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${tab}!1:1` });
  const current = (response.data.values?.[0] || []) as string[];
  const missing = requiredHeaders.filter((header) => !current.includes(header));
  if (missing.length === 0) return;
  const metadata = await sheets.spreadsheets.get({ spreadsheetId });
  const sheet = metadata.data.sheets?.find((candidate) => candidate.properties?.title === tab);
  const sheetId = sheet?.properties?.sheetId;
  const columnCount = sheet?.properties?.gridProperties?.columnCount ?? current.length;
  const requiredCount = current.length + missing.length;
  if (sheetId === undefined) throw new Error(`sheet not found: ${tab}`);
  if (columnCount < requiredCount) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{ appendDimension: { sheetId, dimension: "COLUMNS", length: requiredCount - columnCount } }],
      },
    });
  }
  const startColumn = columnName(current.length + 1);
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${tab}!${startColumn}1`,
    valueInputOption: "RAW",
    requestBody: { values: [missing] },
  });
}

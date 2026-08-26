import { google } from "googleapis";

const auth = new google.auth.JWT({
  email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
  key: (process.env.GOOGLE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const sheets = google.sheets({ version: "v4", auth });
const spreadsheetId = process.env.GOOGLE_SHEET_ID!;

function rows(values: string[][] | null | undefined): Record<string, string>[] {
  const [header = [], ...data] = values || [];
  return data.map((row) => Object.fromEntries(header.map((column, index) => [column, row[index] ?? ""])));
}

export async function getAuthRows() {
  const response = await sheets.spreadsheets.values.batchGet({
    spreadsheetId,
    ranges: ["SESSIONS!A1:ZZ", "USERS!A1:ZZ"],
  });
  const [sessions, users] = response.data.valueRanges || [];
  return {
    sessions: rows(sessions?.values as string[][] | undefined),
    users: rows(users?.values as string[][] | undefined),
  };
}

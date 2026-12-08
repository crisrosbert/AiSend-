// Turns an uploaded file (CSV / TSV / Excel) into the { phone, name } list the
// broadcast wizard sends to.
//
// WHY THIS EXISTS: the wizard used to read every file as plain text, so an
// .xlsx became binary noise ("1 valid contact, 36 rows skipped"), and it always
// assumed column 1 = phone, so a sheet laid out as "name, number" lost every row.
// This reuses the Contacts-import reader and phone normaliser so both screens
// agree on what a valid number is.

import {
  readContactFile,
  guessMapping,
  normalizePhone,
  prepareContacts,
  PRECISION_LOST,
  type ColumnMapping,
  type Sheet,
} from './import-parse';

export interface BroadcastContact {
  phone: string;
  name?: string;
}

export interface SkippedRow {
  rowNumber: number;
  reason: string;
}

export interface BroadcastAudienceResult {
  contacts: BroadcastContact[];
  skipped: SkippedRow[];
  duplicates: number;
  /** Human label of the column used for phone numbers, e.g. "Column 2". */
  phoneColumn: string;
  nameColumn: string | null;
}

const isPhone = (cell: string): boolean => {
  const n = normalizePhone(cell);
  return !!n && n !== PRECISION_LOST;
};

/** A header cell that is itself a phone number means the file has no header row. */
function firstRowIsData(headers: string[]): boolean {
  return headers.some((h) => isPhone(h));
}

/**
 * PURPOSE: decide which column holds phone numbers by looking at the data, so
 * "name, number" and "number, name" sheets both work without a header.
 */
function detectPhoneColumn(sheet: Sheet): number {
  let best = -1;
  let bestScore = 0;
  sheet.headers.forEach((_, col) => {
    const score = sheet.rows.reduce((n, row) => n + (isPhone(row[col] ?? '') ? 1 : 0), 0);
    if (score > bestScore) {
      best = col;
      bestScore = score;
    }
  });
  return best;
}

function detectNameColumn(sheet: Sheet, phoneCol: number): number | null {
  let best: number | null = null;
  let bestScore = 0;
  sheet.headers.forEach((_, col) => {
    if (col === phoneCol) return;
    const score = sheet.rows.reduce(
      (n, row) => n + (/[A-Za-zऀ-ॿ]/.test(row[col] ?? '') && !/@/.test(row[col] ?? '') ? 1 : 0),
      0,
    );
    if (score > bestScore) {
      best = col;
      bestScore = score;
    }
  });
  return best;
}

/** Pure part — easy to unit test. */
export function buildAudience(input: Sheet): BroadcastAudienceResult {
  let sheet = input;

  // Headerless file: the "header" is really the first contact. Put it back.
  if (sheet.headers.length > 0 && firstRowIsData(sheet.headers)) {
    sheet = {
      ...sheet,
      headers: sheet.headers.map((_, i) => `Column ${i + 1}`),
      rows: [input.headers, ...input.rows],
    };
  }

  const guessed = guessMapping(sheet.headers);
  const dataCol = detectPhoneColumn(sheet);
  // Trust a header-named column only if it really contains numbers.
  const guessedWorks =
    guessed.phone !== null &&
    sheet.rows.some((r) => isPhone(r[guessed.phone as number] ?? ''));
  const phoneCol = guessedWorks ? (guessed.phone as number) : dataCol;

  if (phoneCol < 0) {
    return {
      contacts: [],
      skipped: sheet.rows
        .map((row, i) => ({ row, i }))
        .filter(({ row }) => row.some((c) => c !== ''))
        .map(({ row, i }) => ({
          rowNumber: i + 1,
          reason: row.find((c) => c) ? `"${row.find((c) => c)}" is not a valid mobile number` : 'Missing mobile number',
        })),
      duplicates: 0,
      phoneColumn: '—',
      nameColumn: null,
    };
  }

  const nameCol =
    guessed.name !== null && guessed.name !== phoneCol
      ? guessed.name
      : detectNameColumn(sheet, phoneCol);

  const mapping: ColumnMapping = { phone: phoneCol, name: nameCol, email: null, company: null };
  const prepared = prepareContacts(sheet, mapping);

  // prepareContacts numbers rows as "header = row 1"; headerless files have no
  // header, so shift back by one to match what the user sees in Excel.
  const offset = input === sheet ? 0 : -1;

  return {
    contacts: prepared.valid.map((c) => (c.name ? { phone: c.phone, name: c.name } : { phone: c.phone })),
    skipped: prepared.rejected.map((r) => ({ rowNumber: r.rowNumber + offset, reason: r.reason })),
    duplicates: prepared.duplicatesInFile,
    phoneColumn: sheet.headers[phoneCol] ?? `Column ${phoneCol + 1}`,
    nameColumn: nameCol !== null ? sheet.headers[nameCol] ?? `Column ${nameCol + 1}` : null,
  };
}

/** Entry point the wizard calls with the uploaded File. */
export async function readBroadcastAudience(file: File): Promise<BroadcastAudienceResult> {
  const sheet = await readContactFile(file);
  return buildAudience(sheet);
}

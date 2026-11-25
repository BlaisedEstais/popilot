/**
 * A small CSV reader (RFC 4180): fields in double quotes when they hold a comma, a quote or a line
 * break, doubled quotes inside, records separated by CRLF or LF, an optional UTF-8 BOM. Line breaks
 * inside a quoted field are kept as LF (the CR of a CRLF is dropped). Pure.
 */

/** A CSV that cannot be read, with a French message. */
export class CsvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CsvError';
  }
}

/** Reads a CSV into records of fields. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let fieldStarted = false;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  while (i < text.length) {
    const c = text[i] as string;
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i += 1;
        continue;
      }
      if (c === '\r' && text[i + 1] === '\n') {
        i += 1;
        continue;
      }
      field += c;
      i += 1;
      continue;
    }
    if (c === '"') {
      if (fieldStarted && field.length > 0) {
        // A quote in the middle of an unquoted field (outside the RFC): kept as a character,
        // rather than losing the whole file.
        field += c;
        i += 1;
        continue;
      }
      quoted = true;
      fieldStarted = true;
      i += 1;
      continue;
    }
    if (c === ',') {
      row.push(field);
      field = '';
      fieldStarted = false;
      i += 1;
      continue;
    }
    if (c === '\r' || c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      fieldStarted = false;
      i += c === '\r' && text[i + 1] === '\n' ? 2 : 1;
      continue;
    }
    field += c;
    fieldStarted = true;
    i += 1;
  }
  if (quoted) throw new CsvError('guillemets non fermés en fin de fichier');
  if (fieldStarted || field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  // A blank last line (file ending with a line break) is not a record.
  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}

/** Reads a CSV with a header line into objects; checks the header and the number of fields. */
export function readCsvRecords(
  text: string,
  expectedHeader: readonly string[],
  file: string,
): { records: Record<string, string>[]; issues: string[] } {
  const rows = parseCsv(text);
  const header = rows.shift() ?? [];
  const issues: string[] = [];
  const missing = expectedHeader.filter((h) => !header.includes(h));
  if (missing.length > 0) {
    throw new CsvError(`${file} : colonnes manquantes dans l’en-tête : ${missing.join(', ')}`);
  }
  const records: Record<string, string>[] = [];
  rows.forEach((r, n) => {
    if (r.length !== header.length) {
      issues.push(
        `${file} : l’enregistrement ${n + 1} a ${r.length} champs au lieu de ${header.length}, ignoré`,
      );
      return;
    }
    records.push(Object.fromEntries(header.map((h, k) => [h, r[k] ?? ''])));
  });
  return { records, issues };
}

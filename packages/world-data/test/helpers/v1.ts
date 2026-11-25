/**
 * Small readers of the V1 dataset (`data/demo/` at the root of the repository), so that the tests
 * can check that the V2 world keeps the same 159 feedbacks, accounts and ground truth.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** The V1 dataset folder. */
export const V1_DIR = fileURLToPath(new URL('../../../../data/demo/', import.meta.url));

if (!existsSync(`${V1_DIR}verite-terrain.json`)) {
  throw new Error(
    `Jeu V1 introuvable dans ${V1_DIR} : ces tests comparent le monde V2 au jeu data/demo.`,
  );
}

export function readJson<T>(relative: string): T {
  return JSON.parse(readFileSync(`${V1_DIR}${relative}`, 'utf8')) as T;
}

/** RFC 4180 CSV (CRLF between records, LF inside quoted fields), as objects keyed by the header. */
export function readCsv(relative: string): Record<string, string>[] {
  const text = readFileSync(`${V1_DIR}${relative}`, 'utf8');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\r' && text[i + 1] === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...records] = rows;
  if (!header) return [];
  return records
    .filter((r) => r.length > 1)
    .map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

export interface Eml {
  headers: Record<string, string>;
  body: string;
}

/** A mail of the V1: headers (unfolded, one per line) and body (CRLF turned into LF). */
export function readEml(relative: string): Eml {
  const raw = readFileSync(`${V1_DIR}${relative}`, 'utf8');
  const cut = raw.indexOf('\r\n\r\n');
  const headers: Record<string, string> = {};
  for (const line of raw.slice(0, cut).split('\r\n')) {
    const colon = line.indexOf(':');
    headers[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
  return { headers, body: raw.slice(cut + 4).replaceAll('\r\n', '\n') };
}

export function listEmls(folder: string): string[] {
  return readdirSync(`${V1_DIR}${folder}`)
    .filter((f) => f.endsWith('.eml'))
    .sort();
}

/** `Fri, 18 Sep 2026 09:47:00 +0200` → `2026-09-18T09:47:00+02:00`. */
export function rfc5322ToIso(date: string): string {
  const m = /^\w{3}, (\d{2}) (\w{3}) (\d{4}) (\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/.exec(
    date,
  );
  if (!m) throw new Error(`date illisible : ${date}`);
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const month = String(months.indexOf(m[2] ?? '') + 1).padStart(2, '0');
  return `${m[3]}-${month}-${m[1]}T${m[4]}:${m[5]}:${m[6]}${m[7]}${m[8]}:${m[9]}`;
}

/** `Name <a@b>` or `a@b`. */
export function parseAddress(value: string): { name: string | null; email: string } {
  const m = /^"?(.*?)"?\s*<([^>]+)>$/.exec(value.trim());
  if (m) return { name: m[1]?.trim() || null, email: m[2] ?? '' };
  return { name: null, email: value.trim() };
}

export function parseAddressList(
  value: string | undefined,
): { name: string | null; email: string }[] {
  if (!value) return [];
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const c of value) {
    if (c === '<') depth++;
    if (c === '>') depth--;
    if (c === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else current += c;
  }
  if (current.trim()) parts.push(current);
  return parts.map(parseAddress);
}

/** The V1 ground truth, as the tests need it. */
export interface V1Truth {
  needs: { id: string; label: string; backlogId: string | null }[];
  items: {
    channel: string;
    sourceId: string;
    live: boolean;
    type: string;
    needIds: string[];
    accountId: string | null;
    prospectId: string | null;
  }[];
}

/**
 * A small mail reader (RFC 5322) for the `.eml` of the demo and for a mail pasted by the PO:
 * headers (folded lines joined, raw UTF-8 of RFC 6532 as well as `=?UTF-8?B|Q?…?=` words of
 * RFC 2047), CRLF or LF line ends, a body in 8bit, quoted-printable or base64, the first
 * `text/plain` part of a multipart mail. Then the body is split: what the sender wrote now, and the
 * history quoted below a reply (`> …`), so that the same words are never counted twice. A forward
 * is not history: the forwarded mail is the feedback. Pure (no I/O).
 */

/** A parsed mail. */
export interface ParsedMail {
  /** Headers, lowercased names; the first occurrence of each. */
  headers: Map<string, string>;
  /** Body, decoded, with LF line ends. */
  body: string;
}

/** A mail address with its display name. */
export interface MailAddress {
  /** Display name, or null. */
  name: string | null;
  /** Address, lowercased, or null when none is found. */
  email: string | null;
}

/** Decodes the RFC 2047 words of a header (`=?UTF-8?Q?Pr=C3=A9requis?=`). */
export function decodeEncodedWords(value: string): string {
  const decoded = value.replace(
    /=\?([^?\s]+)\?([BbQq])\?([^?\s]*)\?=(\s+(?==\?))?/g,
    (_all, charset: string, encoding: string, text: string) => {
      try {
        const bytes =
          encoding.toUpperCase() === 'B'
            ? Uint8Array.from(atob(text), (ch) => ch.charCodeAt(0))
            : qpBytes(text.replaceAll('_', ' '));
        return new TextDecoder(charset.toLowerCase()).decode(bytes);
      } catch {
        return text;
      }
    },
  );
  return decoded;
}

/** Bytes of a quoted-printable text (`=C3=A9` → 0xC3 0xA9). */
function qpBytes(text: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i] as string;
    if (c === '=' && /^[0-9A-Fa-f]{2}$/.test(text.slice(i + 1, i + 3))) {
      bytes.push(Number.parseInt(text.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      for (const b of new TextEncoder().encode(c)) bytes.push(b);
    }
  }
  return Uint8Array.from(bytes);
}

/** Decodes a quoted-printable body (soft line breaks `=` at the end of a line). */
export function decodeQuotedPrintable(body: string, charset = 'utf-8'): string {
  const joined = body.replace(/=\r?\n/g, '');
  try {
    return new TextDecoder(charset).decode(qpBytes(joined));
  } catch {
    return joined;
  }
}

/** Decodes a base64 body. */
function decodeBase64(body: string, charset = 'utf-8'): string {
  try {
    const bytes = Uint8Array.from(atob(body.replace(/\s+/g, '')), (ch) => ch.charCodeAt(0));
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return body;
  }
}

/** True when a text starts like a mail (a few `Name: value` header lines before a blank line). */
export function looksLikeMail(text: string): boolean {
  const head = text.replace(/\r\n/g, '\n').split('\n\n', 1)[0] ?? '';
  const lines = head.split('\n').filter((l) => l.trim() !== '');
  const headerLines = lines.filter((l) => /^[A-Za-z][A-Za-z0-9-]*:\s/.test(l) || /^[ \t]/.test(l));
  return (
    lines.length >= 2 &&
    headerLines.length === lines.length &&
    lines.some((l) => /^(from|de)\s*:/i.test(l))
  );
}

function headerParam(value: string, name: string): string | null {
  const m = new RegExp(`${name}\\s*=\\s*("([^"]*)"|[^;\\s]+)`, 'i').exec(value);
  return m ? (m[2] ?? m[1] ?? null) : null;
}

/** Reads a mail: headers and decoded body. */
export function parseMail(raw: string): ParsedMail {
  const text = raw.replace(/\r\n/g, '\n');
  const sep = text.indexOf('\n\n');
  const head = sep < 0 ? text : text.slice(0, sep);
  let body = sep < 0 ? '' : text.slice(sep + 2);
  const headers = new Map<string, string>();
  let last: string | null = null;
  for (const line of head.split('\n')) {
    if (/^[ \t]/.test(line) && last) {
      headers.set(last, `${headers.get(last) ?? ''} ${line.trim()}`);
      continue;
    }
    const m = /^([!-9;-~]+):[ \t]*(.*)$/.exec(line);
    if (!m) continue;
    const name = (m[1] as string).toLowerCase();
    last = name;
    if (!headers.has(name)) headers.set(name, m[2] as string);
    else last = null; // a repeated header: keep the first one, ignore its folded lines
  }
  for (const [name, value] of headers) headers.set(name, decodeEncodedWords(value).trim());

  const contentType = headers.get('content-type') ?? 'text/plain';
  const boundary = /multipart\//i.test(contentType) ? headerParam(contentType, 'boundary') : null;
  if (boundary) {
    const part = firstTextPart(body, boundary);
    if (part) return { headers, body: part };
  }
  const charset = headerParam(contentType, 'charset') ?? 'utf-8';
  const cte = (headers.get('content-transfer-encoding') ?? '').toLowerCase();
  if (cte === 'quoted-printable') body = decodeQuotedPrintable(body, charset);
  else if (cte === 'base64') body = decodeBase64(body, charset);
  return { headers, body };
}

/** The first `text/plain` part of a multipart body, decoded. */
function firstTextPart(body: string, boundary: string): string | null {
  for (const chunk of body.split(`--${boundary}`)) {
    const part = chunk.replace(/^\n/, '');
    if (part.startsWith('--') || part.trim() === '') continue;
    const parsed = parseMail(part);
    const type = parsed.headers.get('content-type') ?? 'text/plain';
    if (/^text\/plain/i.test(type)) return parsed.body;
  }
  return null;
}

/** Reads « Nom <adresse> », « "Nom" <adresse> » or « adresse ». */
export function parseAddress(value: string): MailAddress {
  const trimmed = value.trim();
  const angle = /^(.*?)<([^<>]+)>\s*$/.exec(trimmed);
  if (angle) {
    const name = (angle[1] as string)
      .trim()
      .replace(/^"(.*)"$/, '$1')
      .trim();
    return { name: name === '' ? null : name, email: (angle[2] as string).trim().toLowerCase() };
  }
  const bare = /[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+/.exec(trimmed);
  if (bare) return { name: null, email: bare[0].toLowerCase() };
  return { name: trimmed === '' ? null : trimmed, email: null };
}

/** Reads a list of addresses (`To`, `Cc`), split on the commas outside quotes and brackets. */
export function parseAddressList(value: string | undefined): MailAddress[] {
  if (!value) return [];
  const parts: string[] = [];
  let current = '';
  let inQuotes = false;
  let depth = 0;
  for (const c of value) {
    if (c === '"') inQuotes = !inQuotes;
    else if (c === '<' && !inQuotes) depth += 1;
    else if (c === '>' && !inQuotes) depth = Math.max(0, depth - 1);
    if (c === ',' && !inQuotes && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += c;
  }
  if (current.trim() !== '') parts.push(current);
  return parts.map(parseAddress).filter((a) => a.email !== null || a.name !== null);
}

/** Domain of a mail address (lowercased), or null. */
export function domainOf(email: string | null): string | null {
  if (!email) return null;
  const at = email.lastIndexOf('@');
  return at < 0 ? null : email.slice(at + 1).toLowerCase();
}

const MONTHS: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

const ZONES: Record<string, string> = {
  UT: '+00:00',
  UTC: '+00:00',
  GMT: '+00:00',
  Z: '+00:00',
  EST: '-05:00',
  EDT: '-04:00',
  CST: '-06:00',
  CDT: '-05:00',
  MST: '-07:00',
  MDT: '-06:00',
  PST: '-08:00',
  PDT: '-07:00',
};

/**
 * Turns an RFC 5322 date (`Fri, 20 Nov 2026 08:12:00 +0100`) into ISO 8601 with its offset
 * (`2026-11-20T08:12:00+01:00`). Returns null when it cannot be read.
 */
export function rfc5322ToIso(value: string): string | null {
  const m =
    /^\s*(?:[A-Za-z]{3},\s*)?(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([+-]\d{4}|[A-Za-z]{1,5})?/.exec(
      value,
    );
  if (!m) return null;
  const month = MONTHS[(m[2] as string).toLowerCase()];
  if (!month) return null;
  const zoneRaw = m[7] ?? '+0000';
  const zone = /^[+-]\d{4}$/.test(zoneRaw)
    ? `${zoneRaw.slice(0, 3)}:${zoneRaw.slice(3)}`
    : (ZONES[zoneRaw.toUpperCase()] ?? '+00:00');
  const iso = `${m[3]}-${month}-${(m[1] as string).padStart(2, '0')}T${(m[4] as string).padStart(2, '0')}:${m[5]}:${m[6] ?? '00'}${zone}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

/** A line that announces a quoted message (« Le 6 oct. 2026 à 09:21, X a écrit : »). */
const ATTRIBUTION =
  /^\s*(?:Le\s.{4,200}a\s+écrit|On\s.{4,200}wrote|El\s.{4,200}escribió)\s*:\s*$/iu;
/** A line that starts the original message below an Outlook-style reply. */
const ORIGINAL_MESSAGE = /^\s*-{2,}\s*(?:Message d['’]origine|Original Message)\s*-{2,}\s*$/iu;
/** A line that starts a forwarded message. */
const FORWARD_MARKER =
  /^\s*(?:-{2,}\s*(?:Message transféré|Forwarded message|Message réexpédié)\s*-{2,}|Début du message réexpédié\s*:)\s*$/iu;

/** What the sender wrote now, and what is quoted from earlier messages. */
export interface SplitBody {
  /** The new text (forwarded content included). */
  newText: string;
  /** Quoted lines and their attribution, or an empty string. */
  quotedText: string;
  /** True when some history was found. */
  hasQuote: boolean;
  /** Sender of the forwarded message (« Nom <adresse> »), or null when it is not a forward. */
  forwardedFrom: string | null;
}

/** Splits a mail body between the new text and the quoted history. */
export function splitBody(body: string): SplitBody {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const keep: string[] = [];
  const quoted: string[] = [];
  let forwardedFrom: string | null = null;
  let inForwardHeaders = false;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] as string;
    if (FORWARD_MARKER.test(line)) {
      inForwardHeaders = true;
      keep.push(line);
      continue;
    }
    if (inForwardHeaders) {
      const from = /^\s*(?:De|From)\s*:\s*(.+)$/iu.exec(line);
      if (from && forwardedFrom === null) forwardedFrom = (from[1] as string).trim();
      if (line.trim() === '') inForwardHeaders = false;
      keep.push(line);
      continue;
    }
    if (ORIGINAL_MESSAGE.test(line)) {
      quoted.push(...lines.slice(i));
      break;
    }
    if (/^\s*>/.test(line)) {
      // The attribution line just above the quote goes with it (a blank line may sit between).
      let j = keep.length - 1;
      while (j >= 0 && (keep[j] as string).trim() === '') j -= 1;
      if (j >= 0 && ATTRIBUTION.test(keep[j] as string)) quoted.push(...keep.splice(j));
      quoted.push(line);
      continue;
    }
    if (ATTRIBUTION.test(line) && /^\s*>/.test(lines[i + 1] ?? '')) {
      quoted.push(line);
      continue;
    }
    keep.push(line);
  }
  const clean = (list: string[]) =>
    list
      .join('\n')
      .replace(/[ \t]+$/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  const quotedText = clean(quoted);
  return { newText: clean(keep), quotedText, hasQuote: quotedText !== '', forwardedFrom };
}

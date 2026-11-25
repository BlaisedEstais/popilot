/**
 * Masking of personal data before anything is sent to a model (cahier des charges § 6 bis):
 * mail addresses, French phone numbers (and +33), IBAN (checked by their key), VAT numbers,
 * street addresses, and the names of the people the sources know (full name, « L. Ferrand »,
 * « Madame Vidal », a first name after « Bonjour » or alone on a signature line), plus any
 * capitalized name after a civility (« Mme Leroy »). Each distinct piece becomes a token
 * (`[EMAIL_1]`, `[TEL_1]`, `[IBAN_1]`, `[TVA_1]`, `[ADRESSE_1]`, `[PERSONNE_1]`), numbered by
 * first appearance; the correspondence table stays on the server for the screen.
 * Pseudonymizing is not anonymizing: the GDPR still applies (the table is kept locally).
 * Rules, not a model: their recall is measured on hand-annotated items (`pnpm eval masquage`).
 * Pure.
 */
import type { MaskedEntity, PiiKind } from '@popilot/core/feedback.ts';
import type { Person } from './people.ts';

/** One piece of personal data found in a text. */
export interface PiiSpan {
  /** Start, in the text. */
  start: number;
  /** End (exclusive). */
  end: number;
  /** Kind. */
  kind: PiiKind;
}

/** Token prefix of each kind. */
export const TOKEN_PREFIX: Record<PiiKind, string> = {
  email: 'EMAIL',
  phone: 'TEL',
  iban: 'IBAN',
  vat: 'TVA',
  address: 'ADRESSE',
  person: 'PERSONNE',
};

/** Which kind wins when two pieces overlap (lower first). */
const PRIORITY: Record<PiiKind, number> = {
  email: 0,
  iban: 1,
  vat: 2,
  phone: 3,
  address: 4,
  person: 5,
};

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const IBAN = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g;
const VAT = /\bFR ?[0-9A-HJ-NP-Z]{2} ?\d{3} ?\d{3} ?\d{3}\b/g;
const PHONE = /(?<![\w+])(?:(?:\+|00)33[ .-]?(?:\(0\)[ .-]?)?|0)[1-9](?:[ .-]?\d{2}){4}(?!\d)/g;
const STREET =
  /\b\d{1,4}(?: ?(?:bis|ter))?,? (?:rue|avenue|av\.|boulevard|bd|chemin|allée|impasse|place|quai|route|cours|square|passage|résidence|lotissement) (?:(?:de la|de l['’]|du|des|de|d['’]) ?)?[A-ZÀ-ÖØ-Þ][\p{L}'’-]*(?: [A-ZÀ-ÖØ-Þ][\p{L}'’-]*){0,3}/gu;
const CIVILITY = String.raw`(?:M\.|Mme|Mlle|Monsieur|Madame|Mademoiselle|Me|Dr|Mr|Mrs|Ms)`;
const GREETING = '(?:Bonjour|Bonsoir|Salut|Hello|Hi|Coucou|Cher|Chère|Dear|Merci)';
const UNKNOWN_AFTER_CIVILITY = new RegExp(
  `\\b${CIVILITY}\\s+([A-ZÀ-ÖØ-Þ][\\p{L}'’-]+(?:\\s(?:[Ll]e|[Ll]a|[Dd]e)\\s[A-ZÀ-ÖØ-Þ][\\p{L}'’-]+)?)`,
  'gud',
);

/** Letters, digits and hyphens around a name mean it is part of a longer word. */
const BEFORE = String.raw`(?<![\p{L}\p{N}_-])`;
const AFTER = String.raw`(?![\p{L}\p{N}_-])`;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** True when the IBAN key (ISO 13616, modulo 97) is valid. */
export function isValidIban(raw: string): boolean {
  const iban = raw.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const moved = iban.slice(4) + iban.slice(0, 4);
  let rest = 0;
  for (const ch of moved) {
    const value = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const digit of value) rest = (rest * 10 + Number(digit)) % 97;
  }
  return rest === 1;
}

function collect(text: string, re: RegExp, kind: PiiKind, spans: PiiSpan[], group = 0): void {
  for (const m of text.matchAll(re)) {
    if (m.index === undefined) continue;
    const value = m[group];
    if (!value) continue;
    // With the `d` flag, the exact position of the group is known; else it is looked for.
    const start = m.indices?.[group]?.[0] ?? m.index + m[0].indexOf(value);
    spans.push({ start, end: start + value.length, kind });
  }
}

/** The regular expressions of the people of a directory, compiled once. */
export interface PeoplePatterns {
  /** Full names. */
  fullNames: RegExp | null;
  /** « L. Ferrand ». */
  initials: RegExp | null;
  /** « Madame Vidal » (the name is group 1). */
  civilities: RegExp | null;
  /** « Bonjour Sarah » (the first name is group 1). */
  greetings: RegExp | null;
  /** A first name alone on a line (signature; group 1). */
  signatures: RegExp | null;
}

function alternation(values: Iterable<string>): string | null {
  const list = [...new Set(values)]
    .filter((v) => v.trim() !== '')
    .sort((a, b) => b.length - a.length || a.localeCompare(b))
    .map((v) => escapeRegExp(v).replace(/ /g, '\\s+'));
  return list.length === 0 ? null : `(?:${list.join('|')})`;
}

/** Compiles the patterns of the people of a directory (once per import). */
export function compilePeople(people: readonly Person[]): PeoplePatterns {
  const full = alternation(people.map((p) => p.fullName));
  const initials = alternation(people.map((p) => `${p.firstName.charAt(0)}. ${p.lastName}`));
  const initialsNoSpace = alternation(people.map((p) => `${p.firstName.charAt(0)}.${p.lastName}`));
  const last = alternation(people.map((p) => p.lastName));
  const first = alternation(people.map((p) => p.firstName));
  return {
    fullNames: full ? new RegExp(`${BEFORE}${full}${AFTER}`, 'gu') : null,
    initials:
      initials && initialsNoSpace
        ? new RegExp(`${BEFORE}(?:${initials}|${initialsNoSpace})${AFTER}`, 'gu')
        : null,
    civilities: last ? new RegExp(`\\b${CIVILITY}\\s+(${last})${AFTER}`, 'gud') : null,
    greetings: first ? new RegExp(`${BEFORE}${GREETING}\\s+(${first})${AFTER}`, 'gud') : null,
    signatures: first ? new RegExp(`^[ \\t]*(${first})[ \\t]*[,.]?[ \\t]*$`, 'gmud') : null,
  };
}

/** Finds the personal data of a text, without overlaps (the more specific kind wins). */
export function detectPii(text: string, people: PeoplePatterns | readonly Person[]): PiiSpan[] {
  const patterns = Array.isArray(people)
    ? compilePeople(people as readonly Person[])
    : (people as PeoplePatterns);
  const spans: PiiSpan[] = [];
  collect(text, EMAIL, 'email', spans);
  for (const m of text.matchAll(IBAN)) {
    if (m.index !== undefined && isValidIban(m[0]))
      spans.push({ start: m.index, end: m.index + m[0].length, kind: 'iban' });
  }
  collect(text, VAT, 'vat', spans);
  collect(text, PHONE, 'phone', spans);
  collect(text, STREET, 'address', spans);
  if (patterns.fullNames) collect(text, patterns.fullNames, 'person', spans);
  if (patterns.initials) collect(text, patterns.initials, 'person', spans);
  if (patterns.civilities) collect(text, patterns.civilities, 'person', spans, 1);
  if (patterns.greetings) collect(text, patterns.greetings, 'person', spans, 1);
  if (patterns.signatures) collect(text, patterns.signatures, 'person', spans, 1);
  collect(text, UNKNOWN_AFTER_CIVILITY, 'person', spans, 1);

  spans.sort((a, b) => a.start - b.start || PRIORITY[a.kind] - PRIORITY[b.kind] || b.end - a.end);
  const kept: PiiSpan[] = [];
  for (const span of spans) {
    const overlapping = kept.find((k) => span.start < k.end && k.start < span.end);
    if (!overlapping) {
      kept.push(span);
      continue;
    }
    // Keep the longer piece of the same kind (« Hélène Vidal » over « Vidal »).
    if (
      overlapping.kind === span.kind &&
      span.end - span.start > overlapping.end - overlapping.start
    ) {
      kept.splice(kept.indexOf(overlapping), 1, span);
    }
  }
  return kept.sort((a, b) => a.start - b.start);
}

/** Masks several texts of one feedback with one token table (same words, same token). */
export function maskTexts(
  texts: readonly string[],
  people: PeoplePatterns | readonly Person[],
): { masked: string[]; entities: MaskedEntity[] } {
  const patterns = Array.isArray(people)
    ? compilePeople(people as readonly Person[])
    : (people as PeoplePatterns);
  const entities: MaskedEntity[] = [];
  const counters: Record<PiiKind, number> = {
    email: 0,
    phone: 0,
    iban: 0,
    vat: 0,
    address: 0,
    person: 0,
  };
  const tokenOf = (kind: PiiKind, value: string): string => {
    const existing = entities.find((e) => e.kind === kind && e.value === value);
    if (existing) return existing.token;
    counters[kind] += 1;
    const token = `[${TOKEN_PREFIX[kind]}_${counters[kind]}]`;
    entities.push({ token, kind, value });
    return token;
  };
  const masked = texts.map((text) => {
    const spans = detectPii(text, patterns);
    let out = '';
    let at = 0;
    for (const span of spans) {
      out += text.slice(at, span.start) + tokenOf(span.kind, text.slice(span.start, span.end));
      at = span.end;
    }
    return out + text.slice(at);
  });
  return { masked, entities };
}

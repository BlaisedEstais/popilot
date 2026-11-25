/**
 * The numbers of a text, to tell a figure that comes from the sources from one the model
 * proposed (« en moins de 5 secondes ») or made up (« 12 comptes »). A heuristic, said as such on
 * screen: digits inside identifiers (`FB-0042`, `JAL-134`, `O2`, `v2.0.1`) and dates (`30/11`,
 * `2026-11-27`) are not figures;
 * « 2 870 », « 2870 » and « 2,870 » are the same number; « 08 » is « 8 ». Pure.
 */

/**
 * Identifiers and dates, whose digits are not figures to trace (a date of a scenario is example
 * data, not a threshold).
 */
const IDENTIFIERS =
  /\b(?:FB|JAL|ACC|PRO|N|US|GT|REL|V|R)-\d[\d-]*\b|\b[OAV]\d+\b|\bv\d+(?:\.\d+)*\b|\[[A-Z]+_\d+\]|\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b|\b\d{4}-\d{2}-\d{2}\b/gu;

/** A number, with French or English thousands separators and a decimal part. */
const NUMBER = /\d+(?:[ \u00a0\u202f]\d{3}(?!\d))*(?:[.,]\d+)?/gu;

/** Integer part without its leading zeros (« 08 » → « 8 », « 0 » stays « 0 »). */
function trimZeros(digits: string): string {
  const trimmed = digits.replace(/^0+(?=\d)/, '');
  return trimmed === '' ? '0' : trimmed;
}

/**
 * The canonical forms of one number token: « 2 870 » → `2870` ; « 2,5 » → `2,5` ; « 2,400 » (an
 * English thousands separator, or a French decimal) → both `2400` and `2,4`.
 */
export function canonicalForms(token: string): string[] {
  const compact = token.replace(/[ \u00a0\u202f]/g, '');
  const decimal = /^(\d+)[.,](\d+)$/.exec(compact);
  if (!decimal) return [trimZeros(compact)];
  const [, int = '0', frac = ''] = decimal;
  const fraction = frac.replace(/0+$/, '');
  const asDecimal = fraction === '' ? trimZeros(int) : `${trimZeros(int)},${fraction}`;
  // « 2,400 » or « 1.500 »: three digits after the separator may be a thousands separator.
  if (frac.length === 3) return [...new Set([trimZeros(`${int}${frac}`), asDecimal])];
  return [asDecimal];
}

/** The numbers of a text, each in its main canonical form, in order of appearance. */
export function extractNumbers(text: string): string[] {
  const cleaned = text.replace(IDENTIFIERS, ' ');
  return [...cleaned.matchAll(NUMBER)].map((m) => canonicalForms(m[0])[0] ?? m[0]);
}

/** Every canonical form of every number of the texts (to look figures up). */
export function numberSet(texts: readonly string[]): Set<string> {
  const set = new Set<string>();
  for (const text of texts) {
    const cleaned = text.replace(IDENTIFIERS, ' ');
    for (const match of cleaned.matchAll(NUMBER)) {
      for (const form of canonicalForms(match[0])) set.add(form);
    }
  }
  return set;
}

/** The numbers of a text that are not among the known ones (each once, in order). */
export function unknownNumbers(text: string, known: ReadonlySet<string>): string[] {
  return [...new Set(extractNumbers(text))].filter((n) => !known.has(n));
}

/** A piece of a text, a number proposed by the model (absent from the sources) or not. */
export interface NumberSpan {
  /** The text of the piece. */
  text: string;
  /** True for a number absent from the sources. */
  proposed: boolean;
}

/** A text cut so that the numbers absent from the sources can be shown « à valider ». */
export function numberSpans(text: string, known: ReadonlySet<string>): NumberSpan[] {
  const spans: NumberSpan[] = [];
  // Identifiers are skipped: their digits are not figures.
  const skip = [...text.matchAll(IDENTIFIERS)].map(
    (m) => [m.index, m.index + m[0].length] as const,
  );
  let last = 0;
  for (const match of text.matchAll(NUMBER)) {
    const start = match.index;
    const end = start + match[0].length;
    if (skip.some(([a, b]) => start >= a && end <= b)) continue;
    const forms = canonicalForms(match[0]);
    if (forms.some((f) => known.has(f))) continue;
    if (start > last) spans.push({ text: text.slice(last, start), proposed: false });
    spans.push({ text: match[0], proposed: true });
    last = end;
  }
  if (last < text.length) spans.push({ text: text.slice(last), proposed: false });
  return spans;
}

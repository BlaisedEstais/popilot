/**
 * Checks that the figures a model writes in its justifications exist in what it was given: the
 * model does not compute, it quotes. Every number of the justification must appear in the prompt
 * (facts, verbatims, context, rules); an amount written in k€ or M€ may round an amount given.
 * Identifiers (FB-0042, JAL-134, ACC-001, O2, v2.0.1…) are not figures and are left out.
 * It is a guard against invented figures (« 412 k€ », « 12 comptes »), not a fact-checker: a
 * figure given for something else would pass.
 */

/** A number found in a text. */
export interface FigureToken {
  /** As written. */
  text: string;
  /** Its value (k€ and M€ multiplied out). */
  value: number;
  /** Unit right after it, if any. */
  unit: '€' | 'k€' | 'M€' | '%' | null;
}

// A number not glued to a letter, a hyphen or another digit (so FB-0042, JAL-134, O2, v2 are out),
// with French thousands separators (space, no-break space, narrow no-break space) and a decimal part.
const NUMBER =
  /(?<![\p{L}\d\-_/.,])(\d{1,3}(?:[^\S\r\n]\d{3})+|\d+)(?:,(\d+)|\.(\d+)(?![.\d]))?(?:\s?(k€|M€|€|%|euros?))?/gu;

/** The numbers of a text. */
export function figuresIn(text: string): FigureToken[] {
  const out: FigureToken[] = [];
  for (const m of text.matchAll(NUMBER)) {
    const whole = (m[1] ?? '').replace(/\s/g, '');
    const decimals = m[2] ?? m[3];
    let value = Number(decimals ? `${whole}.${decimals}` : whole);
    if (!Number.isFinite(value)) continue;
    const rawUnit = m[4] ?? null;
    const unit =
      rawUnit === null ? null : rawUnit.startsWith('euro') ? '€' : (rawUnit as FigureToken['unit']);
    if (unit === 'k€') value *= 1_000;
    if (unit === 'M€') value *= 1_000_000;
    out.push({ text: m[0].trim(), value, unit });
  }
  return out;
}

/** The figures of `texts` that do not appear in `source` (as written by the model). */
export function unknownFigures(texts: readonly string[], source: string): string[] {
  const known = figuresIn(source).map((t) => t.value);
  const knownSet = new Set(known.map((v) => Math.round(v * 1000) / 1000));
  const unknown: string[] = [];
  for (const text of texts) {
    for (const token of figuresIn(text)) {
      const exact = knownSet.has(Math.round(token.value * 1000) / 1000);
      const tolerance = token.unit === 'k€' ? 1_000 : token.unit === 'M€' ? 50_000 : 0;
      const rounded = tolerance > 0 && known.some((v) => Math.abs(v - token.value) < tolerance);
      if (!exact && !rounded && !unknown.includes(token.text)) unknown.push(token.text);
    }
  }
  return unknown;
}

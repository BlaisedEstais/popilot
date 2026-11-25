/**
 * The checks of a copilot answer, by code, against what the tools returned in the conversation:
 * - every id cited (`[FB-0042]`, `[N-003]`, `[JAL-118]`, `US-001`) exists in the data, and was
 *   returned by a tool (else the model cites something it did not read);
 * - every figure of the answer is among the figures it was given (tool outputs, its instructions,
 *   the question), a rounding of one, or a percentage of a share;
 * - every passage between quotation marks is found word for word in what it was given;
 * - in a sentence that names organisations, every feedback cited comes from one of them
 *   (`attribution.ts`: « Solvane menace aussi de partir… [FB-0152] », a ticket of Ardanel).
 * A guard against invented figures, ids and verbatims, not a fact-checker: a true figure used for
 * the wrong thing passes. Pure: the server runs it at the end of each answer, the eval on each
 * question.
 */
import { z } from 'zod';
import { locateQuote } from '../feedback.ts';
import { formatShortDay, parisDayOf } from '../needs/dates.ts';
import { figuresIn } from '../scoring/figures.ts';
import { AttributionChecksSchema, checkAttributions } from './attribution.ts';
import { CHANNEL_LABEL, linkOf, type ToolIndex } from './context.ts';
import { orgName } from './read.ts';

/** An id the copilot may cite: a feedback, a need, a backlog item, a story. */
const ID = String.raw`(?:FB-\d{4,}|N-\d{3,}|JAL-\d+|US-\d{3,})`;
/** Every id-like token of a text. */
export const ID_PATTERN = new RegExp(String.raw`\b${ID}\b`, 'g');
/** A group of citations in brackets: `[FB-0042]`, `[FB-0042, N-003]`. */
export const CITATION_GROUP = new RegExp(String.raw`\[(${ID}(?:\s*[,;]\s*${ID})*)\]`, 'g');

/** What the check found for one cited id. */
export const CitationCheckSchema = z.object({
  id: z.string(),
  /** In the data and returned by a tool / in the data but never read / not in the data. */
  status: z.enum(['verified', 'unread', 'unknown']),
  /** What the id is (« Ticket · Groupe Ardanel · 20 nov. », a need's label), or null. */
  label: z.string().nullable(),
  /** Its page in the app, or null. */
  href: z.string().nullable(),
});

/** The checks of one answer, sent to the interface at the end of the stream. */
export const AnswerChecksSchema = z.object({
  citations: z.array(CitationCheckSchema),
  figures: z.object({ checked: z.number().int(), unknown: z.array(z.string()) }),
  quotes: z.object({ checked: z.number().int(), unfound: z.array(z.string()) }),
  /** The feedbacks cited in sentences that name organisations (absent before 20/11/2026). */
  attributions: AttributionChecksSchema.default({ checked: 0, misattributed: [] }),
  /** Tools called for this answer. */
  toolCalls: z.number().int(),
  /** True when nothing was flagged. */
  ok: z.boolean(),
});

export type CitationCheck = z.infer<typeof CitationCheckSchema>;
export type AnswerChecks = z.infer<typeof AnswerChecksSchema>;

/** The ids of a text, in order, each once. */
export function idsIn(text: string): string[] {
  return [...new Set(text.match(ID_PATTERN) ?? [])];
}

/** Every string inside a value (tool outputs are plain JSON). */
export function stringsIn(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) stringsIn(v, out);
  else if (value !== null && typeof value === 'object')
    for (const v of Object.values(value)) stringsIn(v, out);
  return out;
}

/** Every number inside a value: its numbers, and the figures written in its strings. */
export function numbersIn(value: unknown, out: number[] = []): number[] {
  if (typeof value === 'number' && Number.isFinite(value)) out.push(value);
  else if (typeof value === 'string') for (const f of figuresIn(value)) out.push(f.value);
  else if (Array.isArray(value)) for (const v of value) numbersIn(v, out);
  else if (value !== null && typeof value === 'object')
    for (const v of Object.values(value)) numbersIn(v, out);
  return out;
}

/** The label and the page of an id, and whether it exists. */
export function describeId(
  index: ToolIndex,
  id: string,
): { exists: boolean; label: string | null; href: string | null } {
  if (id.startsWith('FB-')) {
    const f = index.feedbackById.get(id);
    if (!f) return { exists: false, label: null, href: null };
    const day = formatShortDay(parisDayOf(f.receivedAt));
    const label = `${CHANNEL_LABEL[f.channel]} · ${orgName(index, f.accountId, f.prospectId)} · ${day}`;
    return { exists: true, label, href: linkOf(id) };
  }
  if (id.startsWith('N-')) {
    const n = index.needById.get(id);
    return n
      ? { exists: true, label: n.label, href: linkOf(id) }
      : { exists: false, label: null, href: null };
  }
  if (id.startsWith('JAL-')) {
    const b = index.data.workspace.backlog.find((x) => x.id === id);
    return b
      ? { exists: true, label: b.title, href: linkOf(id) }
      : { exists: false, label: null, href: null };
  }
  if (id.startsWith('US-')) {
    const s = index.data.stories.find((x) => x.id === id);
    return s
      ? { exists: true, label: s.title, href: linkOf(id) }
      : { exists: false, label: null, href: null };
  }
  return { exists: false, label: null, href: null };
}

/** Parts of a text whose digits are not figures: ids, dates, times, list markers. */
const NOT_FIGURES: RegExp[] = [
  /\[[A-Z]+_\d+\]/g,
  /\b(?:FB|N|JAL|US|ACC|PRO|GT|REL|P)-\d[\w-]*/g,
  /\b[OTQ]\d\b/g,
  /\bv\d+(?:\.\d+)*\b/gi,
  /\b\d{4}-\d{2}-\d{2}(?:T[\d:.]+(?:Z|[+-]\d{2}:\d{2})?)?/g,
  /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g,
  /\b\d{1,2}(?:er)?\s+(?:janv(?:ier)?|févr(?:ier)?|fevr(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|août|aout|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|déc(?:embre)?|dec(?:embre)?)\.?(?:\s+\d{4})?/gi,
  /\b\d{1,2}\s?h\s?\d{2}\b/g,
  /^\s*\d+[.)]\s/gm,
];

/** The text without the parts whose digits are not figures. */
export function withoutNonFigures(text: string): string {
  return NOT_FIGURES.reduce((t, re) => t.replace(re, ' '), text);
}

function decimalsOf(token: string): number {
  const m = /[.,](\d+)(?!.*\d)/.exec(token.replace(/\s?(k€|M€|€|%|euros?)$/, ''));
  return m?.[1]?.length ?? 0;
}

function round(n: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

/**
 * The figures of an answer that are not among the known numbers: not equal to one, nor a
 * rounding of a non-integer one at the precision written, nor a share written as a percentage,
 * nor an amount in k€ or M€ that rounds a known one.
 */
export function unknownFigures(answer: string, known: readonly number[]): string[] {
  const exact = new Set(known.map((v) => round(v, 6)));
  const shares = known.filter((v) => v > 0 && v <= 1).map((v) => v * 100);
  const decimals = [...known, ...shares].filter((v) => !Number.isInteger(v));
  const unknown: string[] = [];
  for (const token of figuresIn(withoutNonFigures(answer))) {
    const v = token.value;
    if (exact.has(round(v, 6))) continue;
    if (token.unit === '%' && shares.some((s) => round(s, 6) === round(v, 6))) continue;
    const d = decimalsOf(token.text);
    if (decimals.some((k) => round(k, d) === round(v, d))) continue;
    const tolerance = token.unit === 'k€' ? 1_000 : token.unit === 'M€' ? 50_000 : 0;
    if (tolerance > 0 && known.some((k) => Math.abs(k - v) < tolerance)) continue;
    if (!unknown.includes(token.text)) unknown.push(token.text);
  }
  return unknown;
}

/** Passages between quotation marks (12 characters or more): « … », “ … ”, " … ". */
export function quotedPassages(answer: string): string[] {
  const out: string[] = [];
  for (const re of [/«\s*([^«»]+?)\s*»/g, /“([^“”]+)”/g, /"([^"\n]+)"/g]) {
    for (const m of answer.matchAll(re)) {
      const q = (m[1] ?? '').trim();
      if (q.length >= 12 && !out.includes(q)) out.push(q);
    }
  }
  return out;
}

/** What an answer is checked against. */
export interface AnswerCheckInput {
  /** The text of the answer (all the text of the turn). */
  answer: string;
  /** The data (ids and their labels). */
  index: ToolIndex;
  /** Outputs of the tools called in the conversation (plain JSON). */
  outputs: readonly unknown[];
  /** Other texts the model was given: its instructions, the questions, the page context. */
  texts: readonly string[];
  /**
   * What Boussole itself wrote for the model about the data (the page note: « l’item JAL-134 est
   * ouvert »): its ids count as read, like a tool's output.
   */
  context?: readonly string[];
  /** Tools called for this answer. */
  toolCalls: number;
}

/** Checks an answer: ids, figures, quotes, and who the feedbacks cited come from. */
export function checkAnswer(input: AnswerCheckInput): AnswerChecks {
  const outputStrings = stringsIn(input.outputs);
  const seen = new Set([...outputStrings, ...(input.context ?? [])].flatMap(idsIn));
  const citations: CitationCheck[] = idsIn(input.answer).map((id) => {
    const d = describeId(input.index, id);
    return {
      id,
      status: !d.exists ? 'unknown' : seen.has(id) ? 'verified' : 'unread',
      label: d.label,
      href: d.href,
    };
  });
  const known = [...numbersIn(input.outputs), ...input.texts.flatMap((t) => numbersIn(t))];
  const figureTokens = figuresIn(withoutNonFigures(input.answer));
  const unknown = unknownFigures(input.answer, known);
  const sources = [...outputStrings, ...input.texts];
  const passages = quotedPassages(input.answer);
  const unfound = passages.filter((q) => !sources.some((s) => locateQuote(s, q) !== null));
  const attributions = checkAttributions(input.answer, input.index);
  return {
    citations,
    figures: { checked: figureTokens.length, unknown },
    quotes: { checked: passages.length, unfound },
    attributions,
    toolCalls: input.toolCalls,
    ok:
      citations.every((c) => c.status === 'verified') &&
      unknown.length === 0 &&
      unfound.length === 0 &&
      attributions.misattributed.length === 0,
  };
}

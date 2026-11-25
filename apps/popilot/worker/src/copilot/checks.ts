/**
 * The code's checks of a V2 copilot answer, the V1's four (`@popilot/core/tools/verify.ts`) on
 * POpilot's world, with the same result shape (the screen's badge reads it):
 * - every reference cited (`[D-0127]`, `[JAL-157]`, `[#48280]`…) exists in the world and was
 *   returned by a tool in the conversation;
 * - every figure is among the figures the model was given (tool outputs, instructions, question),
 *   a rounding of one, or a share written as a percentage;
 * - every passage between quotation marks is found word for word in what it was given;
 * - in a sentence that names a customer or a prospect, every request and every record of a tool
 *   cited comes from one of them (`checkAttributionsWith`, the V1's rule of 20/11/2026).
 * A guard against invented ids, figures and verbatims, not a fact-checker. Pure.
 */
import { locateQuote } from '@popilot/core/feedback.ts';
import { figuresIn } from '@popilot/core/scoring/figures.ts';
import { checkAttributionsWith, namedOrgsOf } from '@popilot/core/tools/attribution.ts';
import {
  type AnswerChecks,
  type CitationCheck,
  numbersIn,
  quotedPassages,
  stringsIn,
  unknownFigures,
  withoutNonFigures,
} from '@popilot/core/tools/verify.ts';
import {
  COPILOT_REF,
  COPILOT_REF_PATTERN,
  copilotRefKind,
  copilotRefsIn,
  copilotRefUrl,
} from '@popilot/popilot-api';
import { type CopilotSnapshot, ORGS } from './snapshot.ts';

/** The organisations a sentence may name, once per isolate. */
const NAMED = namedOrgsOf(ORGS, ORGS);

/** What a reference is in this world (its label, its page), or that it does not exist. */
export function describeRef(
  s: CopilotSnapshot,
  ref: string,
): { exists: boolean; label: string | null; href: string | null; org: string | null } {
  const href = copilotRefUrl(ref);
  const none = { exists: false, label: null, href: null, org: null };
  switch (copilotRefKind(ref)) {
    case 'request': {
      const r = s.requests().find((x) => x.id === ref);
      return r
        ? {
            exists: true,
            label: `${r.source.label} · ${r.account?.name ?? r.author.name} · ${r.groupTitle}`,
            href,
            org: r.account?.id ?? null,
          }
        : none;
    }
    case 'group': {
      const g = s.c.groups.get(ref);
      return g ? { exists: true, label: g.title, href, org: null } : none;
    }
    case 'ticket': {
      const t = s.c.tickets.get(ref);
      return t ? { exists: true, label: t.title, href, org: null } : none;
    }
    case 'review': {
      const g = s.review().groups.find((x) => x.id === ref);
      return g ? { exists: true, label: `À valider · ${g.title}`, href, org: null } : none;
    }
    case 'account':
    case 'prospect': {
      const a = s.account(ref);
      return a ? { exists: true, label: `${a.name} · Back-office`, href, org: a.id } : none;
    }
    case 'source': {
      const found = s.sources().get(ref);
      return found ? { exists: true, label: found.label, href, org: found.org } : none;
    }
    default:
      return none;
  }
}

/** Parts of a text whose digits are not figures: the V2's references (`D-0127`, `#48280`, `S1-01`). */
const V2_NOT_FIGURES = [COPILOT_REF_PATTERN, /\bS\d-\d{2}\b/g, /\bR-\d{2}\b/g];

function withoutRefs(text: string): string {
  return V2_NOT_FIGURES.reduce((t, re) => t.replace(new RegExp(re.source, re.flags), ' '), text);
}

/** What an answer is checked against. */
export interface V2CheckInput {
  answer: string;
  snapshot: CopilotSnapshot;
  /** Outputs of the tools called in the conversation. */
  outputs: readonly unknown[];
  /** Other texts the model was given: its instructions, the tools' descriptions, the questions. */
  texts: readonly string[];
  toolCalls: number;
}

/** Checks an answer of the V2 copilot: references, figures, quotes, attributions. */
export function checkV2Answer(input: V2CheckInput): AnswerChecks {
  const s = input.snapshot;
  const outputStrings = stringsIn(input.outputs);
  const seen = new Set(outputStrings.flatMap(copilotRefsIn));
  const cache = new Map<string, ReturnType<typeof describeRef>>();
  const describe = (ref: string) => {
    let d = cache.get(ref);
    if (!d) {
      d = describeRef(s, ref);
      cache.set(ref, d);
    }
    return d;
  };
  const citations: CitationCheck[] = copilotRefsIn(input.answer).map((id) => {
    const d = describe(id);
    return {
      id,
      status: !d.exists ? 'unknown' : seen.has(id) ? 'verified' : 'unread',
      label: d.label,
      href: d.href,
    };
  });
  const known = [...numbersIn(input.outputs), ...input.texts.flatMap((t) => numbersIn(t))];
  const answer = withoutRefs(input.answer);
  const unknown = unknownFigures(answer, known);
  const sources = [...outputStrings, ...input.texts];
  const passages = quotedPassages(input.answer);
  const unfound = passages.filter((q) => !sources.some((t) => locateQuote(t, q) !== null));
  const attributions = checkAttributionsWith(input.answer, {
    orgs: NAMED,
    idPattern: COPILOT_REF,
    citedIn: (sentence) =>
      copilotRefsIn(sentence).filter((ref) => {
        const kind = copilotRefKind(ref);
        return kind === 'request' || kind === 'source';
      }),
    orgOf: (ref) => {
      const d = describe(ref);
      return d.exists ? d.org : undefined;
    },
  });
  return {
    citations,
    figures: { checked: figuresIn(withoutNonFigures(answer)).length, unknown },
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

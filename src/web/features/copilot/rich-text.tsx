/**
 * The text of an answer: short paragraphs, lists and **bold** (a small subset of Markdown, read by
 * hand: no HTML is ever injected), the references `[FB-0042]` turned into links to the cockpit
 * with what the checks found (verified, never read by a tool, unknown, cited for another
 * organisation than the one the sentence names), and the figures or quotes the checks could not
 * find in the data underlined, with the reason.
 */

import type { Misattribution } from '@popilot/core/tools/attribution.ts';
import { linkOf } from '@popilot/core/tools/context.ts';
import type { AnswerChecks, CitationCheck } from '@popilot/core/tools/verify.ts';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const ID = String.raw`(?:FB-\d{4,}|N-\d{3,}|JAL-\d+|US-\d{3,})`;
const INLINE = new RegExp(String.raw`(\*\*[^*\n]+\*\*)|\[(${ID}(?:\s*[,;]\s*${ID})*)\]`, 'g');

/** Something the checks flagged, to underline where it is written. */
interface Flag {
  pattern: RegExp;
  reason: string;
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The flags of an answer: unknown figures and ids, quotes not found. */
export function flagsOf(checks: AnswerChecks | null): Flag[] {
  if (!checks) return [];
  const flags: Flag[] = [];
  for (const figure of checks.figures.unknown) {
    const body = escapeRegex(figure).replace(/\s+/g, String.raw`[\s  ]?`);
    flags.push({
      pattern: new RegExp(String.raw`(?<![\p{L}\d])${body}(?!\d)`, 'u'),
      reason: 'Chiffre absent des données lues par le copilote : à vérifier.',
    });
  }
  for (const quote of checks.quotes.unfound) {
    flags.push({
      pattern: new RegExp(escapeRegex(quote)),
      reason:
        'Citation introuvable mot pour mot dans les retours lus : à ne pas reprendre telle quelle.',
    });
  }
  return flags;
}

/** A plain piece of text, with the flagged parts underlined. */
function Flagged({ text, flags }: { text: string; flags: Flag[] }) {
  const out: ReactNode[] = [];
  let rest = text;
  let key = 0;
  while (rest.length > 0) {
    let best: { index: number; length: number; reason: string } | null = null;
    for (const flag of flags) {
      const m = flag.pattern.exec(rest);
      if (m && (best === null || m.index < best.index))
        best = { index: m.index, length: m[0].length, reason: flag.reason };
    }
    if (!best || best.length === 0) {
      out.push(rest);
      break;
    }
    if (best.index > 0) out.push(rest.slice(0, best.index));
    const flagged = rest.slice(best.index, best.index + best.length);
    out.push(
      <Tooltip key={`f${key++}`}>
        <TooltipTrigger asChild>
          <mark className="cursor-help rounded-sm bg-amber-100 px-0.5 text-inherit underline decoration-amber-600 decoration-dotted underline-offset-2 dark:bg-amber-500/20">
            {flagged}
          </mark>
        </TooltipTrigger>
        <TooltipContent className="max-w-64">{best.reason}</TooltipContent>
      </Tooltip>,
    );
    rest = rest.slice(best.index + best.length);
  }
  return <>{out}</>;
}

const STATUS_TEXT: Record<CitationCheck['status'] | 'pending', string> = {
  verified: 'Lu par le copilote avec un outil, vérifié par le code.',
  unread: 'Existe, mais le copilote ne l’a pas lu avec un outil : à vérifier.',
  unknown: 'Identifiant inconnu : aucune donnée ne porte cet identifiant.',
  pending: 'Vérification à la fin de la réponse.',
};

/** Why a feedback is flagged for the organisation it is cited for (« FB-0152 vient de … »). */
export function misattributionText(m: Pick<Misattribution, 'reason' | 'named'>): string {
  return `${m.reason}, alors que la phrase nomme ${m.named.join(', ')} : à vérifier.`;
}

const AMBER =
  'bg-amber-100 text-amber-900 ring-1 ring-amber-400 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-200';

/** One reference, as a link to the cockpit. */
export function Citation({
  id,
  check,
  misattribution,
}: {
  id: string;
  check: CitationCheck | undefined;
  /** Set when the sentence that cites this feedback names another organisation. */
  misattribution?: Misattribution | undefined;
}) {
  const status = check?.status ?? 'pending';
  const href = check?.href ?? linkOf(id);
  const base =
    'inline-flex items-center rounded px-1 py-px font-mono text-[0.72rem] leading-none align-[0.08em] whitespace-nowrap';
  const tone = {
    verified: misattribution ? AMBER : 'bg-primary/10 text-primary hover:bg-primary/20',
    unread: AMBER,
    unknown: 'bg-destructive/10 text-destructive line-through',
    pending: 'bg-muted text-muted-foreground hover:bg-muted/70',
  }[status];
  const label = check?.label ? `${check.label}. ` : '';
  const flag = misattribution ? { 'data-attribution': 'mal attribuée' } : {};
  const chip =
    status === 'unknown' || !href ? (
      <span className={`${base} ${tone}`} data-citation={id} data-status={status} {...flag}>
        {id}
      </span>
    ) : (
      <Link
        to={href}
        className={`${base} ${tone}`}
        data-citation={id}
        data-status={status}
        {...flag}
      >
        {id}
      </Link>
    );
  return (
    <Tooltip>
      <TooltipTrigger asChild>{chip}</TooltipTrigger>
      <TooltipContent className="max-w-72">
        {label}
        {misattribution && status !== 'unknown'
          ? misattributionText(misattribution)
          : STATUS_TEXT[status]}
      </TooltipContent>
    </Tooltip>
  );
}

/** A line of text: bold, references, flagged parts. */
function Inline({
  text,
  checks,
  flags,
}: {
  text: string;
  checks: AnswerChecks | null;
  flags: Flag[];
}) {
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const m of text.matchAll(INLINE)) {
    const at = m.index ?? 0;
    if (at > last)
      out.push(<Flagged key={`t${key++}`} text={text.slice(last, at)} flags={flags} />);
    if (m[1]) {
      out.push(
        <strong key={`b${key++}`} className="font-semibold">
          <Inline text={m[1].slice(2, -2)} checks={checks} flags={flags} />
        </strong>,
      );
    } else if (m[2]) {
      const ids = m[2].split(/\s*[,;]\s*/);
      out.push(
        <span key={`c${key++}`} className="inline-flex flex-wrap gap-0.5 align-baseline">
          {ids.map((id) => (
            <Citation
              key={id}
              id={id}
              check={checks?.citations.find((c) => c.id === id)}
              misattribution={checks?.attributions?.misattributed.find((m) => m.id === id)}
            />
          ))}
        </span>,
      );
    }
    last = at + m[0].length;
  }
  if (last < text.length)
    out.push(<Flagged key={`t${key++}`} text={text.slice(last)} flags={flags} />);
  return <>{out}</>;
}

type Block =
  | { kind: 'p'; lines: string[] }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] };

/** The blocks of a text: paragraphs and lists. */
export function blocksOf(text: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const last = blocks.at(-1);
    if (line === '') {
      if (last) blocks.push({ kind: 'p', lines: [] });
      continue;
    }
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
    if (bullet) {
      if (last?.kind === 'ul') last.items.push(bullet[1] ?? '');
      else blocks.push({ kind: 'ul', items: [bullet[1] ?? ''] });
    } else if (numbered) {
      if (last?.kind === 'ol') last.items.push(numbered[1] ?? '');
      else blocks.push({ kind: 'ol', items: [numbered[1] ?? ''] });
    } else if (last?.kind === 'p') last.lines.push(line);
    else blocks.push({ kind: 'p', lines: [line] });
  }
  return blocks.filter((b) => (b.kind === 'p' ? b.lines.length > 0 : b.items.length > 0));
}

/** Items with a key made of their text (and its rank among equal texts). */
function keyed(items: readonly string[]): Array<{ key: string; text: string }> {
  const seen = new Map<string, number>();
  return items.map((text) => {
    const n = (seen.get(text) ?? 0) + 1;
    seen.set(text, n);
    return { key: `${n}:${text.slice(0, 40)}`, text };
  });
}

/** The text of an answer. */
export function RichText({ text, checks }: { text: string; checks: AnswerChecks | null }) {
  const flags = flagsOf(checks);
  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {blocksOf(text).map((block, i) => {
        const key = `${block.kind}${i}`;
        if (block.kind === 'p')
          return (
            <p key={key}>
              <Inline text={block.lines.join(' ')} checks={checks} flags={flags} />
            </p>
          );
        const List = block.kind;
        return (
          <List
            key={key}
            className={`space-y-1 pl-5 ${block.kind === 'ul' ? 'list-disc' : 'list-decimal'}`}
          >
            {keyed(block.items).map((item) => (
              <li key={`${key}-${item.key}`}>
                <Inline text={item.text} checks={checks} flags={flags} />
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
}

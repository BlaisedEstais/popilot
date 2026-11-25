import { Quote } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn.ts';
import type { ChannelId } from '../tools.ts';
import { ChannelBadge, type Plan, PlanBadge } from './badge.tsx';

/** The text with its part read as a demand marked. */
function Marked({ text, highlight }: { text: string; highlight?: string }) {
  const at = highlight ? text.indexOf(highlight) : -1;
  if (!highlight || at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-[3px] bg-agent-soft px-0.5 text-foreground shadow-[inset_0_-2px_0_var(--agent-line)]">
        {highlight}
      </mark>
      {text.slice(at + highlight.length)}
    </>
  );
}

/**
 * A customer's words, kept word for word (a demand quotes its source, cahier V2, § 3): where it
 * came from, who said it (account, plan, ARR), when, then the quote, with the part the agent read
 * as a demand underlined. The words are the customer's: never rewritten, never shortened inside.
 */
export function Verbatim({
  channel,
  source,
  account,
  plan,
  arr,
  when,
  text,
  highlight,
  footer,
  className,
}: {
  channel: ChannelId;
  /** The source's id: « #48262 », « mail-031 ». */
  source?: ReactNode;
  account?: ReactNode;
  plan?: Plan;
  /** Already formatted: « 117 504 € ». */
  arr?: ReactNode;
  when?: ReactNode;
  /** The customer's words, as they came. */
  text: string;
  /**
   * The part read as a demand: an exact substring of `text` (V1 rule: a quote shown is an exact
   * substring of its source), marked in the agent's cyan; not found, nothing is marked.
   */
  highlight?: string;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <figure className={cn('rounded-2xl border border-border bg-card p-4 shadow-xs', className)}>
      <figcaption className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] text-muted-foreground">
        <ChannelBadge id={channel} size="sm" label={source} />
        {account ? <span className="font-semibold text-foreground">{account}</span> : null}
        {plan ? <PlanBadge plan={plan} /> : null}
        {arr ? <span className="tabular-nums">{arr}</span> : null}
        {when ? <span className="ml-auto">{when}</span> : null}
      </figcaption>
      <blockquote className="relative mt-2.5 pl-6 text-[14px] leading-relaxed text-foreground">
        <Quote
          aria-hidden
          className="absolute top-0.5 left-0 size-4 fill-ink-200 text-ink-200 dark:fill-white/15 dark:text-white/15"
        />
        <Marked text={text} highlight={highlight} />
      </blockquote>
      {footer ? <div className="mt-3 border-t border-border pt-3">{footer}</div> : null}
    </figure>
  );
}

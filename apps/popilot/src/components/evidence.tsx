/**
 * The proofs of the V1's prioritization (its feedbacks, `FB-0042`) opened at their source, in the
 * tab of their tool: the V1 core keeps each feedback's id in its source (`48253`, `mail-031.eml`,
 * `c-1088`, `note-03`, `nps-0201`), the very ids of the V2 world's tools (checked on 24/11/2026:
 * the 159 feedbacks of `data/demo/etat/feedbacks.json` all exist in `@popilot/world-data`).
 */
import { type SourceKind, type SourceTool, sourceUrl } from '@popilot/popilot-api';
import { ChannelBadge, Mono, ShellLink } from '@popilot/ui';
import type { ReactNode } from 'react';

/** A channel of the V1 core, as the V2 tools file it. */
const BY_CHANNEL: Record<string, { tool: SourceTool; kind: SourceKind }> = {
  ticket: { tool: 'support', kind: 'ticket' },
  email: { tool: 'inbox', kind: 'email' },
  comment: { tool: 'feedback', kind: 'comment' },
  nps: { tool: 'feedback', kind: 'nps' },
  sales_note: { tool: 'backoffice', kind: 'note' },
};

const BADGE: Record<string, 'support' | 'mail' | 'inapp' | 'nps' | 'note'> = {
  ticket: 'support',
  email: 'mail',
  comment: 'inapp',
  nps: 'nps',
  sales_note: 'note',
};

/** The fake URL of a V1 feedback's source (`support.app/jalon/tickets/48253`), or null. */
export function evidenceUrl(channel: string, sourceId: string): string | null {
  const where = BY_CHANNEL[channel];
  if (!where) return null;
  return sourceUrl(where.tool, where.kind, sourceId.replace(/\.eml$/, ''));
}

/** « Ticket #48253 », « Mail mail-031 »: the source's name in a link. */
export function evidenceLabel(channel: string, sourceId: string): string {
  const id = sourceId.replace(/\.eml$/, '');
  switch (channel) {
    case 'ticket':
      return `Ticket #${id}`;
    case 'email':
      return `Mail ${id}`;
    case 'comment':
      return `Commentaire ${id}`;
    case 'nps':
      return `Réponse NPS ${id}`;
    case 'sales_note':
      return `Note CRM ${id}`;
    default:
      return id;
  }
}

export interface EvidenceRow {
  feedbackId: string;
  sourceId: string;
  channel: string;
  orgLabel: string;
  quotes: string[];
}

/** The feedbacks behind an item, each one a link to its source in its tool. */
export function EvidenceList({ rows, max = 6 }: { rows: EvidenceRow[]; max?: number }): ReactNode {
  if (rows.length === 0) return null;
  const shown = rows.slice(0, max);
  return (
    <ul className="space-y-2" data-testid="evidence">
      {shown.map((e) => {
        const url = evidenceUrl(e.channel, e.sourceId);
        const badge = BADGE[e.channel];
        return (
          <li
            key={e.feedbackId}
            className="rounded-xl border border-border bg-card px-3 py-2.5 shadow-xs"
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]">
              {badge ? <ChannelBadge id={badge} size="sm" /> : null}
              <span className="font-medium text-foreground">{e.orgLabel}</span>
              <Mono className="text-[11px] text-muted-foreground">{e.feedbackId}</Mono>
              {url ? (
                <ShellLink url={url} showTool className="ml-auto text-[12.5px]">
                  {evidenceLabel(e.channel, e.sourceId)}
                </ShellLink>
              ) : null}
            </div>
            {e.quotes[0] ? (
              <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-snug text-secondary-foreground">
                « {e.quotes[0]} »
              </p>
            ) : null}
          </li>
        );
      })}
      {rows.length > shown.length ? (
        <li className="text-[12px] text-muted-foreground">
          et {rows.length - shown.length} autres retours
        </li>
      ) : null}
    </ul>
  );
}

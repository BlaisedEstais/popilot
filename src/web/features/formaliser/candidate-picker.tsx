/**
 * Choosing what to formalize: the needs that no backlog item covers yet, and the open backlog
 * items, the best supported by customer feedback first (until the « Arbitrer » block sends its
 * ranking here, the PO picks in this list).
 */

import { plural } from '@popilot/core/scoring/format.ts';
import type { StoryCandidateView } from '@popilot/core/stories/api.ts';
import { FileText, Lightbulb, PenLine, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatInt } from '@/lib/format';

const BACKLOG_STATUS = {
  idea: 'idée',
  ready: 'prêt',
  in_progress: 'en cours',
  done: 'livré',
} as const;

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** One item to formalize. */
export function CandidateRow({
  candidate,
  busy,
  onDraft,
}: {
  candidate: StoryCandidateView;
  busy: boolean;
  onDraft: (itemId: string) => void;
}) {
  const c = candidate;
  return (
    <li className="space-y-2 rounded-lg border p-3">
      <div className="flex items-start gap-2">
        {c.kind === 'need' ? (
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-600" aria-label="Besoin client" />
        ) : (
          <FileText
            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
            aria-label="Item du backlog"
          />
        )}
        <span className="font-medium">{c.title}</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 pl-6 text-xs text-muted-foreground">
        <span className="font-mono">{c.itemId}</span>
        <span>· {c.area}</span>
        <span>· {c.backlogStatus ? BACKLOG_STATUS[c.backlogStatus] : 'nouveau besoin'}</span>
        {c.backlogPoints ? <span>· estimé à {plural(c.backlogPoints, 'point')}</span> : null}
        <span>
          ·{' '}
          {c.feedbackCount === 0
            ? 'aucun retour client'
            : `${formatInt(c.feedbackCount)} retour${c.feedbackCount > 1 ? 's' : ''} de ${formatInt(c.accountCount)} compte${c.accountCount > 1 ? 's' : ''}`}
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {c.storyId ? (
          <Badge variant="outline" asChild>
            <Link to={`/stories?story=${c.storyId}`}>voir {c.storyId}</Link>
          </Badge>
        ) : null}
        <Button
          size="sm"
          variant={c.storyId ? 'outline' : 'default'}
          disabled={busy}
          onClick={() => onDraft(c.itemId)}
        >
          <PenLine aria-hidden />
          {c.storyId ? 'Rédiger à nouveau' : 'Rédiger la story'}
        </Button>
      </div>
    </li>
  );
}

/** The whole list, with a search. */
export function CandidatePicker({
  candidates,
  busy,
  onDraft,
}: {
  candidates: StoryCandidateView[];
  busy: boolean;
  onDraft: (itemId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = normalize(query.trim());
    return q === ''
      ? candidates
      : candidates.filter((c) => normalize(`${c.title} ${c.itemId} ${c.area}`).includes(q));
  }, [candidates, query]);
  const needs = shown.filter((c) => c.kind === 'need');
  const backlog = shown.filter((c) => c.kind === 'backlog');
  return (
    <div className="space-y-4">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground"
          aria-hidden
        />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Chercher un besoin ou un item (titre, JAL-…, zone)"
          aria-label="Chercher un item à formaliser"
          className="pl-8"
        />
      </div>
      {needs.length > 0 ? (
        <section className="space-y-2">
          <h3 className="text-sm font-medium">Besoins clients sans item de backlog</h3>
          <ul className="space-y-2">
            {needs.map((c) => (
              <CandidateRow key={c.itemId} candidate={c} busy={busy} onDraft={onDraft} />
            ))}
          </ul>
        </section>
      ) : null}
      {backlog.length > 0 ? (
        <section className="space-y-2">
          <h3 className="text-sm font-medium">Items du backlog</h3>
          <ul className="space-y-2">
            {backlog.map((c) => (
              <CandidateRow key={c.itemId} candidate={c} busy={busy} onDraft={onDraft} />
            ))}
          </ul>
        </section>
      ) : null}
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun item ne correspond.</p>
      ) : null}
    </div>
  );
}

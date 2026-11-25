/**
 * Below the brief: how it was written (model, checks of the code, cost and duration, or the
 * template), the cost of the day's calls, and the facts it was written from (one click away):
 * a figure of the brief can always be found in them.
 */

import { briefLinks } from '@popilot/core/brief/links.ts';
import type { Brief, BriefView } from '@popilot/core/brief/schema.ts';
import { plural } from '@popilot/core/scoring/format.ts';
import { ChevronRight, Coins, ShieldCheck, Sparkles } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { formatDuration, formatTime, formatUsd, modelName } from '@/lib/format';

/** How the brief was written and checked. */
export function BriefMade({ brief }: { brief: Brief }) {
  const v = brief.verification;
  const checked = `${plural(v.figures, 'chiffre')}, ${plural(v.ids, 'identifiant')} et ${plural(v.links, 'lien')} vérifiés par le code`;
  if (brief.source === 'template' || !brief.ai)
    return (
      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>Écrit sans IA, par gabarit, à partir des faits calculés ({checked}).</span>
      </p>
    );
  const repairs = v.repairs.length;
  return (
    <p className="flex items-start gap-2 text-xs text-muted-foreground" data-testid="brief-made">
      <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
      <span>
        Rédigé par l’IA ({modelName(brief.ai.model)}) à partir des faits calculés par le code, à{' '}
        {formatTime(brief.createdAt)} ; {checked}
        {repairs > 0
          ? ` (${repairs} correction${repairs > 1 ? 's' : ''} demandée${repairs > 1 ? 's' : ''} au modèle avant d’être accepté)`
          : ''}
        .{' '}
        <span className="whitespace-nowrap tabular-nums">
          {formatUsd(brief.ai.costUsd)} · {formatDuration(brief.ai.durationMs)}
        </span>{' '}
        {brief.ai.replayed ? <Badge variant="secondary">rejoué</Badge> : null}
      </span>
    </p>
  );
}

/** The cost of the day and the facts. */
export function BriefDetails({ view, brief }: { view: BriefView; brief: Brief | null }) {
  const facts = view.facts.filter((f) => f.forModel);
  return (
    <div className="space-y-2 border-t pt-3">
      {brief ? <BriefMade brief={brief} /> : null}
      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <Coins className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>
          Appels au modèle aujourd’hui : {formatUsd(view.costToday.usd)} (
          {plural(view.costToday.calls, 'appel')}
          {view.costToday.replayed > 0
            ? `, dont ${view.costToday.replayed} rejoué${view.costToday.replayed > 1 ? 's' : ''}`
            : ''}
          ).{' '}
          <Link to={briefLinks.settings().href} className="text-primary hover:underline">
            Détail dans Réglages
          </Link>
        </span>
      </p>
      <details className="group text-sm">
        <summary className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primary select-none">
          <ChevronRight
            className="size-3.5 transition-transform group-open:rotate-90"
            aria-hidden
          />
          Les {facts.length} faits calculés par le code, d’où vient chaque chiffre du brief
        </summary>
        <ul className="mt-2 space-y-2" data-testid="brief-facts">
          {facts.map((f) => (
            <li key={f.id} className="rounded-lg border bg-muted/20 px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{f.title}</span>
                <code className="text-[0.7rem] text-muted-foreground">{f.id}</code>
                {f.required ? <Badge variant="outline">obligatoire</Badge> : null}
              </div>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                {f.lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

/**
 * The detail of one feedback: the original text with the quotes highlighted (and the instruction
 * of an injection attempt, struck through), the analysis with its justification and confidence,
 * the requests and the needs they feed, and the masked version the model saw.
 */

import type { FeedbackRow, NeedsResponse } from '@popilot/core/comprendre.ts';
import { unmaskText } from '@popilot/core/feedback.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import { Ban, Link2, RotateCw } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { formatDuration, formatUsd, modelName } from '@/lib/format';
import { AiMark, SentimentText, SignalBadge, TypeBadge, UrgencyText } from './badges.tsx';
import { type Highlight, HighlightedText, MaskedText } from './highlighted-text.tsx';
import { CHANNEL_LABEL, formatReceived, PLAN_LABEL } from './labels.ts';

const ROLE_LABEL = {
  customer: 'client',
  prospect: 'prospect',
  sales: 'commercial Jalon',
  csm: 'chargé de clientèle Jalon',
  internal: 'collègue (transfert interne)',
  unknown: 'inconnu',
} as const;

const DETECTED_BY = {
  model: 'par le modèle',
  code: 'par les règles du code',
  both: 'par le code et par le modèle',
} as const;

function Section({
  title,
  children,
  aside,
}: {
  title: string;
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** The detail panel of a feedback. */
export function FeedbackDetail({
  row,
  workspace,
  needs,
  onReanalyze,
  busy,
}: {
  row: FeedbackRow;
  workspace: Workspace | undefined;
  needs: NeedsResponse | undefined;
  onReanalyze: () => void;
  busy: boolean;
}) {
  const { feedback, analysis } = row;
  const entities = feedback.masking.entities;
  const account = workspace?.accounts.find((a) => a.id === feedback.accountId);
  const prospect = workspace?.prospects.find((p) => p.id === feedback.prospectId);
  const subject =
    feedback.channel === 'email' || feedback.channel === 'ticket' ? feedback.meta.subject : null;
  const maskedSubject =
    feedback.channel === 'email' || feedback.channel === 'ticket'
      ? feedback.meta.maskedSubject
      : null;
  const highlights: Highlight[] = [
    ...(analysis?.requests ?? []).map((r) => ({
      text: unmaskText(r.quote, entities),
      kind: 'quote' as const,
      title: r.statement,
    })),
    ...(analysis?.injectionQuote
      ? [
          {
            text: unmaskText(analysis.injectionQuote, entities),
            kind: 'injection' as const,
            title: 'Consigne ignorée',
          },
        ]
      : []),
  ];
  const needById = new Map((needs?.needs ?? []).map((n) => [n.id, n]));
  const requestNeed = new Map<string, { id: string; label: string; rationale: string | null }>();
  for (const need of needs?.needs ?? []) {
    for (const e of need.evidence)
      requestNeed.set(e.requestId, { id: need.id, label: need.label, rationale: e.rationale });
  }
  const setAside = new Map((needs?.setAside ?? []).map((s) => [s.requestId, s.rationale]));
  const area = (id: string) => workspace?.product.areas.find((a) => a.id === id)?.label ?? id;

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <SheetHeader className="border-b">
        <SheetTitle className="pr-8">
          {CHANNEL_LABEL[feedback.channel]} · {feedback.sourceId}
          {feedback.live ? (
            <Badge variant="outline" className="ml-2 align-middle">
              arrivé en direct
            </Badge>
          ) : null}
        </SheetTitle>
        <SheetDescription>
          {feedback.id} · reçu le {formatReceived(feedback.receivedAt)}
          {feedback.author.name
            ? ` · ${feedback.author.name} (${ROLE_LABEL[feedback.author.role]})`
            : ` · auteur ${ROLE_LABEL[feedback.author.role]}`}
        </SheetDescription>
        <p className="text-sm">
          {account ? (
            <>
              <span className="font-medium">{account.name}</span>{' '}
              <Badge variant="secondary">{PLAN_LABEL[account.plan]}</Badge>
            </>
          ) : prospect ? (
            <>
              Prospect <span className="font-medium">{prospect.name}</span>
            </>
          ) : (
            <span className="text-muted-foreground">Aucun compte rattaché</span>
          )}
          <span className="block text-xs text-muted-foreground">{feedback.accountMatchDetail}</span>
        </p>
      </SheetHeader>

      <div className="space-y-6 p-4">
        {analysis ? (
          <Section title="Analyse" aside={<AiMark model={analysis.model} />}>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <TypeBadge type={analysis.type} />
              <span>
                Urgence <UrgencyText urgency={analysis.urgency} />
              </span>
              <span>
                · <SentimentText sentiment={analysis.sentiment} />
              </span>
              {analysis.signals.map((s) => (
                <SignalBadge key={s} signal={s} />
              ))}
            </div>
            <p className="text-sm font-medium">{unmaskText(analysis.summary, entities)}</p>
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Pourquoi : </span>
              {unmaskText(analysis.rationale, entities) || '—'}
            </p>
            <p className="text-xs text-muted-foreground">
              Zones : {analysis.areas.map(area).join(', ') || 'aucune'} · confiance{' '}
              {Math.round(analysis.confidence * 100)} % · {modelName(analysis.model)}
              {analysis.replayed ? ' (rejoué)' : ''} · {formatUsd(analysis.costUsd)} ·{' '}
              {formatDuration(analysis.durationMs)}
            </p>
            {analysis.injectionDetectedBy ? (
              <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                <Ban className="mt-0.5 size-4 shrink-0" aria-hidden />
                <p>
                  <span className="font-medium">Consigne ignorée.</span> Ce message contient une
                  instruction adressée à l’IA, repérée {DETECTED_BY[analysis.injectionDetectedBy]}.
                  Elle n’a eu aucun effet : l’urgence et le classement viennent des faits, et les
                  chiffres sont calculés par le code.
                </p>
              </div>
            ) : null}
            {analysis.rejectedQuotes.length > 0 ? (
              <p className="text-xs text-amber-700">
                {analysis.rejectedQuotes.length > 1
                  ? `${analysis.rejectedQuotes.length} citations proposées par le modèle écartées : introuvables telles quelles dans le texte.`
                  : '1 citation proposée par le modèle écartée : introuvable telle quelle dans le texte.'}
              </p>
            ) : null}
          </Section>
        ) : (
          <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
            Pas encore analysé.
          </p>
        )}

        <Section title="Ce qu’a écrit l’auteur">
          {subject ? <p className="text-sm font-medium">{subject}</p> : null}
          {feedback.channel === 'nps' ? (
            <p className="text-sm">Note NPS : {feedback.meta.score} / 10</p>
          ) : null}
          {feedback.channel === 'comment' && feedback.meta.rating !== null ? (
            <p className="text-sm">
              Note : {feedback.meta.rating} / 5 · page {feedback.meta.page}
            </p>
          ) : null}
          <div className="rounded-lg bg-muted/40 p-3">
            <HighlightedText text={feedback.text || '(message vide)'} highlights={highlights} />
          </div>
          {highlights.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              <mark className="rounded-sm bg-amber-100 px-1">Surligné</mark> : citations exactes des
              demandes.
            </p>
          ) : null}
          {feedback.quotedText ? (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">
                Historique cité, non analysé (pour ne pas compter deux fois les mêmes mots)
              </summary>
              <p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">
                {feedback.quotedText}
              </p>
            </details>
          ) : null}
        </Section>

        {analysis && analysis.requests.length > 0 ? (
          <Section title={`Demandes (${analysis.requests.length})`}>
            <ul className="space-y-3">
              {analysis.requests.map((r) => {
                const placed = requestNeed.get(r.id);
                const aside = setAside.get(r.id);
                return (
                  <li key={r.id} className="space-y-1 rounded-lg border p-3 text-sm">
                    <p className="font-medium">{unmaskText(r.statement, entities)}</p>
                    <blockquote className="border-l-2 border-amber-300 pl-2 text-muted-foreground">
                      « {unmaskText(r.quote, entities)} »
                    </blockquote>
                    {placed ? (
                      <p className="text-xs">
                        <Link
                          className="inline-flex items-center gap-1 font-medium text-primary underline-offset-2 hover:underline"
                          to={`/besoins?besoin=${placed.id}`}
                        >
                          <Link2 className="size-3" aria-hidden />
                          {placed.id} · {needById.get(placed.id)?.label ?? placed.label}
                        </Link>
                        {placed.rationale ? (
                          <span className="text-muted-foreground"> — {placed.rationale}</span>
                        ) : null}
                      </p>
                    ) : aside ? (
                      <p className="text-xs text-muted-foreground">Écartée : {aside}</p>
                    ) : (
                      <p className="text-xs text-muted-foreground">En attente de regroupement.</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </Section>
        ) : null}

        <Section title="Ce que le modèle a reçu">
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">
              Version masquée ({entities.length} donnée{entities.length >= 2 ? 's' : ''} personnelle
              {entities.length >= 2 ? 's' : ''} remplacée{entities.length >= 2 ? 's' : ''})
            </summary>
            <div className="mt-2 space-y-2 rounded-lg border p-3">
              {maskedSubject ? <MaskedText text={`Objet : ${maskedSubject}`} /> : null}
              <MaskedText text={feedback.maskedText || '(message vide)'} />
              {entities.length > 0 ? (
                <>
                  <Separator />
                  <ul className="grid gap-1 text-xs sm:grid-cols-2">
                    {entities.map((e) => (
                      <li key={e.token}>
                        <span className="font-mono">{e.token}</span> → {e.value}
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-muted-foreground">
                    La correspondance reste sur ce poste : seul le texte masqué part chez le
                    fournisseur du modèle.
                  </p>
                </>
              ) : null}
            </div>
          </details>
        </Section>

        <div>
          <Button variant="outline" size="sm" onClick={onReanalyze} disabled={busy}>
            <RotateCw aria-hidden className={busy ? 'animate-spin' : undefined} />
            {analysis ? 'Réanalyser' : 'Analyser'}
          </Button>
        </div>
      </div>
    </div>
  );
}

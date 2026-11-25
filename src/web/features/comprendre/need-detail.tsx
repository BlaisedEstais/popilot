/**
 * The detail of a need, in two levels. First what a PO reads at a glance: its rank in the
 * priorisation, the PO's actions (accept, reject, rename), its figures (computed by the code) and
 * its trend with the rule. Then, folded and one click away: the weekly series, its link to the
 * backlog, the accounts and plans behind it, every piece of evidence (exact quote, clickable to
 * its feedback), and the merge into another need.
 */

import type { NeedDetail as NeedDetailData, NeedPatch } from '@popilot/core/comprendre.ts';
import { itemIdOfNeed } from '@popilot/core/scoring/items.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import { Check, ListOrdered, Merge, Pencil, Undo2, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Fold } from '@/components/fold';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { links } from '../../app/navigation.ts';
import { AiMark, TrendBadge } from './badges.tsx';
import {
  CHANNEL_LABEL,
  formatDay,
  formatEur,
  PLAN_LABEL,
  plural,
  SIGNAL_LABEL,
  STATUS_LABEL,
  URGENCY_LABEL,
} from './labels.ts';
import { WeeklyChart } from './weekly-bars.tsx';

function Figure({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border p-2.5">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-base font-semibold tabular-nums">{value}</div>
      {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

const NEW_NEED = '__nouveau__';

/** The detail panel of a need. */
export function NeedDetailPanel({
  need,
  needs,
  workspace,
  onPatch,
  onMerge,
  busy,
}: {
  need: NeedDetailData;
  needs: readonly NeedDetailData[];
  workspace: Workspace | undefined;
  onPatch: (change: NeedPatch) => void;
  onMerge: (intoId: string) => void;
  busy: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(need.label);
  const [description, setDescription] = useState(need.description);
  const [mergeTarget, setMergeTarget] = useState<string>('');
  const s = need.stats;
  const accounts = (workspace?.accounts ?? []).filter((a) => s.accountIds.includes(a.id));
  accounts.sort((a, b) => b.arrEUR - a.arrEUR);
  const prospects = (workspace?.prospects ?? []).filter((p) => s.prospectIds.includes(p.id));
  const accountName = new Map((workspace?.accounts ?? []).map((a) => [a.id, a.name]));
  const prospectName = new Map((workspace?.prospects ?? []).map((p) => [p.id, p.name]));
  const backlogItem = workspace?.backlog.find((b) => b.id === need.backlogId);
  const others = needs.filter(
    (n) => n.id !== need.id && (n.status === 'proposed' || n.status === 'accepted'),
  );
  const merged = need.status === 'merged';
  const signals = (['churn_risk', 'sales_blocker', 'quantified'] as const).filter(
    (k) => s.signalCounts[k] > 0,
  );
  // The item it is ranked under in « Priorisation » (same rule as the scoring engine).
  const active =
    (need.status === 'proposed' || need.status === 'accepted') && s.feedbackIds.length > 0;
  const rankedAs = active && workspace ? itemIdOfNeed(need, workspace) : null;
  const inProgress =
    active && rankedAs === null && backlogItem?.status === 'in_progress' ? backlogItem : null;

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <SheetHeader className="border-b">
        {editing ? (
          <div className="space-y-2 pr-8">
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              aria-label="Nom du besoin"
            />
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              aria-label="Description du besoin"
              rows={3}
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => {
                  onPatch({ label: label.trim(), description: description.trim() });
                  setEditing(false);
                }}
                disabled={busy || label.trim() === '' || description.trim() === ''}
              >
                <Check aria-hidden />
                Enregistrer
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Annuler
              </Button>
            </div>
          </div>
        ) : (
          <>
            <SheetTitle className="pr-8">{need.label}</SheetTitle>
            <SheetDescription>{need.description}</SheetDescription>
          </>
        )}
        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
          <span>{need.id}</span>
          <Badge variant={need.status === 'accepted' ? 'secondary' : 'outline'}>
            {STATUS_LABEL[need.status]}
          </Badge>
          {merged && need.mergedInto ? (
            <Link
              className="text-primary hover:underline"
              to={`/besoins?besoin=${need.mergedInto}`}
            >
              → {need.mergedInto}
            </Link>
          ) : null}
          <AiMark>Regroupement proposé par l’IA</AiMark>
        </div>
      </SheetHeader>

      <div className="space-y-6 p-4">
        {!merged && s.feedbackIds.length === 0 ? (
          <p
            className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm"
            data-testid="need-empty"
          >
            <span className="font-medium">Sans preuve.</span> Une nouvelle analyse a retiré toutes
            ses demandes : il ne compte plus dans la priorisation. Rejetez-le, ou gardez-le en
            attendant un nouveau retour.
          </p>
        ) : null}
        {rankedAs ? (
          <Button size="sm" variant="outline" asChild>
            <Link to={links.item(rankedAs)} data-testid="need-item-link">
              <ListOrdered aria-hidden />
              Son rang dans la priorisation ({rankedAs})
            </Link>
          </Button>
        ) : inProgress ? (
          <p className="text-sm text-muted-foreground">
            Hors du classement : son item {inProgress.id} est déjà en cours de réalisation.
          </p>
        ) : null}
        {!merged ? (
          <div className="flex flex-wrap gap-2">
            {need.status !== 'accepted' ? (
              <Button size="sm" onClick={() => onPatch({ status: 'accepted' })} disabled={busy}>
                <Check aria-hidden />
                Accepter
              </Button>
            ) : null}
            {need.status !== 'rejected' ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onPatch({ status: 'rejected' })}
                disabled={busy}
              >
                <X aria-hidden />
                Rejeter
              </Button>
            ) : null}
            {need.status !== 'proposed' ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onPatch({ status: 'proposed' })}
                disabled={busy}
              >
                <Undo2 aria-hidden />
                Remettre à traiter
              </Button>
            ) : null}
            {!editing ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setLabel(need.label);
                  setDescription(need.description);
                  setEditing(true);
                }}
              >
                <Pencil aria-hidden />
                Renommer
              </Button>
            ) : null}
          </div>
        ) : null}

        <section className="space-y-2">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Chiffres
          </h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Figure
              label="Retours"
              value={String(s.feedbackIds.length)}
              hint={`${plural(s.channels.length, 'canal', 'canaux')}`}
            />
            <Figure
              label="Comptes distincts"
              value={String(s.accountIds.length)}
              hint={(['enterprise', 'business', 'pro', 'free'] as const)
                .filter((p) => s.planCounts[p] > 0)
                .map((p) => `${s.planCounts[p]} ${PLAN_LABEL[p]}`)
                .join(' · ')}
            />
            <Figure
              label="ARR des comptes"
              value={formatEur(s.arrEUR)}
              hint={plural(s.seats, 'siège')}
            />
            {s.prospectIds.length > 0 ? (
              <Figure
                label="ARR potentiel"
                value={formatEur(s.potentialArrEUR)}
                hint={plural(s.prospectIds.length, 'prospect')}
              />
            ) : null}
            <Figure
              label="Premier retour"
              value={formatDay(s.firstSeenAt)}
              hint={`dernier le ${formatDay(s.lastSeenAt)}`}
            />
            <Figure
              label="Urgence la plus haute"
              value={s.maxUrgency ? URGENCY_LABEL[s.maxUrgency] : '—'}
              hint={
                signals
                  .map((k) => `${SIGNAL_LABEL[k].toLowerCase()} : ${s.signalCounts[k]}`)
                  .join(' · ') || undefined
              }
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Calculés par le code à partir des retours et des comptes, jamais par le modèle.
          </p>
        </section>

        <section className="space-y-2">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Tendance
            </h3>
            <TrendBadge trend={s.trend} explanation={s.trendExplanation} />
          </div>
          <p className="text-sm">{s.trendExplanation}</p>
          <Fold summary="La série, semaine par semaine">
            <WeeklyChart weekly={s.weekly} />
          </Fold>
        </section>

        <Fold
          size="sm"
          summary={`Backlog : ${backlogItem ? `${backlogItem.id} · ${backlogItem.title}` : 'nouveau besoin, pas dans le backlog'}`}
        >
          <Select
            value={need.backlogId ?? NEW_NEED}
            onValueChange={(v) => onPatch({ backlogId: v === NEW_NEED ? null : v })}
            disabled={busy || merged}
          >
            <SelectTrigger className="w-full" aria-label="Rattachement au backlog">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NEW_NEED}>Nouveau besoin (pas dans le backlog)</SelectItem>
              {(workspace?.backlog ?? [])
                .filter((b) => b.status !== 'done')
                .map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.id} · {b.title}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          {backlogItem ? (
            <p className="text-xs text-muted-foreground">
              {backlogItem.status === 'in_progress'
                ? 'En cours'
                : backlogItem.status === 'ready'
                  ? 'Prêt'
                  : 'Idée'}
              {backlogItem.storyPoints
                ? ` · ${plural(backlogItem.storyPoints, 'point')}`
                : ' · non estimé'}
              {backlogItem.description ? ` · ${backlogItem.description}` : ''}
            </p>
          ) : null}
          {need.backlogRationale ? (
            <p className="text-sm text-muted-foreground">{need.backlogRationale}</p>
          ) : null}
        </Fold>

        {accounts.length + prospects.length > 0 ? (
          <Fold
            size="sm"
            summary={`Comptes et prospects : ${[
              accounts.length > 0 ? plural(accounts.length, 'compte') : null,
              prospects.length > 0 ? plural(prospects.length, 'prospect') : null,
            ]
              .filter(Boolean)
              .join(', ')}`}
          >
            <ul className="divide-y rounded-lg border text-sm">
              {accounts.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2 px-3 py-1.5">
                  <span>
                    {a.name} <Badge variant="secondary">{PLAN_LABEL[a.plan]}</Badge>
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {formatEur(a.arrEUR)} · renouvellement {formatDay(`${a.renewalDate}T12:00:00Z`)}
                  </span>
                </li>
              ))}
              {prospects.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-1.5">
                  <span>
                    {p.name} <Badge variant="outline">prospect</Badge>
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {formatEur(p.potentialArrEUR)} potentiels · {p.stage}
                  </span>
                </li>
              ))}
            </ul>
          </Fold>
        ) : null}

        <Fold
          size="sm"
          summary={`Les preuves : ${plural(need.evidence.length, 'citation')} de ${plural(s.feedbackIds.length, 'retour')}`}
        >
          <ul className="space-y-2">
            {[...need.evidence].reverse().map((e) => (
              <li key={e.requestId} className="rounded-lg border p-3 text-sm">
                <Link
                  to={`/feedbacks?fb=${e.feedbackId}`}
                  className="block space-y-1 hover:bg-muted/40"
                  aria-label={`Voir le retour ${e.feedbackId}`}
                >
                  <blockquote className="border-l-2 border-amber-300 pl-2">
                    « {e.quoteDisplay} »
                  </blockquote>
                  <p className="text-xs text-muted-foreground">
                    {CHANNEL_LABEL[e.channel]} · {formatDay(e.receivedAt)} ·{' '}
                    {e.accountId
                      ? (accountName.get(e.accountId) ?? e.accountId)
                      : e.prospectId
                        ? (prospectName.get(e.prospectId) ?? e.prospectId)
                        : 'sans compte'}{' '}
                    · {e.feedbackId}
                  </p>
                </Link>
                {e.rationale ? (
                  <p className="mt-1 text-xs text-muted-foreground">Rattaché : {e.rationale}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </Fold>

        {!merged && others.length > 0 ? (
          <Fold size="sm" summary="Fusionner dans un autre besoin">
            <div className="flex flex-wrap gap-2">
              <Select value={mergeTarget} onValueChange={setMergeTarget}>
                <SelectTrigger className="w-full sm:w-80" aria-label="Besoin dans lequel fusionner">
                  <SelectValue placeholder="Fusionner dans le besoin…" />
                </SelectTrigger>
                <SelectContent>
                  {others.map((n) => (
                    <SelectItem key={n.id} value={n.id}>
                      {n.id} · {n.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                variant="outline"
                disabled={busy || mergeTarget === ''}
                onClick={() => onMerge(mergeTarget)}
              >
                <Merge aria-hidden />
                Fusionner
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Les preuves passent dans l’autre besoin ; celui-ci reste visible parmi les fusionnés.
            </p>
          </Fold>
        ) : null}
      </div>
    </div>
  );
}

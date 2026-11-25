/**
 * The detail of an item, in two levels. First its verdict in three lines, written by code
 * (`src/core/scoring/verdict.ts`): its rank, what carries it, what would move it; and the way to
 * its story. Then, folded and one click away: why it has its rank (formula, computed facts), the
 * model's opinion (its reasons, what would change its mind), the thresholds computed by code and
 * the divergences, its inputs with their provenance (each one can be corrected by the PO, with a
 * note; open when the PO corrected one), and its evidence.
 */

import type { EvidenceRef } from '@popilot/core/common.ts';
import {
  type Framework,
  type InputKey,
  type InputOrigin,
  MOSCOW,
  type PriorityItem,
  RICE_CONFIDENCES,
  RICE_IMPACTS,
} from '@popilot/core/prioritization.ts';
import { explainRank } from '@popilot/core/scoring/explain.ts';
import {
  dec1,
  IMPACT_LABEL,
  MOSCOW_LABEL,
  ordinal,
  percent,
  plural,
  ruleText,
} from '@popilot/core/scoring/format.ts';
import { itemVerdict } from '@popilot/core/scoring/verdict.ts';
import {
  BookText,
  Link2,
  Loader2,
  Pencil,
  PenLine,
  RotateCcw,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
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
import { formatUsd, modelName } from '@/lib/format';
import { cn } from '@/lib/utils';
import { DetailSheet } from '../../app/detail-sheet.tsx';
import { links } from '../../app/navigation.ts';
import { MoscowBadge, OriginBadge, TrendBadge } from './bits.tsx';
import { useClearOverride, useOverride, useScoreItem } from './hooks.ts';
import { CHANNEL_LABEL, PLAN_LABEL, shortDateTime, shortDay } from './labels.ts';
import type { Board } from './use-board.ts';

const FRAMEWORK_LABEL: Record<Framework, string> = {
  weighted: 'Score pondéré',
  rice: 'RICE',
  moscow: 'MoSCoW',
};

function EvidenceChips({ refs }: { refs: EvidenceRef[] }) {
  if (refs.length === 0) return null;
  return (
    <span className="ml-1 inline-flex flex-wrap gap-1 align-middle">
      {refs.slice(0, 6).map((r) => (
        <Link
          key={r.feedbackId}
          to={links.feedback(r.feedbackId)}
          className="rounded border px-1 font-mono text-[11px] text-primary hover:bg-primary/10"
          title={r.quote ? `« ${r.quote} »` : 'Voir le feedback'}
        >
          {r.feedbackId}
        </Link>
      ))}
      {refs.length > 6 ? (
        <span className="text-[11px] text-muted-foreground">+{refs.length - 6}</span>
      ) : null}
    </span>
  );
}

/** Options of an input editor. */
type Editor =
  | { kind: 'number'; min: number; step: number }
  | { kind: 'select'; options: Array<[string, string]> };

const EDITORS: Record<Exclude<InputKey, 'alignment'>, Editor> = {
  reach: { kind: 'number', min: 0, step: 1 },
  impact: {
    kind: 'select',
    options: RICE_IMPACTS.map((v) => [
      String(v),
      `${String(v).replace('.', ',')} · ${IMPACT_LABEL[v]}`,
    ]),
  },
  confidence: { kind: 'select', options: RICE_CONFIDENCES.map((v) => [String(v), percent(v)]) },
  effort: { kind: 'number', min: 1, step: 1 },
  moscow: { kind: 'select', options: MOSCOW.map((m) => [m, MOSCOW_LABEL[m]]) },
};
const ALIGN_EDITOR: Editor = {
  kind: 'select',
  options: [
    ['0', '0 · aucun lien'],
    ['1', '1 · lien indirect'],
    ['2', '2 · contribue nettement'],
    ['3', '3 · décisif'],
  ],
};

/** One input of the frameworks, with its provenance and its editor. */
function InputCard({
  item,
  label,
  input,
  objectiveId = null,
  value,
  shown,
  origin,
  rationale,
  proposed,
  evidence = [],
  extra,
}: {
  item: PriorityItem;
  label: string;
  input: InputKey;
  objectiveId?: string | null;
  value: number | string | null;
  shown: string;
  origin: InputOrigin;
  rationale: string;
  proposed: string | null;
  evidence?: EvidenceRef[];
  extra?: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value === null ? '' : String(value));
  const [note, setNote] = useState('');
  const override = useOverride();
  const clear = useClearOverride();
  const editor = input === 'alignment' ? ALIGN_EDITOR : EDITORS[input];
  const save = () => {
    const parsed = input === 'moscow' ? draft : Number(draft);
    if (input !== 'moscow' && !Number.isFinite(parsed as number)) return;
    override.mutate(
      { itemId: item.id, request: { input, objectiveId, value: parsed as never, note } },
      {
        onSuccess: () => {
          setEditing(false);
          setNote('');
          toast.success(`${label} corrigé : le classement est recalculé.`);
        },
        onError: (error) => toast.error(error.message),
      },
    );
  };
  return (
    <div className="space-y-1.5 rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-medium text-muted-foreground">{label}</div>
        <OriginBadge origin={origin} />
      </div>
      <div className="text-base font-semibold">{shown}</div>
      {extra}
      <p className="text-xs leading-relaxed text-muted-foreground">
        {rationale}
        <EvidenceChips refs={evidence} />
      </p>
      {origin === 'po' && proposed !== null ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">Proposé : {proposed}</span>
          <Button
            size="xs"
            variant="ghost"
            onClick={() =>
              clear.mutate(
                { itemId: item.id, input, objectiveId },
                {
                  onSuccess: () => toast.success('Retour à la proposition.'),
                  onError: (e) => toast.error(e.message),
                },
              )
            }
            disabled={clear.isPending}
          >
            <Undo2 aria-hidden />
            Revenir à la proposition
          </Button>
        </div>
      ) : null}
      {editing ? (
        <form
          className="space-y-2 pt-1"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          {editor.kind === 'number' ? (
            <Input
              type="number"
              min={editor.min}
              step={editor.step}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              aria-label={label}
            />
          ) : (
            <Select value={draft} onValueChange={setDraft}>
              <SelectTrigger className="w-full" aria-label={label}>
                <SelectValue placeholder="Choisir" />
              </SelectTrigger>
              <SelectContent>
                {editor.options.map(([v, text]) => (
                  <SelectItem key={v} value={v}>
                    {text}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Pourquoi ce changement ? (obligatoire, gardé avec la valeur)"
            rows={2}
            aria-label="Note du PO"
          />
          <div className="flex gap-2">
            <Button
              type="submit"
              size="sm"
              disabled={override.isPending || note.trim().length === 0 || draft === ''}
            >
              Enregistrer
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
              Annuler
            </Button>
          </div>
        </form>
      ) : (
        <Button size="xs" variant="outline" onClick={() => setEditing(true)}>
          <Pencil aria-hidden />
          Corriger
        </Button>
      )}
    </div>
  );
}

function Inputs({ item, board }: { item: PriorityItem; board: Board }) {
  const { reach, impact, confidence, effort } = item.rice;
  const impactText = (v: number | null) =>
    v === null ? 'à proposer' : `${String(v).replace('.', ',')} · ${IMPACT_LABEL[v as 3]}`;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <InputCard
        item={item}
        label="Portée (comptes sur 90 jours)"
        input="reach"
        value={reach.value}
        shown={`${plural(reach.value, 'compte')} · ${plural(item.rice.reachUsers, 'utilisateur')}`}
        origin={reach.origin}
        rationale={reach.rationale}
        proposed={reach.proposed === null ? null : plural(reach.proposed, 'compte')}
      />
      <InputCard
        item={item}
        label="Impact (échelle d’Intercom)"
        input="impact"
        value={impact.value}
        shown={impactText(impact.value)}
        origin={impact.origin}
        rationale={impact.rationale}
        proposed={impact.proposed === null ? null : impactText(impact.proposed)}
        evidence={impact.evidence}
      />
      <InputCard
        item={item}
        label="Confiance (règle écrite)"
        input="confidence"
        value={confidence.value}
        shown={percent(confidence.value)}
        origin={confidence.origin}
        rationale={
          confidence.origin === 'po'
            ? confidence.rationale
            : 'Quatre critères : 4 remplis → 100 %, 3 → 80 %, sinon 50 %.'
        }
        proposed={confidence.proposed === null ? null : percent(confidence.proposed)}
        extra={
          <ul className="space-y-0.5 text-xs">
            {item.confidenceRule.map((c) => (
              <li key={c.criterion} className={c.ok ? 'text-foreground' : 'text-muted-foreground'}>
                {c.ok ? '✓' : '✗'} {c.detail}
              </li>
            ))}
          </ul>
        }
      />
      <InputCard
        item={item}
        label="Effort"
        input="effort"
        value={effort.value}
        shown={
          effort.value === null
            ? 'à estimer'
            : `${plural(effort.value, 'point')} · ${dec1(effort.weeks ?? 0)} sem. d’équipe`
        }
        origin={effort.origin}
        rationale={effort.rationale}
        proposed={effort.proposed === null ? null : plural(effort.proposed, 'point')}
        extra={
          effort.anchors.length > 0 ? (
            <div className="flex flex-wrap gap-1 text-xs">
              {effort.anchors.map((a) => (
                <Badge key={a.backlogId} variant="outline">
                  {a.comparison === 'smaller'
                    ? 'plus petit que'
                    : a.comparison === 'larger'
                      ? 'plus gros que'
                      : 'comparable à'}{' '}
                  {a.backlogId} ({a.points})
                </Badge>
              ))}
            </div>
          ) : null
        }
      />
      <InputCard
        item={item}
        label="MoSCoW (cycle en cours)"
        input="moscow"
        value={item.moscow.category}
        shown={
          item.moscow.category === null
            ? 'à classer'
            : `${MOSCOW_LABEL[item.moscow.category]} · ${ruleText(item.moscow.rule)}`
        }
        origin={item.moscow.origin}
        rationale={item.moscow.rationale}
        proposed={item.moscow.proposed === null ? null : MOSCOW_LABEL[item.moscow.proposed]}
        evidence={item.moscow.evidence}
      />
      {board.view.objectives.map((o) => {
        const a = item.alignment.find((x) => x.objectiveId === o.id);
        return (
          <InputCard
            key={o.id}
            item={item}
            label={`Alignement ${o.id} · ${o.label}`}
            input="alignment"
            objectiveId={o.id}
            value={a?.score ?? null}
            shown={a ? `${a.score} / 3` : 'à proposer'}
            origin={a?.origin ?? 'pending'}
            rationale={a?.rationale ?? 'Proposé par l’IA à la demande (« Scorer »).'}
            proposed={
              a?.proposed === null || a?.proposed === undefined ? null : `${a.proposed} / 3`
            }
          />
        );
      })}
    </div>
  );
}

function Evidence({ item }: { item: PriorityItem }) {
  const [all, setAll] = useState(false);
  const list = all ? item.facts.evidence : item.facts.evidence.slice(0, 6);
  if (item.facts.evidence.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        Aucun retour client : l’item vient du backlog seul (dette, activation…).
      </p>
    );
  return (
    <div className="space-y-2">
      {list.map((e) => (
        <div
          key={e.feedbackId}
          className={cn('space-y-1 rounded-lg border p-3 text-sm', !e.inWindow && 'opacity-60')}
        >
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Link
              to={links.feedback(e.feedbackId)}
              className="font-mono text-primary hover:underline"
            >
              {e.feedbackId}
            </Link>
            <span>{shortDay(e.receivedAt)}</span>
            <span>· {CHANNEL_LABEL[e.channel]}</span>
            <span>· {e.orgLabel}</span>
            {e.plan ? <Badge variant="outline">{PLAN_LABEL[e.plan]}</Badge> : null}
            {e.urgency === 'critical' ? (
              <Badge variant="destructive">urgence critique</Badge>
            ) : null}
            {e.signals.includes('churn_risk') ? (
              <Badge variant="destructive">risque de départ</Badge>
            ) : null}
            {e.signals.includes('sales_blocker') ? (
              <Badge variant="outline">vente bloquée</Badge>
            ) : null}
            {e.signals.includes('injection') ? (
              <Badge variant="outline" className="border-amber-500/50 text-amber-700">
                injection repérée : consigne ignorée
              </Badge>
            ) : null}
          </div>
          {e.quotes.length > 0 ? (
            e.quotes.map((q) => (
              <blockquote key={q} className="border-l-2 pl-2 italic">
                « {q} »
              </blockquote>
            ))
          ) : (
            <p className="text-xs text-muted-foreground">Pas de citation extraite.</p>
          )}
        </div>
      ))}
      {item.facts.evidence.length > 6 ? (
        <Button size="sm" variant="ghost" onClick={() => setAll(!all)}>
          {all ? 'Réduire' : `Voir les ${item.facts.evidence.length} retours`}
        </Button>
      ) : null}
    </div>
  );
}

/** True when the PO corrected one of the item's inputs (the inputs then stay in sight). */
function correctedByPo(item: PriorityItem): boolean {
  return (
    [item.rice.reach, item.rice.impact, item.rice.confidence, item.rice.effort].some(
      (i) => i.origin === 'po',
    ) ||
    item.moscow.origin === 'po' ||
    item.alignment.some((a) => a.origin === 'po')
  );
}

export function ItemSheet({
  board,
  itemId,
  framework: initial,
  onClose,
}: {
  board: Board;
  itemId: string | null;
  framework: Framework;
  onClose: () => void;
}) {
  const item = itemId ? board.item(itemId) : undefined;
  const [framework, setFramework] = useState<Framework>(initial);
  const score = useScoreItem();
  if (!item) return null;
  const explanation = explainRank(item, framework, board.explainContext);
  const weightsLabel = board.view.presets.find((p) => p.id === board.presetId)?.label ?? null;
  const verdict = itemVerdict(item, framework, board.explainContext, weightsLabel);
  const corrected = correctedByPo(item);
  const ranks = {
    weighted: board.rankings.weighted.rank.get(item.id),
    rice: board.rankings.rice.rank.get(item.id),
    moscow: board.rankings.moscow.rank.get(item.id),
  };
  const rescore = () =>
    score.mutate(item.id, {
      onSuccess: (r) =>
        toast.success(
          `Proposition de l’IA reçue (${formatUsd(r.ai[0]?.costUsd ?? 0)}${r.ai[0]?.replayed ? ', rejouée' : ''}).`,
        ),
      onError: (error) => toast.error(error.message),
    });
  return (
    <DetailSheet
      open
      onClose={onClose}
      className="w-full overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
      testId="item-sheet"
    >
      <SheetHeader className="space-y-1.5 border-b">
        <SheetTitle className="pr-6 text-lg leading-snug">{item.title}</SheetTitle>
        <SheetDescription asChild>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <Badge variant="outline">
              {item.backlogId
                ? `${item.backlogId} · ${item.backlog?.status === 'ready' ? 'prêt' : 'idée'}`
                : 'Nouveau besoin'}
            </Badge>
            <Badge variant="outline">{item.area}</Badge>
            <MoscowBadge category={item.moscow.category} origin={item.moscow.origin} />
            <TrendBadge item={item} />
            {item.needs.map((n) => (
              <Link
                key={n.id}
                to={links.need(n.id)}
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                <Link2 className="size-3" aria-hidden />
                {n.label}
              </Link>
            ))}
          </div>
        </SheetDescription>
      </SheetHeader>
      <div className="space-y-5 px-4 pb-8">
        <fieldset className="grid grid-cols-3 gap-2">
          <legend className="sr-only">Rang selon le cadre</legend>
          {(['weighted', 'rice', 'moscow'] as Framework[]).map((f) => (
            <button
              type="button"
              key={f}
              onClick={() => setFramework(f)}
              aria-pressed={framework === f}
              className={cn(
                'rounded-lg border p-2.5 text-left transition-colors',
                framework === f ? 'border-primary bg-primary/5' : 'hover:bg-muted/50',
              )}
            >
              <div className="text-xs text-muted-foreground">{FRAMEWORK_LABEL[f]}</div>
              <div className="text-xl font-semibold tabular-nums">
                {ranks[f] ? ordinal(ranks[f]) : '—'}
              </div>
            </button>
          ))}
        </fieldset>

        <section
          aria-label="Le verdict"
          className="space-y-1.5 rounded-lg border bg-muted/30 p-3 text-sm leading-relaxed"
          data-testid="item-verdict"
        >
          <p className="font-medium">{verdict.rank}</p>
          <p>
            {verdict.carriedBy}
            {framework === 'moscow' && item.moscow.origin === 'model' ? (
              <Badge variant="secondary" className="ml-1.5 align-middle text-primary">
                <Sparkles aria-hidden />
                Proposé par l’IA
              </Badge>
            ) : null}
          </p>
          <p className="text-muted-foreground">{verdict.wouldMove}</p>
        </section>

        <div className="flex flex-wrap items-center gap-2">
          {item.rice.effort.origin === 'story' && item.rice.effort.ref ? (
            <Button size="sm" variant="outline" asChild>
              <Link to={links.story(item.rice.effort.ref.split(', ')[0] ?? '')}>
                <BookText aria-hidden />
                Voir la story {item.rice.effort.ref}
              </Link>
            </Button>
          ) : null}
          <Button size="sm" variant="outline" asChild>
            <Link to={links.writeStory(item.id)} data-testid="write-story-link">
              <PenLine aria-hidden />
              {item.rice.effort.origin === 'story' ? 'Rédiger à nouveau' : 'Rédiger la story'}
            </Link>
          </Button>
        </div>

        <div className="space-y-4 border-t pt-4">
          <Fold
            size="sm"
            summary={`Pourquoi ce rang (${FRAMEWORK_LABEL[framework]}) : la formule et les faits`}
          >
            <p className="rounded-md bg-muted/50 p-2.5 font-mono text-xs leading-relaxed">
              {explanation.formula}
            </p>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {explanation.facts.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </Fold>

          {item.reasons.length > 0 || item.wouldChangeIf.length > 0 ? (
            <Fold
              size="sm"
              summary={
                <span className="flex flex-wrap items-center gap-2">
                  L’avis de l’IA : ses raisons, ce qui le ferait changer d’avis
                  <Badge variant="secondary" className="text-primary">
                    <Sparkles aria-hidden />
                    Généré par l’IA, à valider
                  </Badge>
                </span>
              }
            >
              <ol className="list-decimal space-y-1.5 pl-5 text-sm">
                {item.reasons.map((r) => (
                  <li key={r.text}>
                    {r.text}
                    <EvidenceChips refs={r.evidence} />
                  </li>
                ))}
              </ol>
              {item.wouldChangeIf.length > 0 ? (
                <div className="text-sm">
                  <div className="font-medium">Ce qui me ferait changer d’avis</div>
                  <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                    {item.wouldChangeIf.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </Fold>
          ) : null}

          <Fold
            size="sm"
            summary="Les seuils qui le feraient bouger, et les divergences (calculés)"
          >
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {explanation.sensitivity.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
            {explanation.divergences.length > 0 ? (
              <div className="space-y-1.5">
                {explanation.divergences.map((d) => (
                  <p
                    key={d.pair}
                    className="rounded-md border border-amber-500/30 bg-amber-500/5 p-2.5 text-sm"
                  >
                    {d.text}
                  </p>
                ))}
              </div>
            ) : null}
          </Fold>

          <Fold
            size="sm"
            open={corrected}
            summary={`Les entrées, et d’où elles viennent${corrected ? ' (vous en avez corrigé)' : ''}`}
          >
            <Inputs item={item} board={board} />
          </Fold>

          <Fold size="sm" summary={`Les preuves : ${plural(item.facts.evidence.length, 'retour')}`}>
            <Evidence item={item} />
          </Fold>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-xs text-muted-foreground">
          <span>
            {item.proposal
              ? `Proposition de ${modelName(item.proposal.model)} du ${shortDateTime(item.proposal.at)} · ${formatUsd(item.proposal.costUsd)}${item.proposal.replayed ? ' · rejouée' : ''}${item.proposal.newEvidenceIds.length ? ` · ${plural(item.proposal.newEvidenceIds.length, 'nouveau retour', 'nouveaux retours')} depuis` : ''}`
              : 'Pas encore de proposition de l’IA.'}
          </span>
          <Button
            size="sm"
            variant={item.proposal ? 'outline' : 'default'}
            onClick={rescore}
            disabled={score.isPending}
          >
            {score.isPending ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : item.proposal ? (
              <RotateCcw aria-hidden />
            ) : (
              <Sparkles aria-hidden />
            )}
            {score.isPending
              ? 'L’IA réfléchit (15 s environ)…'
              : item.proposal
                ? 'Rescorer'
                : 'Scorer'}
          </Button>
        </div>
      </div>
    </DetailSheet>
  );
}

/**
 * The side of a story: its estimate (anchors, team time, the PO's override), its split, INVEST
 * letter by letter (who judged each), the Definition of Ready, the automatic checks, the review
 * and what the revision did with it, and the exports.
 */

import { STORY_POINTS } from '@popilot/core/common.ts';
import { plural } from '@popilot/core/scoring/format.ts';
import { SECTION_LABELS } from '@popilot/core/stories/assemble.ts';
import { INVEST_LABELS, isReady } from '@popilot/core/stories/assess.ts';
import {
  COMPARISON_LABELS,
  CONFIDENCE_LABELS,
  describeTeamTime,
  SPLIT_PATTERN_LABELS,
  type SplitTotal,
  splitTotal,
} from '@popilot/core/stories/estimation.ts';
import {
  type ExportContext,
  exportFileName,
  storiesToJiraCsv,
  storyToFeature,
  storyToJson,
  storyToMarkdown,
} from '@popilot/core/stories/export.ts';
import type { StoryCheck } from '@popilot/core/stories/validators.ts';
import type { UserStory } from '@popilot/core/story.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import {
  Check,
  ClipboardCopy,
  Download,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  History,
  Scissors,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatDuration, formatUsd, modelName } from '@/lib/format';
import { CRITERION_LABELS, SEVERITY_LABELS, STEP_NAMES } from './labels.ts';

/** The sum of the split's slices, and why to estimate again when it is not the estimate. */
function SplitGap({ total, testId }: { total: SplitTotal; testId: string }) {
  if (!total.gap) return null;
  return (
    <p
      data-testid={testId}
      className="flex gap-1.5 rounded-md bg-amber-50 p-2 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      {total.gap}
    </p>
  );
}

function Ok({ ok }: { ok: boolean }) {
  return ok ? (
    <Check className="size-4 shrink-0 text-emerald-600" aria-label="ok" />
  ) : (
    <TriangleAlert className="size-4 shrink-0 text-amber-600" aria-label="alerte" />
  );
}

/** The estimate, its anchors, and the PO's override. */
export function EstimationCard({
  story,
  workspace,
  saving,
  onSetPoints,
}: {
  story: UserStory;
  workspace: Workspace;
  saving: boolean;
  onSetPoints: (points: (typeof STORY_POINTS)[number]) => void;
}) {
  const e = story.estimation;
  const [points, setPoints] = useState<string>(String(e.points));
  const backlog = workspace.backlog.find((b) => b.id === story.backlogId);
  const split = splitTotal(story);
  const title = (id: string) => workspace.backlog.find((b) => b.id === id)?.title ?? id;
  return (
    <Card data-testid="estimation">
      <CardHeader>
        <CardTitle>Estimation</CardTitle>
        <CardDescription>Par comparaison aux stories livrées par l’équipe.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-heading text-3xl font-semibold tabular-nums">{e.points}</span>
          <span>points</span>
          <Badge variant="outline">confiance {CONFIDENCE_LABELS[e.confidence]}</Badge>
          {e.origin === 'po' ? (
            <Badge>
              fixée par le PO{e.proposedPoints ? ` (proposé : ${e.proposedPoints})` : ''}
            </Badge>
          ) : null}
        </div>
        <p className="text-muted-foreground">{describeTeamTime(e.points, workspace.team)}</p>
        {split ? (
          <p data-testid="estimation-split-sum">
            Tranches du découpage : <span className="tabular-nums">{split.sum}</span>
          </p>
        ) : null}
        {split ? <SplitGap total={split} testId="estimation-split-gap" /> : null}
        {backlog?.storyPoints ? (
          <p className="text-muted-foreground">
            Estimation du backlog ({backlog.id}) : {plural(backlog.storyPoints, 'point')}.
          </p>
        ) : null}
        {e.rationale ? <p>{e.rationale}</p> : null}
        {e.anchors.length > 0 ? (
          <ul className="space-y-2">
            {e.anchors.map((a) => (
              <li key={a.backlogId} className="rounded-lg border p-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary" className="font-mono">
                    {a.backlogId} · {plural(a.points, 'pt')}
                  </Badge>
                  <span className="font-medium">{COMPARISON_LABELS[a.comparison]}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{title(a.backlogId)}</p>
                <p className="mt-1">{a.rationale}</p>
              </li>
            ))}
          </ul>
        ) : null}
        {e.complexityFactors.length > 0 ? (
          <p className="text-muted-foreground">Complexité : {e.complexityFactors.join(' ; ')}.</p>
        ) : null}
        {story.status !== 'sketch' ? (
          <div className="flex items-center gap-2 border-t pt-3">
            <span className="text-muted-foreground">Votre estimation :</span>
            <Select value={points} onValueChange={setPoints}>
              <SelectTrigger size="sm" className="w-20" aria-label="Points">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STORY_POINTS.map((p) => (
                  <SelectItem key={p} value={String(p)}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="sm"
              variant="outline"
              disabled={saving || Number(points) === e.points}
              onClick={() => onSetPoints(Number(points) as (typeof STORY_POINTS)[number])}
            >
              Fixer
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** The split proposal, and « Créer les stories découpées ». */
export function SplitCard({
  story,
  creating,
  onCreate,
}: {
  story: UserStory;
  creating: boolean;
  onCreate: () => void;
}) {
  const split = story.split;
  if (!split) return null;
  const total = splitTotal(story);
  const pattern = SPLIT_PATTERN_LABELS[split.pattern];
  const created = split.createdStoryIds;
  return (
    <Card data-testid="split">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Scissors className="size-4" aria-hidden />
          Découpage proposé
        </CardTitle>
        <CardDescription>
          Motif SPIDR : <span className="font-medium text-foreground">{pattern.label}</span>,{' '}
          {pattern.hint}.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p>{split.reason}</p>
        <ol className="space-y-2">
          {split.stories.map((s, i) => (
            <li key={s.title} className="rounded-lg border p-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">
                  {i + 1}. {s.title}
                </span>
                <Badge variant="secondary" className="tabular-nums">
                  {plural(s.points, 'pt')}
                </Badge>
              </div>
              <p className="mt-1 text-muted-foreground">{s.scope}</p>
              {created[i] ? (
                <Link
                  to={`/stories?story=${created[i]}`}
                  className="mt-1 inline-block font-mono text-xs hover:underline"
                >
                  {created[i]}
                </Link>
              ) : null}
            </li>
          ))}
        </ol>
        {total ? (
          <p
            data-testid="split-sum"
            className={total.gap ? 'text-amber-900 dark:text-amber-200' : 'text-muted-foreground'}
          >
            Total des tranches : <span className="tabular-nums">{total.sum}</span>, pour une
            estimation de {plural(total.estimate, 'point')}.
          </p>
        ) : null}
        {created.length === 0 ? (
          <Button
            size="sm"
            variant="outline"
            disabled={creating || story.status === 'sketch'}
            onClick={onCreate}
          >
            <Scissors aria-hidden />
            Créer les stories découpées
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** INVEST, letter by letter. */
export function InvestCard({ story }: { story: UserStory }) {
  const reviewedOlder =
    story.generation.review !== null && story.generation.review.version < story.version;
  return (
    <Card data-testid="invest">
      <CardHeader>
        <CardTitle>INVEST</CardTitle>
        <CardDescription>
          S et T : contrôles du code. I, N, V et E : jugement de la relecture IA
          {reviewedOlder ? ` (faite sur la version ${story.generation.review?.version})` : ''}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2 text-sm">
          {story.invest.map((c) => {
            const l = INVEST_LABELS[c.criterion];
            return (
              <li key={c.criterion} className="flex gap-2">
                <span
                  className={`flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold ${c.ok ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}
                  aria-hidden
                >
                  {l.letter}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium">{l.label}</span>
                    <span className="sr-only">{c.ok ? 'respecté' : 'alerte'}</span>
                    <Badge variant="outline" className="text-[0.65rem]">
                      {c.source === 'code' ? 'code' : 'relecture IA'}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">{c.comment}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

/** The Definition of Ready, as a help. */
export function ReadinessCard({ story }: { story: UserStory }) {
  const items = story.definitionOfReady;
  const done = items.filter((i) => i.ok).length;
  return (
    <Card data-testid="readiness">
      <CardHeader>
        <CardTitle>Prête pour l’affinage ?</CardTitle>
        <CardDescription>
          Definition of Ready : une aide pour la discussion, pas une barrière. {done} sur{' '}
          {items.length}.
        </CardDescription>
        <CardAction>
          <Badge variant={isReady(items) ? 'default' : 'secondary'}>
            {isReady(items) ? 'prête' : 'à discuter'}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ul className="space-y-1.5 text-sm">
          {items.map((r) => (
            <li key={r.item} className="flex gap-2">
              <Ok ok={r.ok} />
              <span>
                {r.item}
                {!r.ok && r.note ? (
                  <span className="block text-xs text-muted-foreground">{r.note}</span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/** The automatic checks. */
export function ChecksCard({ checks }: { checks: StoryCheck[] }) {
  const [all, setAll] = useState(false);
  const failed = checks.filter((c) => !c.ok);
  const shown = all ? checks : failed;
  return (
    <Card data-testid="checks">
      <CardHeader>
        <CardTitle>Contrôles automatiques</CardTitle>
        <CardDescription>
          {checks.length - failed.length} sur {checks.length}{' '}
          {checks.length - failed.length < 2 ? 'réussi' : 'réussis'} : structure Gherkin, mots
          vagues, ancres, citations, chiffres.
        </CardDescription>
        <CardAction>
          <Button variant="ghost" size="xs" onClick={() => setAll((a) => !a)}>
            {all ? 'Échecs seulement' : 'Tout voir'}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {shown.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-emerald-700">
            <Check className="size-4" aria-hidden />
            Tous les contrôles passent.
          </p>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {shown.map((c) => (
              <li key={c.id} className="flex gap-2">
                {c.ok ? (
                  <Check className="size-4 shrink-0 text-emerald-600" aria-label="réussi" />
                ) : c.severity === 'error' ? (
                  <X className="size-4 shrink-0 text-destructive" aria-label="erreur" />
                ) : (
                  <TriangleAlert className="size-4 shrink-0 text-amber-600" aria-label="à revoir" />
                )}
                <span>
                  {c.label}
                  {c.details.map((d) => (
                    <span key={d} className="block text-xs text-muted-foreground">
                      {d}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** The review of the draft, and what the revision did with each remark; the cost of each call. */
export function ReviewCard({ story }: { story: UserStory }) {
  const [all, setAll] = useState(false);
  const review = story.generation.review;
  const steps = story.generation.steps;
  if (!review && steps.length === 0) return null;
  const findings = review?.findings ?? [];
  // The serious remarks first; the others on request.
  const sorted = [...findings].sort(
    (a, b) =>
      Number(a.severity === 'minor') - Number(b.severity === 'minor') || a.id.localeCompare(b.id),
  );
  const shown = all ? sorted : sorted.slice(0, 3);
  const total = steps.reduce((sum, s) => sum + s.costUsd, 0);
  return (
    <Card data-testid="review">
      <CardHeader>
        <CardTitle>Relecture IA</CardTitle>
        <CardDescription>
          {review
            ? `${review.summary} Contrôles du brouillon : ${review.draftChecks.passed} sur ${review.draftChecks.total}.`
            : 'Pas de relecture.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {shown.length > 0 ? (
          <ol className="space-y-2">
            {shown.map((f) => (
              <li key={f.id} className="rounded-lg border p-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs">{f.id}</span>
                  <Badge variant={f.severity === 'minor' ? 'outline' : 'secondary'}>
                    {SEVERITY_LABELS[f.severity]}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {SECTION_LABELS[f.section]} · {CRITERION_LABELS[f.criterion] ?? f.criterion}
                  </span>
                </div>
                <p className="mt-1">{f.problem}</p>
                <p
                  className={`mt-1 text-xs ${f.resolution === 'fixed' ? 'text-emerald-700' : f.resolution === 'declined' ? 'text-amber-800' : 'text-muted-foreground'}`}
                >
                  {f.resolution === 'fixed'
                    ? 'Corrigé'
                    : f.resolution === 'declined'
                      ? 'Maintenu'
                      : 'Non traité'}
                  {f.resolutionNote ? ` : ${f.resolutionNote}` : ''}
                </p>
              </li>
            ))}
          </ol>
        ) : null}
        {findings.length > 3 ? (
          <Button variant="ghost" size="sm" onClick={() => setAll((a) => !a)}>
            {all ? 'Voir moins' : `Voir les ${findings.length} remarques`}
          </Button>
        ) : null}
        {review && !review.revised ? (
          <p className="text-muted-foreground">Pas de révision : rien d’important à corriger.</p>
        ) : null}
        <table className="w-full text-xs tabular-nums">
          <tbody>
            {steps.map((s) => (
              <tr key={s.callId} className="border-t">
                <td className="py-1">
                  {STEP_NAMES[s.step]}
                  {s.section
                    ? ` (${SECTION_LABELS[s.section as keyof typeof SECTION_LABELS] ?? s.section})`
                    : ''}
                </td>
                <td className="py-1">{modelName(s.model)}</td>
                <td className="py-1 text-right">{formatDuration(s.durationMs)}</td>
                <td className="py-1 text-right">
                  {s.replayed ? (
                    <Badge variant="secondary">
                      <History aria-hidden />
                      rejoué
                    </Badge>
                  ) : (
                    formatUsd(s.costUsd)
                  )}
                </td>
              </tr>
            ))}
            <tr className="border-t font-medium">
              <td className="py-1" colSpan={3}>
                Total
              </td>
              <td className="py-1 text-right">{formatUsd(total)}</td>
            </tr>
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

function download(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

async function copy(label: string, content: string) {
  try {
    await navigator.clipboard.writeText(content);
    toast.success(`${label} copié dans le presse-papiers.`);
  } catch {
    toast.error('Copie impossible : le navigateur l’a refusée.');
  }
}

/** Exports: copy in one click, or download. */
export function ExportCard({ story, ctx }: { story: UserStory; ctx: ExportContext }) {
  return (
    <Card data-testid="export">
      <CardHeader>
        <CardTitle>Exporter</CardTitle>
        <CardDescription>
          Chaque export dit que le texte est généré par IA et s’il a été validé par le PO.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => void copy('Markdown', storyToMarkdown(story, ctx))}
        >
          <ClipboardCopy aria-hidden />
          Copier en Markdown
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void copy('Gherkin', storyToFeature(story))}
        >
          <FileCode2 aria-hidden />
          Copier le Gherkin
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            download(
              exportFileName(story, 'csv'),
              'text/csv;charset=utf-8',
              storiesToJiraCsv([story], ctx),
            )
          }
        >
          <FileSpreadsheet aria-hidden />
          CSV pour Jira
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            download(exportFileName(story, 'json'), 'application/json', storyToJson(story))
          }
        >
          <FileJson aria-hidden />
          JSON
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            download(
              exportFileName(story, 'feature'),
              'text/plain;charset=utf-8',
              storyToFeature(story),
            )
          }
        >
          <Download aria-hidden />
          Fichier .feature
        </Button>
      </CardContent>
    </Card>
  );
}

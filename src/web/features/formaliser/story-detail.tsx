/**
 * One story, section by section: the sentence and its persona, the why with its verbatims, the
 * Gherkin criteria, the rules and edge cases, the scope, the questions for the team; on the side,
 * the estimate, the split, INVEST, the Definition of Ready, the checks, the review and the
 * exports. Every section can be edited by hand or written again by Boussole; the PO validates.
 */

import { isJobActive } from '@popilot/core/job.ts';
import { plural } from '@popilot/core/scoring/format.ts';
import type { RegenerableSection, StoryPatch } from '@popilot/core/stories/assemble.ts';
import { aiNotice } from '@popilot/core/stories/export.ts';
import { validateStory } from '@popilot/core/stories/validators.ts';
import type { UserStory } from '@popilot/core/story.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import { ArrowLeft, CircleCheck, Info, ListOrdered, PenLine, Undo2 } from 'lucide-react';
import { type ReactNode, useEffect, useId, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { formatUsd } from '@/lib/format';
import { links } from '../../app/navigation.ts';
import { ErrorState } from '../../components/page.tsx';
import { usePatchStory, useRun, useSplitStory, useStartRun } from './api.ts';
import { EvidenceList, TextWithRefs } from './evidence.tsx';
import { GherkinEditor, GherkinView } from './gherkin-block.tsx';
import { LinesEditor, SectionCard } from './section-card.tsx';
import {
  ChecksCard,
  EstimationCard,
  ExportCard,
  InvestCard,
  ReadinessCard,
  ReviewCard,
  SplitCard,
} from './side-cards.tsx';
import { StatusBadge } from './story-list.tsx';

function Bullets({ items, empty }: { items: readonly string[]; empty: string }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

function SentenceEditor({
  story,
  workspace,
  saving,
  onSave,
  onCancel,
}: {
  story: UserStory;
  workspace: Workspace;
  saving: boolean;
  onSave: (patch: Extract<StoryPatch, { section: 'story' }>) => void;
  onCancel: () => void;
}) {
  const [v, setV] = useState({
    title: story.title,
    personaId: story.personaId,
    asA: story.asA,
    iWant: story.iWant,
    soThat: story.soThat,
    situation: story.situation,
  });
  const id = useId();
  const field = (
    key: 'title' | 'asA' | 'iWant' | 'soThat' | 'situation',
    label: string,
    long = false,
  ) => (
    <div className="space-y-1 text-sm">
      <label htmlFor={`${id}-${key}`} className="font-medium">
        {label}
      </label>
      {long ? (
        <Textarea
          id={`${id}-${key}`}
          value={v[key]}
          rows={2}
          onChange={(e) => setV({ ...v, [key]: e.target.value })}
        />
      ) : (
        <Input
          id={`${id}-${key}`}
          value={v[key]}
          onChange={(e) => setV({ ...v, [key]: e.target.value })}
        />
      )}
    </div>
  );
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ section: 'story', ...v });
      }}
    >
      {field('title', 'Titre')}
      <div className="space-y-1 text-sm">
        <span className="font-medium">Persona</span>
        <Select value={v.personaId} onValueChange={(personaId) => setV({ ...v, personaId })}>
          <SelectTrigger aria-label="Persona" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {workspace.personas.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {field('asA', 'En tant que…')}
      {field('iWant', 'je veux…', true)}
      {field('soThat', 'afin de…', true)}
      {field('situation', 'Situation (quand…)', true)}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={saving || v.title.trim() === ''}>
          Enregistrer
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </form>
  );
}

function ContextEditor({
  story,
  saving,
  onSave,
  onCancel,
}: {
  story: UserStory;
  saving: boolean;
  onSave: (context: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(story.context);
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(text);
      }}
    >
      <Textarea
        value={text}
        rows={6}
        onChange={(e) => setText(e.target.value)}
        aria-label="Contexte"
      />
      <p className="text-xs text-muted-foreground">
        Les références [FB-…] renvoient aux verbatims de la story.
      </p>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={saving}>
          Enregistrer
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </form>
  );
}

/** One story, read and edited. */
/**
 * The situation of a story after « quand » : without a capital the model may have put at its start
 * (« J’ouvre… » → « j’ouvre… », an acronym such as « SSO » is kept), without a second « quand », and
 * with one final period.
 */
function situationText(situation: string): string {
  let text = situation.trim().replace(/^quand\s+/iu, '');
  const second = text.charAt(1);
  if (second === '’' || second === "'" || (second !== '' && second === second.toLowerCase()))
    text = `${text.charAt(0).toLowerCase()}${text.slice(1)}`;
  return /[.!?…]$/u.test(text) ? text : `${text}.`;
}

export function StoryDetail({
  story,
  workspace,
  busy,
  onRedraft,
}: {
  story: UserStory;
  workspace: Workspace;
  /** True while a writing chain runs for this story's item. */
  busy: boolean;
  /** Writes the story again from its item (or writes a sketch). */
  onRedraft: () => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [regenRun, setRegenRun] = useState<{ id: string; section: RegenerableSection } | null>(
    null,
  );
  const patch = usePatchStory();
  const split = useSplitStory();
  const start = useStartRun((run) => setRegenRun((r) => (r ? { ...r, id: run.id } : r)));
  const run = useRun(regenRun?.id || null);
  const ctx = useMemo(
    () => ({ personas: workspace.personas, backlog: workspace.backlog, feedbackTexts: null }),
    [workspace],
  );
  const checks = useMemo(() => validateStory(story, ctx), [story, ctx]);
  const exportCtx = {
    personas: workspace.personas,
    backlog: workspace.backlog,
    team: workspace.team,
  };
  const persona = workspace.personas.find((p) => p.id === story.personaId);
  const sketch = story.status === 'sketch';
  const cost = story.generation.steps.reduce((sum, s) => sum + s.costUsd, 0);

  // A section rewrite that ended: say it, and let the list reload the story.
  const ended = run.data && !isJobActive(run.data) ? run.data : null;
  useEffect(() => {
    if (!ended || !regenRun || ended.id !== regenRun.id) return;
    if (ended.status === 'succeeded')
      toast.success(`Section réécrite (${formatUsd(ended.cost.usd)}).`);
    else if (ended.status === 'cancelled') toast.info('Réécriture arrêtée.');
    else toast.error(ended.error?.message ?? 'La réécriture a échoué.');
    setRegenRun(null);
  }, [ended, regenRun]);

  const save = (p: StoryPatch, done?: string) =>
    patch.mutate(
      { id: story.id, baseVersion: story.version, patch: p },
      {
        onSuccess: () => {
          setEditing(null);
          if (done) toast.success(done);
        },
        onError: (error) =>
          toast.error(error instanceof Error ? error.message : 'Enregistrement impossible.'),
      },
    );
  const regenerate = (section: RegenerableSection) =>
    sketch || busy
      ? null
      : (instruction: string | null) => {
          setRegenRun({ id: '', section });
          start.mutate(
            { kind: 'regenerate', storyId: story.id, body: { section, instruction } },
            {
              onError: (error) => {
                setRegenRun(null);
                toast.error(error instanceof Error ? error.message : 'Réécriture impossible.');
              },
            },
          );
        };
  const card = (
    id: RegenerableSection,
    title: string,
    view: ReactNode,
    editor: ReactNode | null,
    description?: ReactNode,
  ) => (
    <SectionCard
      title={title}
      description={description}
      testId={`section-${id}`}
      editing={editing === id}
      onEdit={editor && !sketch ? () => setEditing(id) : undefined}
      editor={editor}
      onRegenerate={regenerate(id)}
      regenerating={regenRun?.section === id}
      disabled={regenRun !== null || patch.isPending}
    >
      {view}
    </SectionCard>
  );

  return (
    <div className="space-y-6" data-testid="story-detail">
      <div className="space-y-3">
        <Button variant="ghost" size="sm" asChild className="-ml-2">
          <Link to="/stories">
            <ArrowLeft aria-hidden />
            Toutes les stories
          </Link>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl space-y-2">
            <h2 className="font-heading text-xl font-semibold tracking-tight">
              <span className="mr-2 font-mono text-base text-muted-foreground">{story.id}</span>
              {story.title}
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge status={story.status} />
              <Badge variant="outline" className="tabular-nums">
                {plural(story.estimation.points, 'point')}
              </Badge>
              {persona ? <Badge variant="outline">{persona.label}</Badge> : null}
              <Badge variant="outline" asChild>
                <Link
                  to={links.item(story.itemId)}
                  title="Son rang et ses preuves dans la priorisation"
                  data-testid="story-item-link"
                >
                  <ListOrdered aria-hidden />
                  {story.backlogId ?? story.itemId} dans la priorisation
                </Link>
              </Badge>
              {story.needIds.map((id) => (
                <Badge key={id} variant="outline" className="font-mono" asChild>
                  <Link to={links.need(id)} title="Le besoin et toutes ses preuves">
                    {id}
                  </Link>
                </Badge>
              ))}
              {story.parentId ? (
                <Badge variant="outline" asChild>
                  <Link to={links.story(story.parentId)}>découpée de {story.parentId}</Link>
                </Badge>
              ) : null}
              <span className="text-xs text-muted-foreground">version {story.version}</span>
            </div>
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {aiNotice(story)}
              {cost > 0 ? ` Coût de la rédaction : ${formatUsd(cost)}.` : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {sketch ? (
              <Button onClick={onRedraft} disabled={busy}>
                <PenLine aria-hidden />
                Rédiger cette story
              </Button>
            ) : (
              <>
                {story.status === 'accepted' ? (
                  <Button
                    variant="outline"
                    disabled={patch.isPending}
                    onClick={() => save({ section: 'status', status: 'draft' })}
                  >
                    <Undo2 aria-hidden />
                    Repasser en brouillon
                  </Button>
                ) : (
                  <Button
                    disabled={patch.isPending}
                    onClick={() =>
                      save({ section: 'status', status: 'accepted' }, 'Story validée.')
                    }
                  >
                    <CircleCheck aria-hidden />
                    Valider la story
                  </Button>
                )}
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    // Writing again replaces the story: ask first when the PO worked on it.
                    const worked = story.generation.editedByPo || story.status === 'accepted';
                    if (
                      !worked ||
                      window.confirm(
                        `Rédiger à nouveau remplace ${story.id} (version ${story.version}), avec vos modifications. Continuer ?`,
                      )
                    )
                      onRedraft();
                  }}
                >
                  <PenLine aria-hidden />
                  Rédiger à nouveau
                </Button>
              </>
            )}
          </div>
        </div>
        {sketch ? (
          <Card className="border-dashed">
            <CardContent className="text-sm">
              Esquisse issue du découpage de {story.parentId} : la phrase et l’estimation de la
              tranche seulement. « Rédiger cette story » écrit ses critères, la relit et l’estime
              par comparaison.
            </CardContent>
          </Card>
        ) : null}
        {patch.isError ? <ErrorState error={patch.error} /> : null}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {card(
            'story',
            'La story',
            <div className="space-y-2">
              <p className="text-base leading-relaxed">
                <span className="text-muted-foreground">En tant que </span>
                <span className="font-medium">{story.asA}</span>
                <span className="text-muted-foreground">, je veux </span>
                <span className="font-medium">{story.iWant}</span>
                <span className="text-muted-foreground">, afin de </span>
                <span className="font-medium">{story.soThat}</span>.
              </p>
              {story.situation ? (
                <p className="text-sm text-muted-foreground">
                  Situation : quand {situationText(story.situation)}
                </p>
              ) : null}
            </div>,
            <SentenceEditor
              story={story}
              workspace={workspace}
              saving={patch.isPending}
              onSave={(p) => save(p, 'Story modifiée.')}
              onCancel={() => setEditing(null)}
            />,
          )}
          {card(
            'context',
            'Pourquoi',
            <div className="space-y-3">
              <p className="text-sm leading-relaxed">
                <TextWithRefs text={story.context} evidence={story.evidence} />
              </p>
              <EvidenceList evidence={story.evidence} />
            </div>,
            <ContextEditor
              story={story}
              saving={patch.isPending}
              onSave={(context) => save({ section: 'context', context }, 'Contexte modifié.')}
              onCancel={() => setEditing(null)}
            />,
            `${plural(story.evidence.length, 'verbatim client', 'verbatims clients')}, citations exactes.`,
          )}
          {card(
            'criteria',
            'Critères d’acceptation',
            <GherkinView
              scenarios={story.acceptanceCriteria}
              evidence={story.evidence}
              knownNumbers={story.generation.knownNumbers}
            />,
            <GherkinEditor
              story={story}
              ctx={ctx}
              saving={patch.isPending}
              onSave={(acceptanceCriteria) =>
                save({ section: 'criteria', acceptanceCriteria }, 'Critères modifiés.')
              }
              onCancel={() => setEditing(null)}
            />,
            'Gherkin français (mots-clés officiels de Cucumber). Les valeurs surlignées sont proposées par Boussole : à confirmer.',
          )}
          {card(
            'rules',
            'Règles et cas limites',
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <h4 className="mb-1 text-sm font-medium">Règles</h4>
                <Bullets items={story.rules} empty="Aucune règle." />
              </div>
              <div>
                <h4 className="mb-1 text-sm font-medium">Cas limites</h4>
                <Bullets items={story.edgeCases} empty="Aucun cas limite." />
              </div>
            </div>,
            <LinesEditor
              fields={[
                { label: 'Règles', value: story.rules },
                { label: 'Cas limites', value: story.edgeCases },
              ]}
              saving={patch.isPending}
              onSave={([rules = [], edgeCases = []]) =>
                save({ section: 'rules', rules, edgeCases }, 'Règles modifiées.')
              }
              onCancel={() => setEditing(null)}
            />,
          )}
          {card(
            'scope',
            'Hors périmètre et dépendances',
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <h4 className="mb-1 text-sm font-medium">Hors périmètre</h4>
                <Bullets items={story.outOfScope} empty="Rien d’exclu." />
              </div>
              <div>
                <h4 className="mb-1 text-sm font-medium">Dépendances</h4>
                <Bullets items={story.dependencies} empty="Aucune dépendance signalée." />
              </div>
            </div>,
            <LinesEditor
              fields={[
                { label: 'Hors périmètre', value: story.outOfScope },
                { label: 'Dépendances', value: story.dependencies },
              ]}
              saving={patch.isPending}
              onSave={([outOfScope = [], dependencies = []]) =>
                save({ section: 'scope', outOfScope, dependencies }, 'Périmètre modifié.')
              }
              onCancel={() => setEditing(null)}
            />,
          )}
          {card(
            'questions',
            'Questions pour l’équipe',
            <Bullets items={story.openQuestions} empty="Aucune question ouverte." />,
            <LinesEditor
              fields={[{ label: 'Questions', value: story.openQuestions }]}
              saving={patch.isPending}
              onSave={([openQuestions = []]) =>
                save({ section: 'questions', openQuestions }, 'Questions modifiées.')
              }
              onCancel={() => setEditing(null)}
            />,
            'À trancher en affinage (Three Amigos : PO, développeur, testeur).',
          )}
        </div>

        <div className="space-y-6">
          <EstimationCard
            story={story}
            workspace={workspace}
            saving={patch.isPending}
            onSetPoints={(points) =>
              save(
                { section: 'estimation', points },
                `Estimation fixée à ${plural(points, 'point')}.`,
              )
            }
          />
          <SplitCard
            story={story}
            creating={split.isPending}
            onCreate={() =>
              split.mutate(story.id, {
                onSuccess: (r) =>
                  toast.success(
                    `${plural(r.created.length, 'story créée', 'stories créées')} : ${r.created.map((s) => s.id).join(', ')}.`,
                  ),
                onError: (error) =>
                  toast.error(error instanceof Error ? error.message : 'Découpage impossible.'),
              })
            }
          />
          {!sketch ? <InvestCard story={story} /> : null}
          {!sketch ? <ReadinessCard story={story} /> : null}
          {!sketch ? <ChecksCard checks={checks} /> : null}
          <ReviewCard story={story} />
          {!sketch ? <ExportCard story={story} ctx={exportCtx} /> : null}
        </div>
      </div>
    </div>
  );
}

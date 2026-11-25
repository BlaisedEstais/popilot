/**
 * The acceptance criteria: read as Gherkin (keywords set apart, the figures that no customer gave
 * marked « à valider »), and edited as Gherkin text, read back as it is typed, with the line and
 * the reason of each error and the checks of the criteria live.
 */

import {
  formatStep,
  KIND_LABELS,
  parseScenarios,
  renderScenarios,
} from '@popilot/core/stories/gherkin.ts';
import { numberSpans } from '@popilot/core/stories/numbers.ts';
import { type StoryCheckContext, validateStory } from '@popilot/core/stories/validators.ts';
import type { GherkinScenario, StoryEvidence, UserStory } from '@popilot/core/story.ts';
import { AlertTriangle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { EvidenceChip } from './evidence.tsx';

const KIND_STYLE = {
  nominal: 'border-emerald-600/30 text-emerald-700',
  edge: 'border-amber-500/40 text-amber-700',
  error: 'border-destructive/40 text-destructive',
} as const;

/** A step text with the figures proposed by the model marked. */
function StepText({ text, known }: { text: string; known: ReadonlySet<string> }) {
  // Each piece is keyed by where it starts in the text.
  let offset = 0;
  const pieces = numberSpans(text, known).map((span) => {
    const at = offset;
    offset += span.text.length;
    return { at, span };
  });
  return (
    <>
      {pieces.map(({ at, span }) =>
        span.proposed ? (
          <Tooltip key={at}>
            <TooltipTrigger asChild>
              <mark className="rounded-sm bg-amber-100 px-0.5 text-inherit underline decoration-amber-500 decoration-dotted underline-offset-2">
                {span.text}
              </mark>
            </TooltipTrigger>
            <TooltipContent>
              Valeur proposée par Boussole, absente des retours : à confirmer avec l’équipe.
            </TooltipContent>
          </Tooltip>
        ) : (
          <span key={at}>{span.text}</span>
        ),
      )}
    </>
  );
}

/** The scenarios, read. */
export function GherkinView({
  scenarios,
  evidence,
  knownNumbers,
}: {
  scenarios: GherkinScenario[];
  evidence: StoryEvidence[];
  knownNumbers: readonly string[];
}) {
  const known = useMemo(() => new Set(knownNumbers), [knownNumbers]);
  const byId = new Map(evidence.map((e) => [e.feedbackId, e]));
  if (scenarios.length === 0)
    return <p className="text-sm text-muted-foreground">Pas encore de critères d’acceptation.</p>;
  return (
    <div className="space-y-3">
      {scenarios.map((scenario) => (
        <div
          key={`${scenario.title}-${scenario.steps[0]?.text ?? ''}`}
          className="rounded-lg border bg-muted/30 p-3"
        >
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge variant="outline" className={KIND_STYLE[scenario.kind]}>
              {KIND_LABELS[scenario.kind]}
            </Badge>
            <span className="text-sm font-medium">
              <span className="text-muted-foreground">Scénario : </span>
              {scenario.title}
            </span>
            {scenario.sourceFeedbackIds.length > 0 ? (
              <span className="ml-auto flex flex-wrap gap-1">
                {scenario.sourceFeedbackIds.map((id) => (
                  <EvidenceChip key={id} id={id} evidence={byId.get(id)} />
                ))}
              </span>
            ) : null}
          </div>
          <ol className="space-y-1 font-mono text-[0.8rem] leading-relaxed">
            {scenario.steps.map((step) => {
              const glued = step.keyword.endsWith("'");
              return (
                <li key={formatStep(step)} className="pl-4 -indent-4">
                  <span className="font-semibold text-primary">{step.keyword}</span>
                  {glued ? '' : ' '}
                  <StepText text={step.text} known={known} />
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </div>
  );
}

const CRITERIA_CHECKS = new Set([
  'scenario-count',
  'scenario-structure',
  'step-order',
  'single-action',
  'scenario-meaning',
  'vague-words',
  'declarative',
  'edge-cases',
  'references',
  'proposed-thresholds',
]);

/** The scenarios, edited as Gherkin text. */
export function GherkinEditor({
  story,
  ctx,
  saving,
  onSave,
  onCancel,
}: {
  story: UserStory;
  ctx: StoryCheckContext;
  saving: boolean;
  onSave: (scenarios: GherkinScenario[]) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(() => renderScenarios(story.acceptanceCriteria));
  const parsed = useMemo(() => parseScenarios(text), [text]);
  const warnings = useMemo(
    () =>
      parsed.errors.length > 0
        ? []
        : validateStory({ ...story, acceptanceCriteria: parsed.scenarios }, ctx).filter(
            (c) => CRITERIA_CHECKS.has(c.id) && !c.ok,
          ),
    [parsed, story, ctx],
  );
  return (
    <div className="space-y-3">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={Math.min(28, Math.max(10, text.split('\n').length + 1))}
        spellCheck={false}
        aria-label="Critères d’acceptation en Gherkin"
        className="font-mono text-[0.8rem] leading-relaxed"
      />
      <p className="text-xs text-muted-foreground">
        Mots-clés : Scénario, Étant donné que (ou qu’), Quand, Alors, Et, Mais. Genre du scénario en
        étiquette (@nominal, @cas-limite, @erreur), preuves en commentaire (# Preuves : FB-…).
      </p>
      {parsed.errors.length > 0 ? (
        <ul
          className="space-y-1 rounded-lg border border-destructive/40 p-3 text-sm"
          aria-live="polite"
        >
          {parsed.errors.map((e) => (
            <li key={`${e.line}-${e.message}`} className="flex gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
              <span>
                Ligne {e.line} : {e.message}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {parsed.scenarios.length} scénario{parsed.scenarios.length > 1 ? 's' : ''} lu
          {parsed.scenarios.length > 1 ? 's' : ''}
          {warnings.length > 0 ? ' ; à revoir :' : ', aucun problème détecté.'}
        </p>
      )}
      {warnings.length > 0 ? (
        <ul className="space-y-1 text-sm text-amber-800">
          {warnings.flatMap((c) =>
            c.details.map((d) => (
              <li key={`${c.id}-${d}`}>
                {c.label} : {d}
              </li>
            )),
          )}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={saving || parsed.errors.length > 0}
          onClick={() => onSave(parsed.scenarios)}
        >
          Enregistrer
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </div>
  );
}

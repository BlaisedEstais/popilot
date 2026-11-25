/** Presets, sliders and the objective in focus of the weighted score (instant re-ranking). */

import { CRITERIA } from '@popilot/core/prioritization.ts';
import {
  CRITERION_HELP,
  CRITERION_LABEL,
  normalizedWeights,
  WEIGHT_MAX,
} from '@popilot/core/scoring/weighted.ts';
import { Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { CRITERION_COLOR } from './labels.ts';
import type { Board } from './use-board.ts';

const ALL = '__all__';

export function WeightsPanel({ board }: { board: Board }) {
  const shares = normalizedWeights(board.weights);
  const preset = board.view.presets.find((p) => p.id === board.presetId);
  return (
    <Card size="sm" className="lg:sticky lg:top-4">
      <CardHeader>
        <CardTitle>Poids des critères</CardTitle>
        <CardDescription>
          {preset ? preset.description : 'Poids personnalisés : aucun preset ne correspond.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <fieldset className="grid grid-cols-2 gap-1.5">
          <legend className="sr-only">Presets de poids</legend>
          {board.view.presets.map((p) => (
            <Button
              key={p.id}
              size="sm"
              variant={board.presetId === p.id ? 'default' : 'outline'}
              aria-pressed={board.presetId === p.id}
              onClick={() => board.applyPreset(p.id)}
              className="h-auto min-h-7 justify-center py-1 leading-tight whitespace-normal"
            >
              {p.label}
            </Button>
          ))}
        </fieldset>
        <div className="space-y-4">
          {CRITERIA.map((c) => (
            <div key={c} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-1.5 font-medium">
                  <span
                    className="size-2.5 rounded-full"
                    style={{ background: CRITERION_COLOR[c] }}
                    aria-hidden
                  />
                  {CRITERION_LABEL[c]}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        className="text-muted-foreground"
                        aria-label={`Comment se calcule : ${CRITERION_LABEL[c]}`}
                      >
                        <Info className="size-3.5" aria-hidden />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-64">{CRITERION_HELP[c]}</TooltipContent>
                  </Tooltip>
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {board.weights[c]} · {Math.round((shares[c] ?? 0) * 100)} %
                </span>
              </div>
              <Slider
                min={0}
                max={WEIGHT_MAX}
                step={1}
                value={[board.weights[c] ?? 0]}
                onValueChange={([v]) => board.setWeight(c, v ?? 0)}
                aria-label={`Poids : ${CRITERION_LABEL[c]}`}
              />
            </div>
          ))}
        </div>
        <div className="space-y-1.5">
          <div className="text-sm font-medium">Alignement mesuré sur</div>
          <Select
            value={board.focus ?? ALL}
            onValueChange={(v) => board.setFocus(v === ALL ? null : v)}
          >
            <SelectTrigger className="w-full" aria-label="Objectif de l’alignement">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Le meilleur des objectifs</SelectItem>
              {board.view.objectives.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.id} · {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {board.saveError
            ? 'Les poids n’ont pas pu être enregistrés ; le classement reste à jour sur cet écran.'
            : board.saving
              ? 'Enregistrement des poids…'
              : 'Le classement se recalcule à chaque curseur, dans le navigateur.'}
        </p>
      </CardContent>
    </Card>
  );
}

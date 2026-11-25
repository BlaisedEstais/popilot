/**
 * Réglages: the mode of the model calls (switched without a restart), the journal of the calls
 * (cost, tokens, duration of each; real calls and replays apart, by task and by model), the
 * providers, the demo data.
 */

import { HealthSchema, StoreInfoSchema, SWITCHABLE_LLM_MODES } from '@popilot/core/api.ts';
import type { LedgerEntry, LedgerTotals } from '@popilot/core/ledger.ts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleDot, History, LifeBuoy, Loader2, RotateCw, Shuffle, Sunrise } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { fetchJson } from '@/lib/api';
import {
  formatDate,
  formatDateTime,
  formatDuration,
  formatInt,
  formatUsd,
  modelName,
} from '@/lib/format';
import { queryKeys, useHealth, useLedger } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { MODE_INFO } from '../app/llm-mode.ts';
import { SETTINGS_ITEM } from '../app/navigation.ts';
import { ErrorState, PageHeader } from '../components/page.tsx';

/** The tasks of the model, in words (the ledger keeps their technical name). */
const TASK_LABEL: Record<string, string> = {
  analyze_feedback: 'Analyse d’un feedback',
  consolidate_needs: 'Regroupement en besoins',
  score_item: 'Score d’un item',
  write_story: 'Rédaction d’une story',
  critique_story: 'Relecture d’une story',
  eval_formaliser: 'Évals des stories',
  daily_brief: 'Brief du jour',
  copilot: 'Copilote',
  healthcheck: 'Vérification de la clé',
};

const MODE_ICON = {
  live: <CircleDot className="text-emerald-600" aria-hidden />,
  hybrid: <Shuffle className="text-primary" aria-hidden />,
  replay: <History aria-hidden />,
} as const;

/** Switches the mode of the calls until the server restarts. */
function useSetMode() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (mode: (typeof SWITCHABLE_LLM_MODES)[number]) =>
      fetchJson('/api/llm/mode', HealthSchema.shape.llm, {
        method: 'PUT',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      }),
    onSuccess: (llm) => {
      client.setQueryData(queryKeys.health, (old: unknown) =>
        old && typeof old === 'object' ? { ...old, llm } : old,
      );
      void client.invalidateQueries({ queryKey: queryKeys.health });
      toast.success(`Mode des appels : ${MODE_INFO[llm.mode].label}.`);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Changement refusé.'),
  });
}

function ModeCard() {
  const health = useHealth();
  const setMode = useSetMode();
  if (health.isPending) return <Skeleton className="h-40 w-full" />;
  if (health.isError)
    return <ErrorState error={health.error} onRetry={() => void health.refetch()} />;
  const { mode, modeLocked, defaultMode } = health.data.llm;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Mode des appels au modèle</CardTitle>
        <CardDescription>
          {modeLocked
            ? 'Le serveur enregistre les réponses (LLM_MODE=record) : le mode ne change pas en cours de route.'
            : `Effet immédiat, jusqu’au prochain démarrage du serveur (qui revient à « ${MODE_INFO[defaultMode].label} », la variable LLM_MODE).`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <fieldset className="grid gap-2 sm:grid-cols-3">
          <legend className="sr-only">Mode des appels au modèle</legend>
          {SWITCHABLE_LLM_MODES.map((m) => {
            const active = mode === m;
            return (
              <button
                key={m}
                type="button"
                aria-pressed={active}
                disabled={modeLocked || setMode.isPending}
                onClick={() => (active ? undefined : setMode.mutate(m))}
                data-testid={`mode-${m}`}
                className={cn(
                  'space-y-1 rounded-lg border p-3 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                  active ? 'border-primary bg-primary/5' : 'hover:bg-muted/50',
                )}
              >
                <span className="flex items-center gap-1.5 font-medium [&>svg]:size-4">
                  {setMode.isPending && setMode.variables === m ? (
                    <Loader2 className="animate-spin" aria-hidden />
                  ) : (
                    MODE_ICON[m]
                  )}
                  {MODE_INFO[m].label}
                  {active ? (
                    <span className="text-xs font-normal text-primary">· actif</span>
                  ) : null}
                </span>
                <span className="block text-xs text-muted-foreground">{MODE_INFO[m].hint}</span>
              </button>
            );
          })}
        </fieldset>
        {mode === 'record' ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Actif : {MODE_INFO.record.label}. {MODE_INFO.record.hint}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-xl tabular-nums">{value}</CardTitle>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </CardHeader>
    </Card>
  );
}

/**
 * « Revenir au matin de la démo » : the state as `data/demo/etat` holds it (159 feedbacks
 * analyzed, needs, proposals, stories of the SSO and of the client sharing, the morning photo).
 * The current state is archived first (`data/runtime/archives/`), the ledger is kept.
 */
function ResetButton() {
  const client = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const reset = useMutation({
    mutationFn: () => fetchJson('/api/reset', StoreInfoSchema, { method: 'POST' }),
    onSuccess: () => {
      setConfirming(false);
      void client.invalidateQueries();
      toast.success('Retour au matin de la démo : l’état précédent est archivé.');
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Retour impossible.'),
  });
  if (!confirming)
    return (
      <Button size="sm" variant="outline" onClick={() => setConfirming(true)} data-testid="reset">
        <Sunrise aria-hidden />
        Revenir au matin de la démo
      </Button>
    );
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      L’état actuel sera archivé, le journal des coûts gardé.
      <Button
        size="sm"
        onClick={() => reset.mutate()}
        disabled={reset.isPending}
        data-testid="reset-confirm"
      >
        {reset.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
        Confirmer
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
        Annuler
      </Button>
    </div>
  );
}

function ProvidersCard() {
  const health = useHealth();
  if (health.isPending) return <Skeleton className="h-36 w-full" />;
  if (health.isError)
    return <ErrorState error={health.error} onRetry={() => void health.refetch()} />;
  const { llm, store } = health.data;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Modèles et données</CardTitle>
        <CardDescription>
          Claude (Anthropic) répond par défaut ; OpenAI ne prend le relais que si les crédits Claude
          sont épuisés, dans la limite de {formatUsd(llm.openai.capUsd)} par mois.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm sm:grid-cols-3">
        <div className="space-y-1">
          <div className="text-muted-foreground">Mode des appels</div>
          <div className="font-medium" data-testid="settings-mode">
            {MODE_INFO[llm.mode].label}
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-muted-foreground">Anthropic</div>
          <div className="font-medium">
            {llm.anthropic.configured ? 'Clé présente' : 'Clé absente'}
            {llm.anthropic.pausedUntil
              ? ` · en pause jusqu’au ${formatDateTime(llm.anthropic.pausedUntil)}`
              : ''}
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-muted-foreground">OpenAI (secours)</div>
          <div className="font-medium">
            {llm.openai.configured ? 'Clé présente' : 'Clé absente'} ·{' '}
            {formatUsd(llm.openai.monthUsd)} ce mois-ci
          </div>
        </div>
        <div className="space-y-1 sm:col-span-3">
          <div className="text-muted-foreground">Données</div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-medium">
              {store.seedSource === 'demo'
                ? 'Jeu de démo (data/demo)'
                : 'Jeu factice de test (data/demo absent)'}
              {store.demoToday ? ` · jour de la démo : ${formatDate(store.demoToday)}` : ''}
            </div>
            <ResetButton />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function TotalsTable({
  title,
  rows,
  label,
  technical = true,
}: {
  title: string;
  rows: Array<[string, LedgerTotals]>;
  label?: (name: string) => string;
  /** Also shows the technical name, in small (a task); a model shows its name only. */
  technical?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nom</TableHead>
              <TableHead className="text-right" title="Appels réels, facturés">
                Réels
              </TableHead>
              <TableHead className="text-right" title="Réponses enregistrées, sans coût">
                Rejoués
              </TableHead>
              <TableHead className="text-right">Coût</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(([name, totals]) => (
              <TableRow key={name}>
                <TableCell>
                  {label ? <div>{label(name)}</div> : null}
                  {technical ? (
                    <div className="font-mono text-xs text-muted-foreground">{name}</div>
                  ) : null}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatInt(totals.calls - totals.replayed)}
                  {totals.errors > 0 ? (
                    <div className="text-xs text-destructive">
                      dont {formatInt(totals.errors)} en échec
                    </div>
                  ) : null}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {formatInt(totals.replayed)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatUsd(totals.costUsd)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function StatusBadge({ entry }: { entry: LedgerEntry }) {
  if (entry.outcome === 'error') {
    return (
      <Badge variant="destructive" title={entry.error?.message}>
        {entry.error?.kind ?? 'erreur'}
      </Badge>
    );
  }
  if (entry.replayed) {
    return (
      <Badge variant="secondary">
        <History aria-hidden />
        rejoué
      </Badge>
    );
  }
  if (entry.fallback) {
    return (
      <Badge variant="outline">
        <LifeBuoy aria-hidden />
        secours
      </Badge>
    );
  }
  return <Badge variant="outline">appel réel</Badge>;
}

function LedgerTable({ entries }: { entries: LedgerEntry[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Journal des appels</CardTitle>
        <CardDescription>
          Chaque appel à un modèle, tentatives échouées comprises, du plus récent au plus ancien.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Tâche</TableHead>
              <TableHead>Modèle</TableHead>
              <TableHead className="text-right">Jetons (entrée / cache / sortie)</TableHead>
              <TableHead className="text-right">Coût</TableHead>
              <TableHead className="text-right">Durée</TableHead>
              <TableHead>Statut</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="whitespace-nowrap tabular-nums">
                  {formatDateTime(e.at)}
                </TableCell>
                <TableCell className="text-xs">{TASK_LABEL[e.task] ?? e.task}</TableCell>
                <TableCell className="text-xs">{modelName(e.model)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatInt(e.tokens.input)} /{' '}
                  {formatInt(e.tokens.cacheRead + e.tokens.cacheWrite)} /{' '}
                  {formatInt(e.tokens.output)}
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatUsd(e.costUsd)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatDuration(e.durationMs)}
                </TableCell>
                <TableCell>
                  <StatusBadge entry={e} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function LedgerSection() {
  const ledger = useLedger();
  if (ledger.isPending) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-4">
          {['a', 'b', 'c', 'd'].map((k) => (
            <Skeleton key={k} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (ledger.isError)
    return <ErrorState error={ledger.error} onRetry={() => void ledger.refetch()} />;
  const { summary, entries } = ledger.data;
  const sorted = (record: Record<string, LedgerTotals>) =>
    Object.entries(record).sort((a, b) => b[1].costUsd - a[1].costUsd || b[1].calls - a[1].calls);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-4">
        <Stat
          label="Coût total"
          value={formatUsd(summary.total.costUsd)}
          hint={`dont ${formatUsd(summary.monthUsd.openai)} de secours ce mois-ci`}
        />
        <Stat
          label="Appels réels"
          value={formatInt(summary.total.calls - summary.total.replayed)}
          hint="facturés par le fournisseur"
        />
        <Stat
          label="Rejoués"
          value={formatInt(summary.total.replayed)}
          hint="réponses enregistrées, sans coût"
        />
        <Stat label="Échecs" value={formatInt(summary.total.errors)} hint="tentatives comprises" />
      </div>
      {entries.length === 0 ? (
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle className="text-base">Aucun appel au modèle pour l’instant</CardTitle>
            <CardDescription>
              Chaque analyse, priorisation ou story générée apparaîtra ici avec son modèle, ses
              jetons, son coût et sa durée.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <TotalsTable
              title="Par tâche"
              rows={sorted(summary.byTask)}
              label={(task) => TASK_LABEL[task] ?? task}
            />
            <TotalsTable
              title="Par modèle"
              rows={sorted(summary.byModel)}
              label={modelName}
              technical={false}
            />
          </div>
          <LedgerTable entries={entries} />
        </>
      )}
    </div>
  );
}

/** Page « Réglages ». */
export function ReglagesPage() {
  const ledger = useLedger();
  return (
    <>
      <PageHeader
        page={SETTINGS_ITEM}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void ledger.refetch()}
            disabled={ledger.isFetching}
          >
            <RotateCw aria-hidden className={ledger.isFetching ? 'animate-spin' : undefined} />
            Actualiser
          </Button>
        }
      />
      <ModeCard />
      <ProvidersCard />
      <LedgerSection />
    </>
  );
}

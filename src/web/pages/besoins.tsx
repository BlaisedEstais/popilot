/**
 * Besoins (bloc « Comprendre »): the requests grouped into needs, sortable by volume, accounts or
 * ARR, with their weekly series and trend (rule shown), their backlog item or « nouveau », and the
 * detail of one need (`?besoin=N-001`) with every piece of evidence and the PO's actions. The merges
 * the model proposes wait for the PO.
 */

import { TREND_RULE } from '@popilot/core/needs/trend.ts';
import { Layers, Lightbulb } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useWorkspace } from '@/lib/queries';
import { DetailSheet } from '../app/detail-sheet.tsx';
import { NAV_ITEMS } from '../app/navigation.ts';
import { ErrorState, PageHeader } from '../components/page.tsx';
import {
  comprendreApi,
  useComprendreJob,
  useNeedActions,
  useNeeds,
} from '../features/comprendre/api.ts';
import { plural } from '../features/comprendre/labels.ts';
import { NeedDetailPanel } from '../features/comprendre/need-detail.tsx';
import {
  type NeedScope,
  type NeedSort,
  NeedTable,
  NeedToolbar,
  sortNeeds,
} from '../features/comprendre/need-list.tsx';
import { MergeProposals, SetAside } from '../features/comprendre/proposals.tsx';
import { JobPanel } from '../features/jobs/job-panel.tsx';

const page = NAV_ITEMS[2] as (typeof NAV_ITEMS)[number];

/** Page « Besoins ». */
export function BesoinsPage() {
  const [params, setParams] = useSearchParams();
  const openId = params.get('besoin');
  const needs = useNeeds();
  const workspace = useWorkspace();
  const tracker = useComprendreJob();
  const { patch, merge, decide } = useNeedActions();
  const [sort, setSort] = useState<NeedSort>('volume');
  const [scope, setScope] = useState<NeedScope>('active');
  const [search, setSearch] = useState('');
  const busy = tracker.running || tracker.starting;
  const acting = patch.isPending || merge.isPending || decide.isPending;

  const all = needs.data?.needs ?? [];
  const shown = useMemo(() => sortNeeds(all, sort, scope, search), [all, sort, scope, search]);
  const counts = useMemo(
    () => ({
      active: all.filter((n) => n.status === 'proposed' || n.status === 'accepted').length,
      rejected: all.filter((n) => n.status === 'rejected').length,
      merged: all.filter((n) => n.status === 'merged').length,
      all: all.length,
    }),
    [all],
  );
  const open = openId ? all.find((n) => n.id === openId) : undefined;
  const pending = needs.data?.pendingRequests ?? 0;
  const emerging = all.filter((n) => n.stats.trend === 'emerging' && n.status !== 'merged');

  const openNeed = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('besoin', id);
    else next.delete('besoin');
    setParams(next, { replace: id === null });
  };

  const actions = (
    <Button
      size="sm"
      variant={pending > 0 ? 'default' : 'outline'}
      onClick={() => tracker.start(comprendreApi.consolidate)}
      disabled={busy || (pending === 0 && all.length === 0)}
      title="Place les demandes en attente, puis relit les besoins pour proposer des fusions"
    >
      <Layers aria-hidden />
      {pending > 0
        ? `Regrouper ${plural(pending, 'demande')} en attente`
        : 'Relire les regroupements'}
    </Button>
  );

  return (
    <>
      <PageHeader page={page} actions={actions} />
      {tracker.job ? (
        <JobPanel job={tracker.job} onCancel={tracker.cancel} onClose={tracker.dismiss} />
      ) : null}

      {needs.isPending ? (
        <div className="space-y-3">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      ) : needs.isError ? (
        <ErrorState error={needs.error} onRetry={() => void needs.refetch()} />
      ) : all.length === 0 ? (
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lightbulb className="size-4 text-muted-foreground" aria-hidden />
              Aucun besoin pour l’instant
            </CardTitle>
            <CardDescription>
              Les besoins naissent de l’analyse des retours : chaque demande est rattachée à un
              besoin existant ou en crée un, avec sa justification.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link to="/feedbacks">Voir les feedbacks</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {emerging.length > 0 ? (
            <Card size="sm" className="border-red-200 bg-red-50/40">
              <CardContent className="space-y-1 text-sm">
                {emerging.map((n) => (
                  <p key={n.id}>
                    <span className="font-medium text-red-800">Émergent : </span>
                    <button
                      type="button"
                      className="font-medium hover:underline"
                      onClick={() => openNeed(n.id)}
                    >
                      {n.label}
                    </button>{' '}
                    <span className="text-muted-foreground">
                      — {n.stats.trendExplanation.replace(/^Émergent : /, '')}
                    </span>
                  </p>
                ))}
              </CardContent>
            </Card>
          ) : null}
          <MergeProposals
            proposals={needs.data?.proposals ?? []}
            needs={all}
            busy={acting}
            onDecide={(id, action) => decide.mutate({ id, action })}
          />
          <NeedToolbar
            sort={sort}
            onSort={setSort}
            scope={scope}
            onScope={setScope}
            search={search}
            onSearch={setSearch}
            counts={counts}
          />
          <p className="text-xs text-muted-foreground">
            Tendance par règle, calculée sur les 7 derniers jours (jusqu’au jour de la démo) :
            émergent avec au moins {TREND_RULE.minRecent} retours et au moins {TREND_RULE.ratio}{' '}
            fois la moyenne hebdomadaire des {TREND_RULE.baselineWeeks} semaines d’avant ; en baisse
            quand plus rien n’arrive depuis {TREND_RULE.decliningQuietDays} jours après au moins{' '}
            {TREND_RULE.decliningMinPrior} retours. Une heuristique sur de petits nombres, pas un
            test statistique.
          </p>
          {shown.length > 0 ? (
            <NeedTable needs={shown} workspace={workspace.data} onOpen={openNeed} />
          ) : (
            <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              Aucun besoin ne correspond.
            </p>
          )}
          <SetAside items={needs.data?.setAside ?? []} />
        </>
      )}

      <DetailSheet
        open={open !== undefined}
        onClose={() => openNeed(null)}
        className="w-full p-0 data-[side=right]:sm:max-w-2xl"
        // The first focusable element is an « IA » mark: focusing it would open its tooltip.
        autoFocus={false}
      >
        {open ? (
          <NeedDetailPanel
            key={open.id}
            need={open}
            needs={all}
            workspace={workspace.data}
            busy={acting}
            onPatch={(change) => patch.mutate({ id: open.id, change })}
            onMerge={(intoId) => merge.mutate({ id: open.id, intoId })}
          />
        ) : null}
      </DetailSheet>
    </>
  );
}

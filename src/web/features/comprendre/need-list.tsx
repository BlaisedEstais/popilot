/**
 * The list of needs, sortable by volume, accounts, ARR or trend: each line shows its figures
 * (computed by the code), its weekly sparkline and trend badge (with its rule), and its link to
 * the backlog or « nouveau ».
 */

import type { NeedDetail } from '@popilot/core/comprendre.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import { Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { TrendBadge } from './badges.tsx';
import { formatEurShort, plural, STATUS_LABEL } from './labels.ts';
import { WeeklySparkline } from './weekly-bars.tsx';

export type NeedSort = 'volume' | 'accounts' | 'arr' | 'trend';
export type NeedScope = 'active' | 'all' | 'rejected' | 'merged';

const SORTS: Array<[NeedSort, string]> = [
  ['volume', 'Trier par volume'],
  ['accounts', 'Trier par comptes'],
  ['arr', 'Trier par ARR'],
  ['trend', 'Émergents d’abord'],
];

const TREND_RANK = { emerging: 0, stable: 1, declining: 2 } as const;

/** The needs to show, sorted. */
export function sortNeeds(
  needs: readonly NeedDetail[],
  sort: NeedSort,
  scope: NeedScope,
  search: string,
): NeedDetail[] {
  const q = search.trim().toLowerCase();
  return needs
    .filter((n) =>
      scope === 'all'
        ? true
        : scope === 'active'
          ? n.status === 'proposed' || n.status === 'accepted'
          : n.status === scope,
    )
    .filter((n) =>
      q === '' ? true : `${n.id} ${n.label} ${n.description}`.toLowerCase().includes(q),
    )
    .sort((a, b) => {
      const volume = b.stats.feedbackIds.length - a.stats.feedbackIds.length;
      const accounts = b.stats.accountIds.length - a.stats.accountIds.length;
      const arr =
        b.stats.arrEUR + b.stats.potentialArrEUR - (a.stats.arrEUR + a.stats.potentialArrEUR);
      const trend = TREND_RANK[a.stats.trend] - TREND_RANK[b.stats.trend];
      const order =
        sort === 'volume'
          ? [volume, accounts]
          : sort === 'accounts'
            ? [accounts, volume]
            : sort === 'arr'
              ? [arr, volume]
              : [trend, volume];
      return (order[0] as number) || (order[1] as number) || a.id.localeCompare(b.id);
    });
}

/** The toolbar of the list. */
export function NeedToolbar({
  sort,
  onSort,
  scope,
  onScope,
  search,
  onSearch,
  counts,
}: {
  sort: NeedSort;
  onSort: (sort: NeedSort) => void;
  scope: NeedScope;
  onScope: (scope: NeedScope) => void;
  search: string;
  onSearch: (search: string) => void;
  counts: Record<NeedScope, number>;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative w-full sm:w-64">
        <Search
          className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Chercher un besoin…"
          aria-label="Chercher un besoin"
          className="h-8 pl-8"
        />
      </div>
      <Select value={sort} onValueChange={(v) => onSort(v as NeedSort)}>
        <SelectTrigger size="sm" aria-label="Tri">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SORTS.map(([v, l]) => (
            <SelectItem key={v} value={v}>
              {l}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={scope} onValueChange={(v) => onScope(v as NeedScope)}>
        <SelectTrigger size="sm" aria-label="Besoins montrés">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="active">À traiter ou acceptés ({counts.active})</SelectItem>
          <SelectItem value="rejected">Rejetés ({counts.rejected})</SelectItem>
          <SelectItem value="merged">Fusionnés ({counts.merged})</SelectItem>
          <SelectItem value="all">Tous ({counts.all})</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

/** The table of the needs. */
export function NeedTable({
  needs,
  workspace,
  onOpen,
}: {
  needs: readonly NeedDetail[];
  workspace: Workspace | undefined;
  onOpen: (id: string) => void;
}) {
  const backlog = new Map((workspace?.backlog ?? []).map((b) => [b.id, b]));
  const areas = new Map((workspace?.product.areas ?? []).map((a) => [a.id, a.label]));
  return (
    <div className="rounded-xl ring-1 ring-foreground/10">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-full min-w-64">Besoin</TableHead>
            <TableHead className="text-right">Retours</TableHead>
            <TableHead className="text-right">Comptes</TableHead>
            <TableHead className="text-right">ARR</TableHead>
            <TableHead>Tendance</TableHead>
            <TableHead>Backlog</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {needs.map((need) => {
            const s = need.stats;
            const item = need.backlogId ? backlog.get(need.backlogId) : undefined;
            return (
              <TableRow
                key={need.id}
                className="cursor-pointer"
                onClick={() => onOpen(need.id)}
                data-testid="need-row"
              >
                <TableCell className="align-top whitespace-normal">
                  <button
                    type="button"
                    className="text-left font-medium hover:underline"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(need.id);
                    }}
                  >
                    {need.label}
                  </button>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span>{need.id}</span>
                    <span>· {areas.get(need.area) ?? need.area}</span>
                    {need.status !== 'proposed' ? (
                      <Badge variant={need.status === 'accepted' ? 'secondary' : 'outline'}>
                        {STATUS_LABEL[need.status]}
                      </Badge>
                    ) : null}
                    {s.feedbackIds.length === 0 && need.status !== 'merged' ? (
                      <Badge
                        variant="outline"
                        className="border-amber-500/50 text-amber-700"
                        title="Une nouvelle analyse a retiré toutes ses demandes : hors de la priorisation."
                      >
                        sans preuve
                      </Badge>
                    ) : null}
                    {s.signalCounts.churn_risk > 0 ? (
                      <Badge variant="secondary">risque de départ</Badge>
                    ) : null}
                    {s.signalCounts.sales_blocker > 0 ? (
                      <Badge variant="secondary">bloque des ventes</Badge>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell className="text-right align-top tabular-nums">
                  {s.feedbackIds.length}
                </TableCell>
                <TableCell className="text-right align-top tabular-nums">
                  {s.accountIds.length}
                  {s.planCounts.enterprise > 0 ? (
                    <div className="text-xs text-muted-foreground">
                      dont {s.planCounts.enterprise} Ent.
                    </div>
                  ) : null}
                  {s.prospectIds.length > 0 ? (
                    <div className="text-xs text-muted-foreground">
                      + {plural(s.prospectIds.length, 'prospect')}
                    </div>
                  ) : null}
                </TableCell>
                <TableCell className="text-right align-top tabular-nums">
                  {formatEurShort(s.arrEUR)}
                  {s.potentialArrEUR > 0 ? (
                    <div className="text-xs text-muted-foreground">
                      + {formatEurShort(s.potentialArrEUR)} potentiel
                    </div>
                  ) : null}
                </TableCell>
                <TableCell className="align-top">
                  <div className="flex items-center gap-2">
                    <WeeklySparkline weekly={s.weekly} emphasize={s.trend === 'emerging'} />
                    <TrendBadge trend={s.trend} explanation={s.trendExplanation} />
                  </div>
                </TableCell>
                <TableCell className="max-w-44 align-top text-xs whitespace-normal">
                  {item ? (
                    <span title={`${item.id} · ${item.title}`} className="line-clamp-2">
                      <span className="font-medium">{item.id}</span> {item.title}
                    </span>
                  ) : (
                    <Badge variant="outline">Nouveau</Badge>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

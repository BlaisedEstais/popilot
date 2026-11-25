/**
 * The inbox: every feedback with its analysis, filtered by channel, type, sentiment, urgency,
 * area, plan, account, and a free search (in the text, the subject, the summary and the requests).
 * The filters run in the browser (a few hundred feedbacks): instant.
 */

import { CHANNELS, FEEDBACK_TYPES, PLAN_IDS, URGENCIES } from '@popilot/core/common.ts';
import type { FeedbackRow } from '@popilot/core/comprendre.ts';
import { unmaskText } from '@popilot/core/feedback.ts';
import { plural } from '@popilot/core/scoring/format.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import { Ban, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { SentimentText, TypeBadge, UrgencyText } from './badges.tsx';
import {
  CHANNEL_LABEL,
  formatReceived,
  PLAN_LABEL,
  SENTIMENT_LABEL,
  TYPE_LABEL,
  URGENCY_LABEL,
} from './labels.ts';

/** The filters of the inbox ('all' = no filter). */
export interface FeedbackFilters {
  search: string;
  channel: string;
  type: string;
  sentiment: string;
  urgency: string;
  area: string;
  plan: string;
  account: string;
  state: string;
}

export const NO_FILTER: FeedbackFilters = {
  search: '',
  channel: 'all',
  type: 'all',
  sentiment: 'all',
  urgency: 'all',
  area: 'all',
  plan: 'all',
  account: 'all',
  state: 'all',
};

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** The rows that pass the filters. */
export function filterRows(
  rows: readonly FeedbackRow[],
  f: FeedbackFilters,
  workspace: Workspace | undefined,
): FeedbackRow[] {
  const plans = new Map((workspace?.accounts ?? []).map((a) => [a.id, a.plan]));
  const words = normalize(f.search).split(/\s+/).filter(Boolean);
  return rows.filter(({ feedback, analysis, needIds }) => {
    if (f.channel !== 'all' && feedback.channel !== f.channel) return false;
    if (f.account !== 'all' && feedback.accountId !== f.account) return false;
    if (f.plan !== 'all' && (feedback.accountId ? plans.get(feedback.accountId) : null) !== f.plan)
      return false;
    if (f.type !== 'all' && analysis?.type !== f.type) return false;
    if (f.urgency !== 'all' && analysis?.urgency !== f.urgency) return false;
    if (f.sentiment !== 'all' && String(analysis?.sentiment) !== f.sentiment) return false;
    if (f.area !== 'all' && !analysis?.areas.includes(f.area)) return false;
    if (f.state === 'pending' && analysis) return false;
    if (f.state === 'analyzed' && !analysis) return false;
    if (f.state === 'injection' && !analysis?.signals.includes('injection')) return false;
    if (f.state === 'live' && !feedback.live) return false;
    if (f.state === 'no-need' && (needIds.length > 0 || !analysis)) return false;
    if (words.length > 0) {
      const subject = 'subject' in feedback.meta ? feedback.meta.subject : '';
      const haystack = normalize(
        [
          feedback.text,
          subject,
          feedback.sourceId,
          feedback.id,
          analysis ? unmaskText(analysis.summary, feedback.masking.entities) : '',
          ...(analysis?.requests.map((r) => r.statement) ?? []),
        ].join(' '),
      );
      if (!words.every((w) => haystack.includes(w))) return false;
    }
    return true;
  });
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<[string, string]>;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        size="sm"
        aria-label={label}
        className={value === 'all' ? 'text-muted-foreground' : 'font-medium'}
      >
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{label} : tous</SelectItem>
        {options.map(([v, l]) => (
          <SelectItem key={v} value={v}>
            {l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** The filter bar. */
export function FeedbackFilterBar({
  filters,
  onChange,
  workspace,
  shown,
  total,
}: {
  filters: FeedbackFilters;
  onChange: (filters: FeedbackFilters) => void;
  workspace: Workspace | undefined;
  shown: number;
  total: number;
}) {
  const set = (key: keyof FeedbackFilters) => (value: string) =>
    onChange({ ...filters, [key]: value });
  const active = Object.entries(filters).some(([k, v]) =>
    k === 'search' ? v !== '' : v !== 'all',
  );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search
            className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={filters.search}
            onChange={(e) => set('search')(e.target.value)}
            placeholder="Chercher dans les retours…"
            aria-label="Chercher dans les retours"
            className="h-8 pl-8"
          />
        </div>
        <FilterSelect
          label="Canal"
          value={filters.channel}
          onChange={set('channel')}
          options={CHANNELS.map((c) => [c, CHANNEL_LABEL[c]])}
        />
        <FilterSelect
          label="Type"
          value={filters.type}
          onChange={set('type')}
          options={FEEDBACK_TYPES.map((t) => [t, TYPE_LABEL[t]])}
        />
        <FilterSelect
          label="Urgence"
          value={filters.urgency}
          onChange={set('urgency')}
          options={[...URGENCIES].reverse().map((u) => [u, URGENCY_LABEL[u]])}
        />
        <FilterSelect
          label="Sentiment"
          value={filters.sentiment}
          onChange={set('sentiment')}
          options={['-2', '-1', '0', '1', '2'].map((s) => [s, SENTIMENT_LABEL[s] ?? s])}
        />
        <FilterSelect
          label="Zone"
          value={filters.area}
          onChange={set('area')}
          options={(workspace?.product.areas ?? []).map((a) => [a.id, a.label])}
        />
        <FilterSelect
          label="Plan"
          value={filters.plan}
          onChange={set('plan')}
          options={PLAN_IDS.map((p) => [p, PLAN_LABEL[p]])}
        />
        <FilterSelect
          label="Compte"
          value={filters.account}
          onChange={set('account')}
          options={(workspace?.accounts ?? []).map((a) => [a.id, a.name])}
        />
        <FilterSelect
          label="État"
          value={filters.state}
          onChange={set('state')}
          options={[
            ['pending', 'Pas encore analysés'],
            ['analyzed', 'Analysés'],
            ['no-need', 'Sans besoin'],
            ['injection', 'Consigne ignorée'],
            ['live', 'Arrivés en direct'],
          ]}
        />
        {active ? (
          <Button variant="ghost" size="sm" onClick={() => onChange(NO_FILTER)}>
            <X aria-hidden />
            Effacer les filtres
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {shown === total ? plural(total, 'retour') : `${plural(shown, 'retour')} sur ${total}`}
      </p>
    </div>
  );
}

/** First words of a feedback, for the list. */
function preview(row: FeedbackRow): string {
  const subject = 'subject' in row.feedback.meta ? row.feedback.meta.subject : '';
  const text = row.feedback.text.replace(/\s+/g, ' ').trim();
  const first = subject || text;
  return first.length > 110 ? `${first.slice(0, 109)}…` : first || '(vide)';
}

/** The table of the inbox. */
export function FeedbackTable({
  rows,
  workspace,
  needLabels,
  onOpen,
}: {
  rows: readonly FeedbackRow[];
  workspace: Workspace | undefined;
  needLabels: ReadonlyMap<string, string>;
  onOpen: (id: string) => void;
}) {
  const accounts = useMemo(
    () => new Map((workspace?.accounts ?? []).map((a) => [a.id, a])),
    [workspace],
  );
  const prospects = useMemo(
    () => new Map((workspace?.prospects ?? []).map((p) => [p.id, p])),
    [workspace],
  );
  const [limit, setLimit] = useState(80);
  const shown = rows.slice(0, limit);
  return (
    <div className="rounded-xl ring-1 ring-foreground/10">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-28">Reçu</TableHead>
            <TableHead>Compte</TableHead>
            <TableHead className="w-full min-w-64">Message</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Urgence</TableHead>
            <TableHead>Sentiment</TableHead>
            <TableHead>Besoin</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((row) => {
            const { feedback, analysis, needIds } = row;
            const account = feedback.accountId ? accounts.get(feedback.accountId) : undefined;
            const prospect = feedback.prospectId ? prospects.get(feedback.prospectId) : undefined;
            return (
              <TableRow
                key={feedback.id}
                className="cursor-pointer"
                onClick={() => onOpen(feedback.id)}
                data-testid="feedback-row"
              >
                <TableCell className="align-top text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                  {formatReceived(feedback.receivedAt)}
                  <div>{CHANNEL_LABEL[feedback.channel]}</div>
                </TableCell>
                <TableCell className="align-top text-xs">
                  {account ? (
                    <>
                      <div className="max-w-40 truncate font-medium" title={account.name}>
                        {account.name}
                      </div>
                      <span className="text-muted-foreground">{PLAN_LABEL[account.plan]}</span>
                    </>
                  ) : prospect ? (
                    <>
                      <div className="max-w-40 truncate font-medium">{prospect.name}</div>
                      <span className="text-muted-foreground">prospect</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="align-top whitespace-normal">
                  <button
                    type="button"
                    className="text-left text-sm hover:underline"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(feedback.id);
                    }}
                  >
                    {preview(row)}
                  </button>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {feedback.live ? <Badge variant="outline">direct</Badge> : null}
                    {analysis?.signals.includes('injection') ? (
                      <Badge variant="destructive">
                        <Ban aria-hidden />
                        consigne ignorée
                      </Badge>
                    ) : null}
                    {analysis?.signals.includes('churn_risk') ? (
                      <Badge variant="secondary">risque de départ</Badge>
                    ) : null}
                    {analysis?.signals.includes('sales_blocker') ? (
                      <Badge variant="secondary">bloque une vente</Badge>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell className="align-top">
                  {analysis ? (
                    <TypeBadge type={analysis.type} />
                  ) : (
                    <span className="text-xs text-muted-foreground">à analyser</span>
                  )}
                </TableCell>
                <TableCell className="align-top text-sm">
                  {analysis ? <UrgencyText urgency={analysis.urgency} /> : null}
                </TableCell>
                <TableCell className="align-top text-sm">
                  {analysis ? <SentimentText sentiment={analysis.sentiment} /> : null}
                </TableCell>
                <TableCell className="max-w-48 align-top text-xs whitespace-normal">
                  {needIds.map((id) => (
                    <div key={id} className="truncate" title={needLabels.get(id)}>
                      {needLabels.get(id) ?? id}
                    </div>
                  ))}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {rows.length > limit ? (
        <div className="border-t p-2 text-center">
          <Button variant="ghost" size="sm" onClick={() => setLimit((l) => l + 100)}>
            Afficher {plural(Math.min(100, rows.length - limit), 'retour')} de plus (
            {plural(rows.length - limit, 'restant')})
          </Button>
        </div>
      ) : null}
    </div>
  );
}

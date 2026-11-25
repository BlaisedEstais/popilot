/**
 * Feedbacks (bloc « Comprendre »): the inbox. Every feedback with its analysis, filters, and the
 * detail of one feedback (`?fb=FB-0042`): the original text with its quotes, the analysis and its
 * justification, the masked version the model saw. « Tout analyser » and « Coller un message »
 * run as long tasks, with their progress and cost; « Courrier du jour » brings the arrivals of the
 * demo in and shows each of them, then what moved in the ranking.
 */
import { ClipboardPaste, Inbox, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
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
  useFeedbacks,
  useImportSources,
  useNeeds,
} from '../features/comprendre/api.ts';
import { FeedbackDetail } from '../features/comprendre/feedback-detail.tsx';
import {
  FeedbackFilterBar,
  type FeedbackFilters,
  FeedbackTable,
  filterRows,
  NO_FILTER,
} from '../features/comprendre/feedback-list.tsx';
import { plural } from '../features/comprendre/labels.ts';
import { PasteSheet } from '../features/comprendre/paste-sheet.tsx';
import { CourrierButton, CourrierCard } from '../features/courrier/courrier-card.tsx';
import { JobPanel } from '../features/jobs/job-panel.tsx';

const page = NAV_ITEMS[1] as (typeof NAV_ITEMS)[number];

/** Page « Feedbacks ». */
export function FeedbacksPage() {
  const [params, setParams] = useSearchParams();
  const openId = params.get('fb');
  const feedbacks = useFeedbacks();
  const needs = useNeeds();
  const workspace = useWorkspace();
  const tracker = useComprendreJob();
  const importer = useImportSources();
  const [filters, setFilters] = useState<FeedbackFilters>(NO_FILTER);
  const [pasteOpen, setPasteOpen] = useState(false);
  const busy = tracker.running || tracker.starting;

  const rows = feedbacks.data?.items ?? [];
  const shown = useMemo(
    () => filterRows(rows, filters, workspace.data),
    [rows, filters, workspace.data],
  );
  const needLabels = useMemo(
    () => new Map((needs.data?.needs ?? []).map((n) => [n.id, n.label])),
    [needs.data],
  );
  const open = openId ? rows.find((r) => r.feedback.id === openId) : undefined;
  const summary = feedbacks.data?.summary;

  const openFeedback = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('fb', id);
    else next.delete('fb');
    setParams(next, { replace: id === null });
  };

  const actions = (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" onClick={() => setPasteOpen(true)} disabled={busy}>
        <ClipboardPaste aria-hidden />
        Coller un message
      </Button>
      {(summary?.total ?? 0) > 0 ? <CourrierButton /> : null}
      <Button
        size="sm"
        onClick={() => tracker.start(() => comprendreApi.analyzeAll(false))}
        disabled={busy}
        data-testid="analyze-all"
      >
        <Sparkles aria-hidden />
        Tout analyser
      </Button>
    </div>
  );

  return (
    <>
      <PageHeader page={page} actions={actions} />
      <CourrierCard />
      {tracker.job ? (
        <JobPanel job={tracker.job} onCancel={tracker.cancel} onClose={tracker.dismiss} />
      ) : null}

      {feedbacks.isPending ? (
        <div className="space-y-3">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      ) : feedbacks.isError ? (
        <ErrorState error={feedbacks.error} onRetry={() => void feedbacks.refetch()} />
      ) : rows.length === 0 ? (
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Inbox className="size-4 text-muted-foreground" aria-hidden />
              Aucun retour importé
            </CardTitle>
            <CardDescription>
              {summary?.notImported
                ? `${plural(summary.notImported, 'retour')} de démo attendent : mails, tickets, commentaires, réponses NPS et notes commerciales des dix dernières semaines.`
                : 'Collez un message pour commencer.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button
              onClick={() => importer.mutate()}
              disabled={importer.isPending || busy}
              data-testid="import-sources"
            >
              <Inbox aria-hidden />
              Importer les retours (sans appel au modèle)
            </Button>
            <Button
              variant="outline"
              onClick={() => tracker.start(() => comprendreApi.analyzeAll(false))}
              disabled={busy}
            >
              <Sparkles aria-hidden />
              Importer et tout analyser
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {summary && summary.analyzed < summary.total && !tracker.running ? (
            <Card size="sm" className="border-amber-200 bg-amber-50/50">
              <CardContent className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  {plural(summary.total - summary.analyzed, 'retour')} pas encore analysé
                  {summary.total - summary.analyzed >= 2 ? 's' : ''} : type, urgence, demandes et
                  citations, puis regroupement en besoins.
                </span>
                <Button
                  size="sm"
                  onClick={() => tracker.start(() => comprendreApi.analyzeAll(false))}
                  disabled={busy}
                >
                  <Sparkles aria-hidden />
                  Tout analyser
                </Button>
              </CardContent>
            </Card>
          ) : null}
          <FeedbackFilterBar
            filters={filters}
            onChange={setFilters}
            workspace={workspace.data}
            shown={shown.length}
            total={rows.length}
          />
          <FeedbackTable
            rows={shown}
            workspace={workspace.data}
            needLabels={needLabels}
            onOpen={openFeedback}
          />
        </>
      )}

      <DetailSheet
        open={open !== undefined}
        onClose={() => openFeedback(null)}
        className="w-full p-0 data-[side=right]:sm:max-w-2xl"
        // The first focusable element is an « IA » mark: focusing it would open its tooltip.
        autoFocus={false}
      >
        {open ? (
          <FeedbackDetail
            row={open}
            workspace={workspace.data}
            needs={needs.data}
            busy={busy}
            onReanalyze={() => tracker.start(() => comprendreApi.reanalyze(open.feedback.id))}
          />
        ) : null}
      </DetailSheet>
      <PasteSheet
        open={pasteOpen}
        onOpenChange={setPasteOpen}
        workspace={workspace.data}
        busy={busy}
        onSubmit={(message) => tracker.start(() => comprendreApi.paste(message))}
      />
    </>
  );
}

/**
 * Stories (bloc « Formaliser »): the user stories ready for the team. From an item (a need that
 * no backlog item covers yet, or a backlog item), Boussole writes the story, has it reviewed,
 * revises it once and checks it; the PO reads it section by section, edits or has a section
 * written again, validates it, and exports it (Markdown, Gherkin, CSV for Jira, JSON).
 * Deep links: `?story=US-001` opens a story, `?item=JAL-134` offers to write the story of an item
 * (for the « Priorisation » page), `?run=…` follows a writing chain.
 */

import { isJobActive } from '@popilot/core/job.ts';
import type { DraftRequest } from '@popilot/core/stories/api.ts';
import { exportFileName, storiesToJiraCsv } from '@popilot/core/stories/export.ts';
import { FileSpreadsheet, Lightbulb, PenLine } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDuration, formatUsd } from '@/lib/format';
import { useWorkspace } from '@/lib/queries';
import { NAV_ITEMS } from '../app/navigation.ts';
import { ErrorState, PageHeader } from '../components/page.tsx';
import { storyIdOf, useRun, useStartRun, useStories } from '../features/formaliser/api.ts';
import { CandidatePicker, CandidateRow } from '../features/formaliser/candidate-picker.tsx';
import { RunProgress } from '../features/formaliser/run-progress.tsx';
import { StoryDetail } from '../features/formaliser/story-detail.tsx';
import { StoryList } from '../features/formaliser/story-list.tsx';

const page = NAV_ITEMS[4] as (typeof NAV_ITEMS)[number];

function downloadCsv(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/** Page « Stories ». */
export function StoriesPage() {
  const [params, setParams] = useSearchParams();
  const storyId = params.get('story');
  const runId = params.get('run');
  const itemParam = params.get('item');
  const stories = useStories();
  const workspace = useWorkspace();
  const [pickerOpen, setPickerOpen] = useState(false);
  const lastRequest = useRef<DraftRequest | null>(null);
  const start = useStartRun((run) => setParams({ run: run.id }));
  // A chain started elsewhere (another tab, before a reload) is shown too, without being followed.
  const ongoing = (stories.data?.jobs ?? []).find(
    (j) => isJobActive(j) && j.kind === 'formaliser.draft',
  );
  const run = useRun(runId ?? ongoing?.id ?? null);

  // A writing chain followed from this page opens its story when it ends.
  const finished = runId !== null && run.data?.status === 'succeeded' ? run.data : null;
  useEffect(() => {
    const storyId = storyIdOf(finished);
    if (!finished || !storyId) return;
    const ms =
      finished.finishedAt && finished.startedAt
        ? Date.parse(finished.finishedAt) - Date.parse(finished.startedAt)
        : 0;
    toast.success(
      `Story ${storyId} rédigée en ${formatDuration(ms)} (${formatUsd(finished.cost.usd)}).`,
    );
    setParams({ story: storyId });
  }, [finished, setParams]);

  const running = useMemo(
    () => (stories.data?.jobs ?? []).filter((j) => isJobActive(j)),
    [stories.data],
  );
  const busy =
    start.isPending || (run.data !== undefined && isJobActive(run.data)) || running.length > 0;
  const draft = (request: DraftRequest) => {
    lastRequest.current = request;
    setPickerOpen(false);
    start.mutate(
      { kind: 'draft', body: request },
      {
        onError: (error) =>
          toast.error(error instanceof Error ? error.message : 'Rédaction impossible.'),
      },
    );
  };

  if (stories.isPending || workspace.isPending) {
    return (
      <>
        <PageHeader page={page} />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </>
    );
  }
  if (stories.isError)
    return <ErrorState error={stories.error} onRetry={() => void stories.refetch()} />;
  if (workspace.isError)
    return <ErrorState error={workspace.error} onRetry={() => void workspace.refetch()} />;

  const { candidates, data } = stories.data;
  const all = stories.data.stories;
  const story = storyId ? all.find((s) => s.id === storyId) : undefined;
  const ws = workspace.data;
  const exportable = all.filter((s) => s.status !== 'sketch');
  const itemCandidate = itemParam ? candidates.find((c) => c.itemId === itemParam) : undefined;

  return (
    <>
      <PageHeader
        page={page}
        actions={
          <div className="flex flex-wrap gap-2">
            {exportable.length > 0 ? (
              <Button
                variant="outline"
                onClick={() =>
                  downloadCsv(
                    exportFileName({ id: 'stories', title: ws.company.name }, 'csv'),
                    storiesToJiraCsv(exportable, {
                      personas: ws.personas,
                      backlog: ws.backlog,
                      team: ws.team,
                    }),
                  )
                }
              >
                <FileSpreadsheet aria-hidden />
                Tout exporter pour Jira
              </Button>
            ) : null}
            <Button onClick={() => setPickerOpen(true)} disabled={busy}>
              <PenLine aria-hidden />
              Rédiger une story
            </Button>
          </div>
        }
      />

      <Sheet open={pickerOpen} onOpenChange={setPickerOpen}>
        <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>Rédiger une story</SheetTitle>
            <SheetDescription>
              Choisissez l’item à formaliser. Boussole rédige la story à partir des verbatims et des
              stories de référence de l’équipe, la fait relire, la révise une fois et la contrôle (1
              à 3 minutes).
            </SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            <CandidatePicker
              candidates={candidates}
              busy={busy}
              onDraft={(itemId) => draft({ itemId })}
            />
          </div>
        </SheetContent>
      </Sheet>

      {data.needs === 0 ? (
        <Card size="sm" className="border-dashed">
          <CardContent className="flex items-start gap-2 text-sm text-muted-foreground">
            <Lightbulb className="mt-0.5 size-4 shrink-0" aria-hidden />
            Aucun besoin analysé pour l’instant : une story partira de la description de l’item du
            backlog, sans verbatim client. Analysez d’abord les feedbacks pour la fonder sur des
            preuves.
          </CardContent>
        </Card>
      ) : null}

      {runId && run.isError ? (
        <ErrorState error={run.error} onRetry={() => void run.refetch()} />
      ) : null}
      {run.data && run.data.status !== 'succeeded' ? (
        <RunProgress
          run={run.data}
          {...(lastRequest.current
            ? { onRetry: () => draft(lastRequest.current as DraftRequest) }
            : {})}
        />
      ) : null}

      {itemCandidate && !storyId ? (
        <Card>
          <CardHeader>
            <CardTitle>Item choisi depuis la priorisation</CardTitle>
          </CardHeader>
          <CardContent>
            <ul>
              <CandidateRow
                candidate={itemCandidate}
                busy={busy}
                onDraft={(itemId) => draft({ itemId })}
              />
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {storyId ? (
        story ? (
          <StoryDetail
            story={story}
            workspace={ws}
            busy={busy}
            onRedraft={() =>
              draft(story.status === 'sketch' ? { storyId: story.id } : { itemId: story.itemId })
            }
          />
        ) : stories.isFetching ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <ErrorState error={new Error(`Story introuvable : ${storyId}.`)} />
        )
      ) : all.length > 0 ? (
        <StoryList stories={all} />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Aucune story pour l’instant</CardTitle>
            <CardDescription>
              Choisissez un item : Boussole rédige la story (« En tant que… je veux… afin de… »,
              critères en Gherkin, estimation par comparaison aux stories de l’équipe), la fait
              relire, la révise et la contrôle. Vous la relisez, la modifiez et la validez.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <ul className="space-y-2">
              {candidates.slice(0, 3).map((c) => (
                <CandidateRow
                  key={c.itemId}
                  candidate={c}
                  busy={busy}
                  onDraft={(itemId) => draft({ itemId })}
                />
              ))}
            </ul>
            <Button variant="outline" size="sm" onClick={() => setPickerOpen(true)}>
              Voir tous les items ({candidates.length})
            </Button>
          </CardContent>
        </Card>
      )}
    </>
  );
}

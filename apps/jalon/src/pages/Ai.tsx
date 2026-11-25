/**
 * Jalon IA (beta): the three AI features of Jalon (`ai-features.json`), each one shown working on
 * the organisation's data. They are computed by rule in this demo (a tool never calls the model),
 * and say « bêta » as the product does.
 */
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  cn,
  EmptyState,
  IconChip,
  PageHeader,
  Skeleton,
} from '@popilot/ui';
import { AlarmClock, CircleCheck, ListTree, ScrollText, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useJalon } from '../App.tsx';
import { useApi } from '../lib/api.ts';
import { shortDate } from '../lib/labels.ts';
import { linkProps } from '../lib/router.ts';
import type { ProgressSummary, SlippageAlert, SplitSuggestions } from '../lib/types.ts';

const ICONS = { 'IA-01': ScrollText, 'IA-02': ListTree, 'IA-03': AlarmClock } as const;

export function AiPage() {
  const { data, go } = useJalon();
  const active = data.projects.filter((p) => p.status === 'active' && p.id !== '9106');
  const [project, setProject] = useState(active[0]?.id ?? '9101');
  const [task, setTask] = useState('9101-009');
  const summary = useApi<ProgressSummary>(`ai/summary?project=${project}`);
  const slippage = useApi<{ alerts: SlippageAlert[] }>('ai/slippage');
  const split = useApi<SplitSuggestions>(`ai/split?task=${task}`);
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        eyebrow={
          <span className="inline-flex items-center gap-1.5 text-violet-700">
            <Sparkles className="size-3.5" /> Inclus dans les plans Business et Enterprise
          </span>
        }
        title="Jalon IA"
        description="Des aides pour piloter vos projets, calculées sur vos tâches. Rien n’est partagé avec vos clients, rien n’est créé sans votre accord."
      />
      <div className="space-y-5 px-8 pb-24">
        <div className="grid grid-cols-3 gap-4">
          {data.aiFeatures.map((f) => {
            const Icon = ICONS[f.id as keyof typeof ICONS] ?? Sparkles;
            return (
              <Card key={f.id} className="p-5">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-violet-700 text-white">
                    <Icon className="size-[18px]" />
                  </span>
                  <h2 className="flex-1 font-display text-[15px] font-semibold">{f.name}</h2>
                  <Badge tone={f.status === 'beta' ? 'violet' : 'success'} size="sm">
                    {f.status === 'beta' ? 'bêta' : 'disponible'}
                  </Badge>
                </div>
                <p className="mt-2.5 text-[13px] leading-relaxed text-secondary-foreground">
                  {f.description}
                </p>
                <p className="mt-2 text-[12px] text-muted-foreground">
                  Depuis le {shortDate(f.since)}
                </p>
              </Card>
            );
          })}
        </div>
        <div className="grid grid-cols-12 gap-5">
          <Card className="col-span-12 xl:col-span-7">
            <CardHeader
              icon={<IconChip icon={ScrollText} hue="violet" size="sm" />}
              title="Résumé d’avancement de la semaine"
              description="Pour l’équipe : terminé, en cours, bloquant, jalons à venir"
              actions={
                <select
                  aria-label="Projet"
                  value={project}
                  onChange={(e) => setProject(e.target.value)}
                  className="h-8 max-w-[260px] rounded-lg border border-border bg-card px-2 text-[13px]"
                >
                  {active.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              }
            />
            <CardContent className="pb-5">
              {summary.data ? (
                <div className="rounded-2xl border border-violet-200 bg-violet-50/50 p-4">
                  <ul className="space-y-2 text-[13.5px] leading-relaxed">
                    {summary.data.lines.map((line) => (
                      <li key={line} className="flex gap-2.5">
                        <span className="mt-2 size-1.5 shrink-0 rounded-full bg-violet-500" />
                        {line}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-[12px] text-violet-900/70">{summary.data.note}</p>
                </div>
              ) : (
                <Skeleton className="h-36" />
              )}
            </CardContent>
          </Card>
          <Card className="col-span-12 xl:col-span-5">
            <CardHeader
              icon={<IconChip icon={AlarmClock} hue="rose" size="sm" />}
              title="Alertes de glissement"
              description="Les jalons qu’une tâche en retard ou bloquée menace, en suivant les liens"
            />
            <CardContent className="space-y-3 pb-5">
              {slippage.data?.alerts.length === 0 ? (
                <EmptyState compact icon={CircleCheck} hue="emerald" title="Aucun jalon menacé" />
              ) : null}
              {slippage.data?.alerts.map((a) => (
                <a
                  key={a.milestone.id}
                  {...linkProps(go, `/projets/${a.projectId}/gantt`)}
                  className="block rounded-xl border border-danger-line bg-danger-soft/50 p-3.5 hover:bg-danger-soft"
                >
                  <p className="text-[13px] font-semibold text-danger-ink">
                    {a.milestone.title} · {shortDate(a.milestone.date)}
                  </p>
                  <p className="text-[12px] text-muted-foreground">{a.projectName}</p>
                  <ul className="mt-1.5 space-y-0.5 text-[12.5px]">
                    {a.causes.map((c) => (
                      <li key={c.id}>
                        ↳ {c.title} : {c.reason}
                      </li>
                    ))}
                  </ul>
                </a>
              )) ?? <Skeleton className="h-24" />}
            </CardContent>
          </Card>
        </div>
        <Card>
          <CardHeader
            icon={<IconChip icon={ListTree} hue="violet" size="sm" />}
            title="Découper une tâche en sous-tâches"
            description="Choisissez une tâche : Jalon IA propose des étapes, à garder ou retirer"
          />
          <CardContent className="grid grid-cols-12 gap-5 pb-5">
            <div className="col-span-5 max-h-[300px] space-y-1 overflow-y-auto pr-2">
              {data.tasks
                .filter((t) => !t.milestone && t.status !== 'done')
                .slice(0, 14)
                .map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTask(t.id)}
                    className={cn(
                      'block w-full truncate rounded-lg px-3 py-2 text-left text-[13px] hover:bg-accent',
                      task === t.id && 'bg-violet-50 font-semibold text-violet-800',
                    )}
                  >
                    {t.title}
                  </button>
                ))}
            </div>
            <div className="col-span-7 rounded-2xl border border-violet-200 bg-violet-50/50 p-4">
              {split.data ? (
                <>
                  <p className="text-[13px] font-semibold">{split.data.title}</p>
                  <ol className="mt-2.5 space-y-1.5">
                    {split.data.steps.map((s, i) => (
                      <li key={s} className="flex items-center gap-2.5 text-[13px]">
                        <span className="inline-flex size-5 items-center justify-center rounded-full bg-violet-600 text-[11px] font-semibold text-white">
                          {i + 1}
                        </span>
                        {s}
                      </li>
                    ))}
                  </ol>
                  <p className="mt-3 text-[12px] text-violet-900/70">{split.data.note}</p>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="mt-3"
                    onClick={() => go(`/projets/${task.slice(0, 4)}/gantt`)}
                  >
                    Voir la tâche dans le planning
                  </Button>
                </>
              ) : (
                <Skeleton className="h-40" />
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

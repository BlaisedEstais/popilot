/**
 * What Jalon's API and MCP answer, computed from the state « avant » (`@popilot/world-data/jalon`,
 * in memory) and the world's tasks (SQLite): projects with their figures, tasks found, members,
 * and the three AI features of Jalon, computed by rule (a tool of the demo never calls the model:
 * the summary, the split and the alerts are deterministic, said so on screen as « bêta »).
 * Pure: tested on Node.
 */
import type { Jalon } from '@popilot/world-data/jalon';
import { addDays, frenchDate, mondayOf, TODAY } from './dates.ts';
import { type PlanningTask, planningOf } from './planning.ts';
import type { Task } from './store.ts';

type Project = Jalon['projects'][number];
type Member = Jalon['members'][number];

/** A project with the figures of its list. */
export interface ProjectSummary extends Project {
  readonly ownerName: string;
  /** Sample tasks late on the demo's day (not done, end passed). */
  readonly lateTasks: number;
  readonly blockedTasks: number;
  readonly nextMilestone: { id: string; title: string; date: string } | null;
  readonly hoursLogged: number;
}

function memberName(seed: Jalon, id: string | null): string {
  if (id === null) return 'personne';
  return seed.members.find((m) => m.id === id)?.name ?? id;
}

export function isLate(t: Pick<Task, 'status' | 'endDate'>, today = TODAY): boolean {
  return t.status !== 'done' && t.endDate < today;
}

export function projectSummaries(seed: Jalon, tasks: readonly Task[]): ProjectSummary[] {
  return seed.projects.map((p) => {
    const own = tasks.filter((t) => t.projectId === p.id);
    const milestone = own
      .filter((t) => t.milestone && t.status !== 'done' && t.endDate >= TODAY)
      .sort((a, b) => (a.endDate < b.endDate ? -1 : 1))[0];
    return {
      ...p,
      ownerName: memberName(seed, p.ownerId),
      lateTasks: own.filter((t) => isLate(t)).length,
      blockedTasks: own.filter((t) => t.status === 'blocked').length,
      nextMilestone: milestone
        ? { id: milestone.id, title: milestone.title, date: milestone.endDate }
        : null,
      hoursLogged: seed.timeEntries
        .filter((e) => e.projectId === p.id)
        .reduce((s, e) => s + e.hours, 0),
    };
  });
}

/** Everything the front needs to draw Jalon, in one answer. */
export function bootstrap(seed: Jalon, tasks: readonly Task[]) {
  return {
    today: TODAY,
    organization: seed.organization,
    members: seed.members,
    projects: projectSummaries(seed, tasks),
    tasks,
    timeEntries: seed.timeEntries,
    workload: seed.workload,
    dashboards: seed.dashboards,
    settings: seed.settings,
    aiFeatures: seed.aiFeatures,
    feedbackWidget: seed.feedbackWidget,
    statusBanner: seed.statusBanner,
    whatsNew: seed.whatsNew,
  };
}

/** Tasks matching a search (title, words in any order, accents ignored) and filters. */
export function searchTasks(
  tasks: readonly Task[],
  filters: { q?: string; projectId?: string; status?: string; assigneeId?: string },
): Task[] {
  const words = fold(filters.q ?? '')
    .split(/\s+/)
    .filter(Boolean);
  return tasks.filter(
    (t) =>
      (filters.projectId === undefined || t.projectId === filters.projectId) &&
      (filters.status === undefined || t.status === filters.status) &&
      (filters.assigneeId === undefined || t.assigneeId === filters.assigneeId) &&
      words.every((w) => fold(`${t.title} ${t.labels.join(' ')} ${t.id}`).includes(w)),
  );
}

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** A project, its tasks and its people. */
export function projectDetail(seed: Jalon, tasks: readonly Task[], id: string) {
  const summary = projectSummaries(seed, tasks).find((p) => p.id === id);
  if (!summary) return null;
  const people = (ids: readonly string[]) =>
    ids.map((m) => seed.members.find((x) => x.id === m)).filter((m): m is Member => !!m);
  return {
    project: summary,
    tasks: tasks.filter((t) => t.projectId === id),
    members: people(summary.memberIds),
    guests: people(summary.guestIds),
  };
}

// --- The AI features of Jalon (IA-01 to IA-03), by rule -----------------------------------------

/** IA-01 « Résumé d'avancement »: the week of a project, as a short internal summary. */
export function progressSummary(seed: Jalon, tasks: readonly Task[], projectId: string) {
  const project = seed.projects.find((p) => p.id === projectId);
  if (!project) return null;
  const week = mondayOf(TODAY);
  const own = tasks.filter((t) => t.projectId === projectId);
  const doneThisWeek = own.filter(
    (t) => t.status === 'done' && t.endDate >= week && t.endDate <= TODAY,
  );
  const running = own.filter((t) => t.status === 'in_progress');
  const blocked = own.filter((t) => t.status === 'blocked');
  const late = own.filter((t) => isLate(t));
  const milestones = own
    .filter(
      (t) =>
        t.milestone && t.status !== 'done' && t.endDate >= TODAY && t.endDate <= addDays(TODAY, 45),
    )
    .sort((a, b) => (a.endDate < b.endDate ? -1 : 1));
  const hours = seed.timeEntries
    .filter((e) => e.projectId === projectId && e.date >= week && e.date <= TODAY)
    .reduce((s, e) => s + e.hours, 0);
  const lines: string[] = [];
  lines.push(
    doneThisWeek.length > 0
      ? `Terminé cette semaine : ${doneThisWeek.map((t) => t.title).join(' ; ')}.`
      : 'Aucune tâche terminée cette semaine.',
  );
  if (running.length > 0)
    lines.push(
      `En cours : ${running.map((t) => `${t.title} (${memberName(seed, t.assigneeId)})`).join(' ; ')}.`,
    );
  if (blocked.length > 0)
    lines.push(
      `Point bloquant : ${blocked.map((t) => `${t.title}, prévue jusqu’au ${frenchDate(t.endDate)}`).join(' ; ')}.`,
    );
  if (late.length > 0) lines.push(`En retard : ${late.map((t) => t.title).join(' ; ')}.`);
  if (milestones.length > 0)
    lines.push(
      `Prochains jalons : ${milestones.map((t) => `${t.title} le ${frenchDate(t.endDate)}`).join(' ; ')}.`,
    );
  lines.push(`${hours} h saisies depuis lundi.`);
  return {
    projectId,
    projectName: project.name,
    week,
    lines,
    counts: {
      done: doneThisWeek.length,
      running: running.length,
      blocked: blocked.length,
      late: late.length,
    },
    note: 'Résumé interne, calculé depuis les tâches du projet (bêta) ; il ne se partage pas avec un client.',
  };
}

/** IA-03 « Alerte de glissement des jalons »: the milestones a late or blocked task threatens. */
export function slippageAlerts(seed: Jalon, tasks: readonly Task[]) {
  const alerts: {
    projectId: string;
    projectName: string;
    milestone: { id: string; title: string; date: string };
    causes: { id: string; title: string; status: string; endDate: string; reason: string }[];
  }[] = [];
  for (const project of seed.projects.filter((p) => p.status === 'active')) {
    const planning = planningOf(project, tasks);
    const byId = new Map(planning.tasks.map((t) => [t.id, t]));
    for (const m of planning.tasks.filter(
      (t) => t.milestone && t.status !== 'done' && t.endDate >= TODAY,
    )) {
      const causes = new Map<string, PlanningTask>();
      const queue = [...m.dependencies];
      const seen = new Set<string>();
      while (queue.length > 0) {
        const id = queue.shift() as string;
        if (seen.has(id)) continue;
        seen.add(id);
        const t = byId.get(id);
        if (!t) continue;
        if (t.status === 'blocked' || isLate(t)) causes.set(t.id, t);
        queue.push(...t.dependencies);
      }
      if (causes.size > 0)
        alerts.push({
          projectId: project.id,
          projectName: project.name,
          milestone: { id: m.id, title: m.title, date: m.endDate },
          causes: [...causes.values()].map((t) => ({
            id: t.id,
            title: t.title,
            status: t.status,
            endDate: t.endDate,
            reason:
              t.status === 'blocked' ? 'bloquée' : `en retard depuis le ${frenchDate(t.endDate)}`,
          })),
        });
    }
  }
  return alerts.sort((a, b) => (a.milestone.date < b.milestone.date ? -1 : 1));
}

const SPLITS: { match: RegExp; steps: string[] }[] = [
  {
    match: /menuiserie/i,
    steps: [
      'Valider les plans de menuiserie avec l’architecte',
      'Passer la commande au fournisseur',
      'Confirmer la date de livraison',
      'Réceptionner et contrôler les menuiseries',
      'Poser et régler',
      'Lever les réserves',
    ],
  },
  {
    match: /cloison|doublage/i,
    steps: [
      'Implanter les cloisons (traçage au sol)',
      'Poser les rails et montants',
      'Passer les gaines avant fermeture',
      'Fermer et poser l’isolant',
      'Bandes et joints',
      'Contrôle de planéité',
    ],
  },
  {
    match: /plomberie|chauffage/i,
    steps: [
      'Réseaux d’alimentation',
      'Évacuations',
      'Essais de pression',
      'Pose des radiateurs',
      'Raccordement des appareils sanitaires',
      'Mise en service',
    ],
  },
  {
    match: /électricit/i,
    steps: [
      'Gaines et boîtiers',
      'Tirage des câbles',
      'Tableau électrique',
      'Appareillage',
      'Autocontrôle',
      'Visite Consuel',
    ],
  },
  {
    match: /plan|étude|note/i,
    steps: [
      'Rassembler les données d’entrée',
      'Produire une première version',
      'Revue interne',
      'Corrections',
      'Diffusion pour visa',
    ],
  },
  {
    match: /réunion|point|visite/i,
    steps: [
      'Préparer l’ordre du jour',
      'Mettre à jour le planning',
      'Tenir la réunion',
      'Diffuser le compte rendu',
    ],
  },
];

/** IA-02 « Découper une tâche en sous-tâches »: a list of steps for a task, each one to keep or drop. */
export function splitSuggestions(task: Pick<Task, 'id' | 'title'>) {
  const found = SPLITS.find((s) => s.match.test(task.title));
  return {
    taskId: task.id,
    title: task.title,
    steps: found?.steps ?? [
      'Préparer',
      'Commander ce qu’il faut',
      'Réaliser',
      'Contrôler',
      'Réceptionner',
    ],
    note: 'Proposition à garder ou retirer étape par étape (bêta) ; rien n’est créé sans votre accord.',
  };
}

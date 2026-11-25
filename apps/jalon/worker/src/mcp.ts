/**
 * Jalon's MCP (`/jalon/mcp` at the gateway): what the PO's Claude Code reads of the product as it
 * is (projects, planning, tasks, settings and what does not exist yet, permissions, the incident
 * banner, the release notes) and the one write a PO may need (a task's status, column, dates or
 * assignee). The same answers as the HTTP API, as JSON text.
 */
import { type McpServerInfo, McpToolError, mcpTool } from '@popilot/worker-kit/mcp';
import { jalon } from '@popilot/world-data/jalon';
import { z } from 'zod';
import { planningOf } from './planning.ts';
import type { Task, TaskPatch, TaskUpdate } from './store.ts';
import {
  progressSummary,
  projectDetail,
  projectSummaries,
  searchTasks,
  slippageAlerts,
} from './views.ts';

/** What the MCP needs from the world (the Durable Object, or a store in the tests). */
export interface JalonAccess {
  tasks(): Promise<Task[]>;
  updateTask(id: string, patch: TaskPatch): Promise<TaskUpdate>;
}

const SETTINGS_SECTIONS = [
  'security',
  'guests',
  'notifications',
  'integrations',
  'api',
  'files',
  'gantt',
  'tasks',
  'search',
  'workload',
  'timeTracking',
  'mobile',
  'ai',
  'billing',
  'invitations',
] as const;

export function jalonMcp(access: JalonAccess): McpServerInfo {
  return {
    name: 'jalon',
    version: '2.0.1',
    instructions:
      'Jalon, le SaaS français de gestion de projet de la démo POpilot, vu depuis l’organisation de démonstration « Démo Jalon - BTP et études » (données fictives, au vendredi 27/11/2026). ' +
      'Ces outils lisent les projets, le planning (Gantt v2), les tâches, les réglages (dont ce qui n’existe pas encore : « not_available »), les droits par rôle, la bannière d’incident et les nouveautés ; update_task modifie une tâche. ' +
      'Recopie les chiffres tels qu’ils sont donnés et cite les identifiants (9101-015, IA-03).',
    tools: [
      mcpTool({
        name: 'list_projects',
        title: 'Projets',
        description:
          'Les projets de l’organisation, avec leur nombre de tâches, leur avancement, leurs tâches en retard ou bloquées et leur prochain jalon.',
        input: z.object({}),
        readOnly: true,
        run: async () =>
          projectSummaries(jalon, await access.tasks()).map((p) => ({
            id: p.id,
            name: p.name,
            client: p.client,
            status: p.status,
            startDate: p.startDate,
            endDate: p.endDate,
            taskCount: p.taskCount,
            progressPct: p.progressPct,
            mainView: p.mainView,
            lateTasks: p.lateTasks,
            blockedTasks: p.blockedTasks,
            nextMilestone: p.nextMilestone,
          })),
      }),
      mcpTool({
        name: 'get_project',
        title: 'Un projet',
        description: 'Un projet : sa fiche, ses tâches principales, ses membres et ses invités.',
        input: z.object({
          projectId: z.string().describe('Identifiant du projet, par exemple 9101'),
        }),
        readOnly: true,
        run: async ({ projectId }) => {
          const detail = projectDetail(jalon, await access.tasks(), projectId);
          if (!detail) throw new McpToolError(`Aucun projet « ${projectId} ».`);
          return detail;
        },
      }),
      mcpTool({
        name: 'get_planning',
        title: 'Planning d’un projet',
        description:
          'Le planning Gantt d’un projet : nombre de tâches et de liens, dates, lots, et les tâches de premier niveau (les tâches de détail sont comptées, pas listées).',
        input: z.object({ projectId: z.string() }),
        readOnly: true,
        run: async ({ projectId }) => {
          const project = jalon.projects.find((p) => p.id === projectId);
          if (!project) throw new McpToolError(`Aucun projet « ${projectId} ».`);
          const planning = planningOf(project, await access.tasks());
          return {
            ...planning,
            tasks: planning.tasks
              .filter((t) => t.parentId === null)
              .map(({ editable: _e, ...t }) => t),
            ganttEngine: jalon.settings.gantt,
          };
        },
      }),
      mcpTool({
        name: 'search_tasks',
        title: 'Chercher des tâches',
        description:
          'Les tâches dont le titre contient ces mots (accents ignorés), filtrées par projet, statut ou personne.',
        input: z.object({
          q: z.string().optional(),
          projectId: z.string().optional(),
          status: z.enum(['todo', 'in_progress', 'blocked', 'done']).optional(),
          assigneeId: z.string().optional(),
        }),
        readOnly: true,
        run: async (input) => searchTasks(await access.tasks(), input),
      }),
      mcpTool({
        name: 'update_task',
        title: 'Modifier une tâche',
        description:
          'Change le statut, la colonne Kanban, les dates (AAAA-MM-JJ) ou la personne d’une tâche ; les tâches qui en dépendent sont décalées comme dans le Gantt v2.',
        input: z.object({
          taskId: z.string(),
          status: z.enum(['todo', 'in_progress', 'blocked', 'done']).optional(),
          kanbanColumn: z.string().optional(),
          startDate: z.string().optional(),
          endDate: z.string().optional(),
          assigneeId: z.string().nullable().optional(),
        }),
        readOnly: false,
        run: async ({ taskId, ...patch }) => access.updateTask(taskId, patch),
      }),
      mcpTool({
        name: 'get_settings',
        title: 'Réglages et fonctions',
        description:
          'Les réglages de l’organisation et ce que Jalon sait faire ou non (« not_available » : la fonction n’existe pas encore). Sans section : tout.',
        input: z.object({ section: z.enum(SETTINGS_SECTIONS).optional() }),
        readOnly: true,
        run: ({ section }) =>
          section === undefined ? jalon.settings : { [section]: jalon.settings[section] },
      }),
      mcpTool({
        name: 'get_permissions',
        title: 'Rôles et droits',
        description:
          'Les quatre rôles fixes (propriétaire, administrateur, membre, invité) et la matrice des droits ; pas de rôles personnalisés.',
        input: z.object({}),
        readOnly: true,
        run: () => ({
          roles: jalon.settings.roles,
          permissions: jalon.settings.permissions,
          customRoles: jalon.settings.customRoles,
          guests: jalon.settings.guests,
        }),
      }),
      mcpTool({
        name: 'get_status',
        title: 'Incident et nouveautés',
        description:
          'La bannière d’incident affichée dans l’appli et les dernières nouveautés (versions et dates).',
        input: z.object({}),
        readOnly: true,
        run: () => ({ statusBanner: jalon.statusBanner, whatsNew: jalon.whatsNew }),
      }),
      mcpTool({
        name: 'ai_features',
        title: 'Fonctions IA de Jalon',
        description:
          'Les fonctions IA de Jalon, le résumé d’avancement d’un projet (IA-01) et les alertes de glissement des jalons (IA-03).',
        input: z.object({ projectId: z.string().optional() }),
        readOnly: true,
        run: async ({ projectId }) => {
          const tasks = await access.tasks();
          return {
            features: jalon.aiFeatures,
            summary: projectId ? progressSummary(jalon, tasks, projectId) : null,
            slippage: slippageAlerts(jalon, tasks),
          };
        },
      }),
    ],
  };
}

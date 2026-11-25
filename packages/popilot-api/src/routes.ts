/**
 * The routes of POpilot's API, as its Worker answers them (the gateway serves them under
 * `/popilot`): the contract in one table, for the orchestration chantier that implements it and
 * for the tests. Paths are the Worker's (`/api/…`); `:id` is a path parameter.
 *
 * V1 routes kept (served by the portage, V1 core types): `GET /api/prioritization`,
 * `PUT /api/prioritization/weights`, `POST /api/prioritization/snapshots`, `GET /api/ledger`,
 * `GET /api/copilot`, `POST /api/copilot` (AI SDK UI message stream).
 *
 * The gateway's own (outside `/popilot`): `POST /_world/reset` (« Réinitialiser »), and
 * `GET`, `POST`, `DELETE /_world/mcp-token` (the world's MCP token, portage).
 */
import type { z } from 'zod';
import { JournalPageSchema } from './live.ts';
import {
  AccessRequestSchema,
  AccessStatusSchema,
  ArrivalsSchema,
  CommentRequestSchema,
  CopilotQuestionsSchema,
  DashboardSchema,
  DraftEditSchema,
  GroupDetailSchema,
  GroupsSchema,
  GuardStatusSchema,
  LiveTestRequestSchema,
  LiveTestSchema,
  LiveTestStatusSchema,
  PrioritiesSchema,
  RejectRequestSchema,
  RequestDetailSchema,
  RequestsSchema,
  ReviewGroupSchema,
  ReviewSchema,
  ScenarioInfoSchema,
  SettingsSchema,
  SettingsUpdateSchema,
  TicketDetailSchema,
  TicketsSchema,
  ValidateRequestSchema,
} from './views.ts';

export interface RouteSpec {
  readonly method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  readonly path: string;
  readonly body?: z.ZodType;
  /** null: `204 No Content`. */
  readonly response: z.ZodType | null;
  readonly description: string;
}

/** POpilot's new routes (V2). Errors answer `{ error: { code, message } }` in French. */
export const ROUTES = {
  dashboard: {
    method: 'GET',
    path: '/api/dashboard',
    response: DashboardSchema,
    description: 'Le tableau de bord temps réel, au numéro `seq` du journal.',
  },
  journal: {
    method: 'GET',
    path: '/api/journal',
    response: JournalPageSchema,
    description:
      'Le journal numéroté après `?since=<seq>` (portage) : rattrapage après une coupure du WebSocket `/ws`. Les entrées du tableau de bord sont typées `popilot.<événement>` (`live.ts`).',
  },
  scenarios: {
    method: 'GET',
    path: '/api/scenarios',
    response: ScenarioInfoSchema.array(),
    description:
      'Les scénarios du test en direct (`@popilot/world-data/scenarios`) et la génération libre.',
  },
  liveTest: {
    method: 'GET',
    path: '/api/live-test',
    response: LiveTestStatusSchema,
    description: 'Le test en direct en cours (ou le dernier), et si le monde a déjà servi.',
  },
  startLiveTest: {
    method: 'POST',
    path: '/api/live-test',
    body: LiveTestRequestSchema,
    response: LiveTestSchema,
    description:
      'Lance un test en direct : le demandeur joue le scénario dans les outils. 409 `world_used` si le monde a déjà servi (réinitialiser d’abord), 403 `access_required` pour la génération libre ou un scénario non enregistré sans code, 429 `too_many` au-delà de quelques tests par heure et par monde (`?rythme=rapide` est réservé aux appels avec le code d’accès ou au smoke).',
  },
  arrivals: {
    method: 'GET',
    path: '/api/arrivals',
    response: ArrivalsSchema,
    description: '« Nouveaux retours » : ce qui est arrivé, ce que l’agent en a tiré.',
  },
  requests: {
    method: 'GET',
    path: '/api/requests',
    response: RequestsSchema,
    description: 'Les demandes, mot pour mot, les plus récentes d’abord.',
  },
  request: {
    method: 'GET',
    path: '/api/requests/:id',
    response: RequestDetailSchema,
    description: 'Une demande, sa source, son enrichissement, ses voisines du groupe.',
  },
  groups: {
    method: 'GET',
    path: '/api/groups',
    response: GroupsSchema,
    description: 'Les groupes de demandes (un besoin, dit par plusieurs).',
  },
  group: {
    method: 'GET',
    path: '/api/groups/:id',
    response: GroupDetailSchema,
    description: 'Un groupe, ses demandes, ses comptes, ses tickets.',
  },
  tickets: {
    method: 'GET',
    path: '/api/tickets',
    response: TicketsSchema,
    description: 'Les tickets, par horizon puis rang, et la charge du cycle.',
  },
  ticket: {
    method: 'GET',
    path: '/api/tickets/:id',
    response: TicketDetailSchema,
    description:
      'Un ticket : user story, critères, découpage V1/V2 et coût Claude, horizon, justification notée.',
  },
  priorities: {
    method: 'GET',
    path: '/api/priorities',
    response: PrioritiesSchema,
    description:
      'Arbitrer sur les tickets et la roadmap de la V2 (seule source des chiffres) : capacité du cycle et MoSCoW, horizons et rangs renumérotés, « ce qui a bougé ». Les scores de la V1 (`/api/prioritization`) restent un éclairage.',
  },
  review: {
    method: 'GET',
    path: '/api/review',
    response: ReviewSchema,
    description: '« À valider » : les groupes de mises à jour depuis la dernière validation.',
  },
  validateGroup: {
    method: 'POST',
    path: '/api/review/groups/:id/validate',
    body: ValidateRequestSchema,
    response: ReviewGroupSchema,
    description:
      'Valide (ou dévalide) tout le groupe ; chaque élément validé part vers son outil (réponse, brouillon, ticket).',
  },
  validateItem: {
    method: 'POST',
    path: '/api/review/items/:id/validate',
    body: ValidateRequestSchema,
    response: ReviewGroupSchema,
    description: 'Valide (ou dévalide) un élément ; renvoie son groupe.',
  },
  rejectGroup: {
    method: 'POST',
    path: '/api/review/groups/:id/reject',
    body: RejectRequestSchema,
    response: ReviewGroupSchema,
    description:
      'Refuse tout le groupe (ou reprend le refus) : chaque changement de ticket est défait, aucun brouillon ne part, les demandes passent en `rejected` ; le commentaire facultatif reste sur le groupe.',
  },
  rejectItem: {
    method: 'POST',
    path: '/api/review/items/:id/reject',
    body: RejectRequestSchema,
    response: ReviewGroupSchema,
    description:
      'Refuse un élément (ou reprend le refus) ; renvoie son groupe. 409 `already_validated` pour un élément validé (l’annuler d’abord).',
  },
  comment: {
    method: 'POST',
    path: '/api/review/groups/:id/comments',
    body: CommentRequestSchema,
    response: ReviewGroupSchema,
    description: 'Un commentaire sur le groupe ou un élément : il devient une suite, sans bloquer.',
  },
  editDraft: {
    method: 'PATCH',
    path: '/api/review/items/:id',
    body: DraftEditSchema,
    response: ReviewGroupSchema,
    description: 'Le PO retouche un brouillon de réponse avant de le valider.',
  },
  settings: {
    method: 'GET',
    path: '/api/settings',
    response: SettingsSchema,
    description: 'Déclencheurs, MCP et ses jetons, code d’accès, plafonds.',
  },
  saveSettings: {
    method: 'PUT',
    path: '/api/settings',
    body: SettingsUpdateSchema,
    response: SettingsSchema,
    description: 'Les déclencheurs (à chaque élément, à N, à l’heure, revue hebdomadaire).',
  },
  access: {
    method: 'POST',
    path: '/api/access',
    body: AccessRequestSchema,
    response: AccessStatusSchema,
    description:
      'Le code d’accès (portage) : pose un cookie signé de 12 h ; `GET` son état, `DELETE` le retire. 401 `bad_code`, 429 après 10 essais par minute, 503 `no_code`.',
  },
  copilotQuestions: {
    method: 'GET',
    path: '/api/copilot/questions',
    response: CopilotQuestionsSchema,
    description:
      'Les questions du copilote dont la réponse est enregistrée (rejouées à 0 $ sans code), et ce qu’il faut pour en poser une autre (le code d’accès).',
  },
  costs: {
    method: 'GET',
    path: '/api/costs',
    response: GuardStatusSchema,
    description:
      'La garde des coûts de toute la démo (jour, semaine, plafonds, mode, mails en attente).',
  },
} as const satisfies Record<string, RouteSpec>;

export type RouteName = keyof typeof ROUTES;

/** A route's path with its parameters: `pathOf('/api/groups/:id', { id: 'G-01' })`. */
export function pathOf(path: string, params: Record<string, string> = {}): string {
  return path.replace(/:([a-z]+)/g, (_, name: string) => {
    const value = params[name];
    if (value === undefined) throw new Error(`paramètre manquant : ${name}`);
    return encodeURIComponent(value);
  });
}

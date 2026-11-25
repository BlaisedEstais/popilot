/**
 * The apps of the simulated world, as the gateway (the shell's Worker) mounts them: each one is a
 * Worker of its own, reached only through the gateway's service binding, under `/<id>/` of the
 * single public address (docs/v2/architecture.md § « Une adresse, une passerelle »).
 * Pure data: read by the Workers and by the fake browser alike. The labels, fictional addresses and
 * icons of the tabs belong to the design system (`@popilot/ui`); this file only says what is
 * deployed where.
 */

/** The apps, in the order of the tabs. */
export const APP_IDS = [
  'popilot',
  'jalon',
  'support',
  'inbox',
  'feedback',
  'backoffice',
  'analytics',
] as const;

/** An app of the world. */
export type AppId = (typeof APP_IDS)[number];

/** What the gateway needs to know about an app. */
export interface AppInfo {
  readonly id: AppId;
  /** Path prefix at the gateway, with its trailing slash (`/jalon/`). */
  readonly mount: string;
  /** Name of its Worker on Cloudflare (private: no public address of its own). */
  readonly worker: string;
  /** Name of the gateway's service binding to it. */
  readonly binding: string;
  /** What it is, in French (the « bientôt » pages, the docs). */
  readonly label: string;
  /** Priority in the specification (docs/chantiers/v2-cahier.md § 2). */
  readonly priority: 'P0' | 'P1';
}

/** Every app, by id. */
export const APPS: Readonly<Record<AppId, AppInfo>> = {
  popilot: {
    id: 'popilot',
    mount: '/popilot/',
    worker: 'popilot-agent',
    binding: 'POPILOT',
    label: 'POpilot, l’agent du Product Owner',
    priority: 'P0',
  },
  jalon: {
    id: 'jalon',
    mount: '/jalon/',
    worker: 'popilot-jalon',
    binding: 'JALON',
    label: 'Jalon, le SaaS de gestion de projet de la startup',
    priority: 'P0',
  },
  support: {
    id: 'support',
    mount: '/support/',
    worker: 'popilot-support',
    binding: 'SUPPORT',
    label: 'Le support client (tickets)',
    priority: 'P0',
  },
  inbox: {
    id: 'inbox',
    mount: '/inbox/',
    worker: 'popilot-inbox',
    binding: 'INBOX',
    label: 'La boîte mail du PO',
    priority: 'P0',
  },
  feedback: {
    id: 'feedback',
    mount: '/feedback/',
    worker: 'popilot-feedback',
    binding: 'FEEDBACK',
    label: 'Les retours clients (in-app, NPS, formulaires, réseaux)',
    priority: 'P0',
  },
  backoffice: {
    id: 'backoffice',
    mount: '/backoffice/',
    worker: 'popilot-backoffice',
    binding: 'BACKOFFICE',
    label: 'Le back-office interne (clients, plans, ARR, usage)',
    priority: 'P0',
  },
  analytics: {
    id: 'analytics',
    mount: '/analytics/',
    worker: 'popilot-analytics',
    binding: 'ANALYTICS',
    label: 'Les analytics produit (usage, entonnoirs)',
    priority: 'P1',
  },
};

/** The public Worker: the gateway and the fake browser. */
export const SHELL_WORKER = 'popilot';

/** Whether a string is an app id. */
export function isAppId(value: string): value is AppId {
  return (APP_IDS as readonly string[]).includes(value);
}

/**
 * The order of a first deployment: a Worker is deployed after every Worker it binds to (a service
 * binding to a Worker that does not exist yet makes the deployment fail). The tools bind to no one,
 * POpilot binds to the tools, the shell to everyone.
 */
export const DEPLOY_ORDER: readonly string[] = [
  'jalon',
  'support',
  'inbox',
  'feedback',
  'backoffice',
  'analytics',
  'popilot',
  'shell',
];

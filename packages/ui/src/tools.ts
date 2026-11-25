/**
 * The tools of the demo (the tabs of the fake browser) and the channels the feedback comes from.
 * One source for the shell (favicons, fake hosts), the apps (channel badges, links between tabs)
 * and the charts (a channel keeps its tool's color everywhere: the Support tab, a « Ticket
 * support » badge and the Support slice of a chart are the same orange).
 *
 * The colors are the « Canaux » chart theme, validated with the data-viz palette checker (CVD
 * separation and normal-vision floor, light and dark): see `docs/v2/design-system.md`.
 * The names are transparent on purpose: no third-party brand is copied (cahier V2, § 2).
 */
import {
  BookOpenText,
  Briefcase,
  ChartColumn,
  Database,
  Gauge,
  LifeBuoy,
  type LucideIcon,
  Mail,
  Megaphone,
  MessageSquareHeart,
  MessageSquareText,
  Milestone,
  Navigation2,
  NotebookPen,
} from 'lucide-react';

/**
 * The tools' ids are the apps' ids of the foundation (`@popilot/platform/apps`: popilot, jalon,
 * support, inbox, feedback, backoffice, analytics), plus `doc`, served by POpilot.
 */
export type ToolId =
  | 'popilot'
  | 'doc'
  | 'jalon'
  | 'support'
  | 'inbox'
  | 'feedback'
  | 'backoffice'
  | 'analytics';

export interface Tool {
  id: ToolId;
  /** The name on the tab and on the new-tab page. */
  name: string;
  /** The fake host shown in the address bar. */
  host: string;
  /** What it is, in a few words (new-tab page, tooltips). */
  description: string;
  icon: LucideIcon;
  /** Favicon background. */
  color: string;
  /** Favicon glyph color (white, or ink on the light yellow). */
  glyph: string;
  /** The page a new tab of this tool opens on. */
  home: string;
}

/**
 * In the order of the tabs (Blaise, 25/11): POpilot and its doc, then the product the PO runs
 * (Jalon) with its Back-office beside it, then the PO's other tools, all connected to POpilot.
 */
export const TOOLS: readonly Tool[] = [
  {
    id: 'popilot',
    name: 'POpilot',
    host: 'popilot.app',
    description: 'L’agent du Product Owner',
    icon: Navigation2,
    color: '#07798a',
    glyph: '#ffffff',
    home: '/tableau-de-bord',
  },
  {
    id: 'doc',
    name: 'Doc et présentation',
    host: 'docs.popilot.app',
    description: 'Démarche, architecture, tuto Claude Code, deck',
    icon: BookOpenText,
    color: '#24243d',
    glyph: '#ffffff',
    home: '/',
  },
  {
    id: 'jalon',
    name: 'Jalon',
    host: 'jalon.app',
    description: 'Le SaaS de gestion de projet de la startup',
    icon: Milestone,
    color: '#1baf7a',
    glyph: '#ffffff',
    home: '/projets',
  },
  {
    id: 'backoffice',
    name: 'Back-office',
    host: 'admin.jalon.app',
    description: 'Clients, plans, ARR, usage, réglages',
    icon: Database,
    color: '#5b6478',
    glyph: '#ffffff',
    home: '/comptes',
  },
  {
    id: 'support',
    name: 'Support',
    host: 'support.app',
    description: 'Les tickets de support de Jalon',
    icon: LifeBuoy,
    color: '#eb6834',
    glyph: '#ffffff',
    home: '/jalon/tickets',
  },
  {
    id: 'inbox',
    name: 'Mail',
    host: 'mail.app',
    description: 'La boîte mail du PO',
    icon: Mail,
    color: '#2a78d6',
    glyph: '#ffffff',
    home: '/boite-de-reception',
  },
  {
    id: 'feedback',
    name: 'Retours clients',
    host: 'retours.app',
    description: 'Commentaires in-app, NPS, formulaires, réseaux',
    icon: MessageSquareHeart,
    color: '#6250d6',
    glyph: '#ffffff',
    home: '/jalon',
  },
  {
    id: 'analytics',
    name: 'Analytics',
    host: 'analytics.app',
    description: 'Usage par fonctionnalité, entonnoirs',
    icon: ChartColumn,
    color: '#eda100',
    glyph: '#1d1d30',
    home: '/jalon/usage',
  },
];

const BY_ID = new Map(TOOLS.map((t) => [t.id, t]));
const BY_HOST = new Map(TOOLS.map((t) => [t.host, t]));

export function tool(id: ToolId): Tool {
  const found = BY_ID.get(id);
  if (!found) throw new Error(`Unknown tool: ${id}`);
  return found;
}

/** The tool a fake host belongs to (« support.app »), or undefined for a host outside the demo. */
export function toolOfHost(host: string): Tool | undefined {
  return BY_HOST.get(host.toLowerCase());
}

export type ChannelId = 'support' | 'mail' | 'inapp' | 'nps' | 'note' | 'social' | 'form';

export interface Channel {
  id: ChannelId;
  label: string;
  icon: LucideIcon;
  /** Series color, light mode (`--chart-canal-*`). */
  color: string;
  /** Series color, dark mode. */
  colorDark: string;
  /** The tool where an element of this channel is read. */
  tool: ToolId;
}

export const CHANNELS: readonly Channel[] = [
  {
    id: 'support',
    label: 'Ticket support',
    icon: LifeBuoy,
    color: '#eb6834',
    colorDark: '#d95926',
    tool: 'support',
  },
  { id: 'mail', label: 'Mail', icon: Mail, color: '#2a78d6', colorDark: '#3987e5', tool: 'inbox' },
  {
    id: 'inapp',
    label: 'Commentaire in-app',
    icon: MessageSquareText,
    color: '#1baf7a',
    colorDark: '#199e70',
    tool: 'feedback',
  },
  {
    id: 'nps',
    label: 'NPS',
    icon: Gauge,
    color: '#6250d6',
    colorDark: '#9085e9',
    tool: 'feedback',
  },
  {
    id: 'note',
    label: 'Note commerciale',
    icon: Briefcase,
    color: '#eda100',
    colorDark: '#c98500',
    tool: 'backoffice',
  },
  {
    id: 'social',
    label: 'Réseaux sociaux',
    icon: Megaphone,
    color: '#6250d6',
    colorDark: '#9085e9',
    tool: 'feedback',
  },
  {
    id: 'form',
    label: 'Formulaire',
    icon: NotebookPen,
    color: '#6250d6',
    colorDark: '#9085e9',
    tool: 'feedback',
  },
];

const CHANNEL_BY_ID = new Map(CHANNELS.map((c) => [c.id, c]));

export function channel(id: ChannelId): Channel {
  const found = CHANNEL_BY_ID.get(id);
  if (!found) throw new Error(`Unknown channel: ${id}`);
  return found;
}

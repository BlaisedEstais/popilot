/**
 * The pages of the doc tab: the repository's Markdown files, read at build time as the tab may
 * publish them (`?doc`: no notes for the agents, no personal address, no local path; see
 * `public-text.ts`), the guide « Brancher Claude Code » written as a screen, and the deck
 * (`deck/`). Each Markdown page knows its path in the repository, so that a relative link between
 * two of these files opens the matching page of the tab. The agents' cahier is not published: the
 * tab shows « Le brief de Blaise », its version reviewed for the reader (`docs/v2/brief.md`).
 */
import {
  BookOpenText,
  BrainCircuit,
  Cable,
  ClipboardList,
  FolderGit2,
  History,
  Home,
  type LucideIcon,
  Network,
  Palette,
  Route,
} from 'lucide-react';
import demarcheV1 from '../../../../docs/restitution/demarche.md?doc';
import architecture from '../../../../docs/v2/architecture.md?doc';
import brief from '../../../../docs/v2/brief.md?doc';
import demarche from '../../../../docs/v2/demarche.md?doc';
import designSystem from '../../../../docs/v2/design-system.md?doc';
import ia from '../../../../docs/v2/ia.md?doc';
import contrat from '../../../../packages/popilot-api/README.md?doc';
import readme from '../../../../README.md?doc';

/**
 * The repository's tutorial for plugging Claude Code (written by the orchestration), if it is in
 * the repository: the guide page shows the parts of it that the guide does not already say (the
 * MCP's tools, a routine, what to do when it fails). A glob, so that the tab builds without it.
 */
const TUTO_PATH = 'docs/v2/brancher-claude-code.md';
const tutoFiles = import.meta.glob<string>('../../../../docs/v2/brancher-claude-code.md', {
  query: '?doc',
  import: 'default',
  eager: true,
});
const tuto = Object.values(tutoFiles)[0];

export type DocSection = 'Commencer' | 'Le produit' | 'La technique' | 'La V1';

export interface DocPage {
  /** The first segment of the hash path (`#/architecture`). */
  slug: string;
  /** In the sidebar. */
  label: string;
  /** On the home page's card. */
  summary: string;
  icon: LucideIcon;
  section: DocSection;
  /** A Markdown file of the repository: its path from the root, and its text. */
  source?: { path: string; text: string };
  /** Other repository paths that open this page (a link to them in a rendered file). */
  aliases?: string[];
  /** A Markdown file shown under a screen page (the guide). */
  extra?: { path: string; text: string };
}

export const HOME: DocPage = {
  slug: '',
  label: 'Accueil',
  summary: 'POpilot en bref, la démo en trois gestes, et où lire quoi.',
  icon: Home,
  section: 'Commencer',
};

/**
 * The parts of the tutorial that the guide does not already say: its title, its banner, « Pourquoi »
 * and « Les étapes » are dropped.
 */
function tutoExtra(text: string): string {
  const parts = text.replace(/\r\n/g, '\n').split(/\n(?=## )/);
  return parts
    .slice(1)
    .filter((p) => !/^## (Pourquoi|Les étapes)/.test(p))
    .join('\n');
}

export const PAGES: DocPage[] = [
  {
    slug: 'claude-code',
    label: 'Brancher Claude Code',
    summary:
      'Le tuto : créer un jeton, ajouter le MCP de POpilot à votre Claude Code, vérifier, puis lui confier le gros du travail.',
    icon: Cable,
    section: 'Commencer',
    aliases: [TUTO_PATH],
    extra: tuto ? { path: TUTO_PATH, text: tutoExtra(tuto) } : undefined,
  },
  {
    slug: 'depot',
    label: 'Le dépôt',
    summary:
      'Le README : ce qu’est POpilot, l’adresse en ligne, comment le lancer, l’architecture en bref, où est quoi.',
    icon: FolderGit2,
    section: 'Commencer',
    source: { path: 'README.md', text: readme },
  },
  {
    slug: 'demarche',
    label: 'La démarche',
    summary:
      'De la V1 à la V2 : les hypothèses, les décisions, ce qui a été délégué à l’IA et ce que Blaise a vérifié.',
    icon: Route,
    section: 'Le produit',
    source: { path: 'docs/v2/demarche.md', text: demarche },
  },
  {
    slug: 'ia',
    label: 'L’usage de l’IA',
    summary:
      'Quel modèle pour quelle tâche et pourquoi, ce que le code vérifie, les mesures, le rejeu et les coûts.',
    icon: BrainCircuit,
    section: 'Le produit',
    source: { path: 'docs/v2/ia.md', text: ia },
  },
  {
    slug: 'brief',
    label: 'Le brief de Blaise',
    summary:
      'Ce que POpilot doit être, exigence par exigence : le faux navigateur, le mode live, « À valider », Claude Code, les coûts.',
    icon: ClipboardList,
    section: 'Le produit',
    source: { path: 'docs/v2/brief.md', text: brief },
    aliases: ['docs/chantiers/v2-cahier.md'],
  },
  {
    slug: 'architecture',
    label: 'L’architecture',
    summary:
      'Cloudflare, une passerelle, un monde par visiteur, les déclencheurs, la garde des coûts et le MCP.',
    icon: Network,
    section: 'La technique',
    source: { path: 'docs/v2/architecture.md', text: architecture },
  },
  {
    slug: 'design-system',
    label: 'Le design system',
    summary:
      'Le cockpit : cyan pour ce que gère l’agent, vert pour ce que valide le PO, et le faux navigateur.',
    icon: Palette,
    section: 'La technique',
    source: { path: 'docs/v2/design-system.md', text: designSystem },
  },
  {
    slug: 'contrat-api',
    label: 'Le contrat d’API',
    summary:
      'Ce que les écrans de POpilot lisent et ce que son Worker implémente : vues, routes, temps réel.',
    icon: BookOpenText,
    section: 'La technique',
    source: { path: 'packages/popilot-api/README.md', text: contrat },
  },
  {
    slug: 'demarche-v1',
    label: 'La démarche de la V1',
    summary:
      'Boussole, du 18 au 20/11 : la méthode, les évals, ce qui a été essayé puis abandonné, en détail.',
    icon: History,
    section: 'La V1',
    source: { path: 'docs/restitution/demarche.md', text: demarcheV1 },
  },
];

export const SECTIONS: DocSection[] = ['Commencer', 'Le produit', 'La technique', 'La V1'];

export function pageOf(slug: string | undefined): DocPage | null {
  if (!slug) return HOME;
  return PAGES.find((p) => p.slug === slug) ?? null;
}

/** The page of a repository path, if it is one of the tab's (`docs/v2/architecture.md`). */
export function pageOfPath(path: string): DocPage | undefined {
  return PAGES.find((p) => p.source?.path === path || p.aliases?.includes(path));
}

/** Minutes to read a text, at about 220 words a minute. */
export function readingMinutes(text: string): number {
  return Math.max(1, Math.round(text.split(/\s+/).length / 220));
}

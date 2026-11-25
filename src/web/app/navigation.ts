/**
 * The pages of the app, in the order of the sidebar. Each block fills its page
 * (`src/web/pages/<page>.tsx`); the title and the sentence below are shown at the top of it.
 */
import {
  BookText,
  Lightbulb,
  ListOrdered,
  type LucideIcon,
  MessagesSquare,
  Settings,
  Sunrise,
} from 'lucide-react';

/** A page of the sidebar. */
export interface NavItem {
  /** Path. */
  path: string;
  /** Title of the page and label of the link. */
  title: string;
  /** What the page does, in one sentence. */
  description: string;
  /** Icon. */
  icon: LucideIcon;
}

/** The main pages. */
export const NAV_ITEMS: NavItem[] = [
  {
    path: '/',
    title: 'Brief du jour',
    description:
      'Les trois à cinq choses à savoir ce matin et ce qu’il y a à décider, chacune avec ses preuves.',
    icon: Sunrise,
  },
  {
    path: '/feedbacks',
    title: 'Feedbacks',
    description:
      'Tous les retours clients (mails, tickets, commentaires, NPS, notes commerciales), analysés : type, sentiment, urgence, demandes et citations exactes.',
    icon: MessagesSquare,
  },
  {
    path: '/besoins',
    title: 'Besoins',
    description:
      'Les demandes regroupées en besoins, même dites avec des mots différents, rattachées au backlog, avec leur tendance dans le temps.',
    icon: Lightbulb,
  },
  {
    path: '/priorisation',
    title: 'Priorisation',
    description:
      'Le classement selon RICE, MoSCoW et un score pondéré réglable, expliqué rang par rang, et ce qui a bougé depuis le dernier import.',
    icon: ListOrdered,
  },
  {
    path: '/stories',
    title: 'Stories',
    description:
      'Les user stories prêtes pour l’équipe : critères d’acceptation en Gherkin, contrôle INVEST, estimation par comparaison et découpage.',
    icon: BookText,
  },
];

/** Settings, at the bottom of the sidebar. */
export const SETTINGS_ITEM: NavItem = {
  path: '/reglages',
  title: 'Réglages',
  description: 'Le coût de chaque appel au modèle, les modèles utilisés et les données de démo.',
  icon: Settings,
};

/** Every page. */
export const ALL_PAGES: NavItem[] = [...NAV_ITEMS, SETTINGS_ITEM];

/** The page of a path (the brief for an unknown one). */
export function pageOf(pathname: string): NavItem {
  return ALL_PAGES.find((p) => p.path === pathname) ?? (NAV_ITEMS[0] as NavItem);
}

/**
 * Deep links, the same on every screen (blocks, brief, copilot): a feedback opens in « Feedbacks »,
 * a need in « Besoins », a ranked item in « Priorisation » (with its tab), a story, or the writing
 * of an item's story, in « Stories ».
 */
export const links = {
  /** A feedback (`FB-0042`). */
  feedback: (id: string) => `/feedbacks?fb=${encodeURIComponent(id)}`,
  /** A need (`N-001`). */
  need: (id: string) => `/besoins?besoin=${encodeURIComponent(id)}`,
  /** A ranked item (`JAL-134`, or `N-004` for a new need), optionally in a tab of the page. */
  item: (
    id: string,
    vue?: 'pondere' | 'rice' | 'moscow' | 'comparaison' | 'matrice' | 'mouvements',
  ) => `/priorisation?${vue ? `vue=${vue}&` : ''}item=${encodeURIComponent(id)}`,
  /** « Ce qui a bougé » since the last photo. */
  changes: () => '/priorisation?vue=mouvements',
  /** A story (`US-001`). */
  story: (id: string) => `/stories?story=${encodeURIComponent(id)}`,
  /** The writing of an item's story (« Rédiger la story »). */
  writeStory: (itemId: string) => `/stories?item=${encodeURIComponent(itemId)}`,
} as const;

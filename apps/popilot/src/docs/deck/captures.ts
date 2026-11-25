/**
 * The real screenshots the deck shows (plan C of the demo), imported from the repository so that
 * Vite builds them into the tab's files (`/popilot/assets/…`, served by the Worker before the
 * world is checked). One place to change them: when the deployed demo is captured again, point
 * these imports at the new files. The rendered Markdown of the tab shows an image of the
 * repository only if it is one of these (`IMAGE_URLS`).
 */
import enDirect from '../../../../../docs/v2/captures-plan-c/01-en-direct.png';
import support from '../../../../../docs/v2/captures-plan-c/02-support.png';
import termine from '../../../../../docs/v2/captures-plan-c/03-termine.png';
import nouveaux from '../../../../../docs/v2/captures-plan-c/04-nouveaux.png';
import groupe from '../../../../../docs/v2/captures-plan-c/05-groupe.png';
import element from '../../../../../docs/v2/captures-plan-c/06-element.png';
import brouillon from '../../../../../docs/v2/captures-plan-c/07-brouillon.png';
import ticket from '../../../../../docs/v2/captures-plan-c/08-ticket.png';

export interface Capture {
  src: string;
  /** Its path in the repository. */
  path: string;
  alt: string;
  /** Taken where, and when. */
  taken: string;
}

// Retaken on 25/11 in the evening by the chantier « rafraîchissement » (scripts/v2/captures-plan-c.ts),
// on the deployed demo (https://popilot.pages.dev, main bc12c04), with `?bienvenue=0`.
const LIVE = 'démo, test « Petit » rejoué, 25/11/2026';
const DIR = 'docs/v2/captures-plan-c';

export const CAPTURES = {
  enDirect: {
    src: enDirect,
    path: `${DIR}/01-en-direct.png`,
    alt: 'Le tableau de bord pendant le test en direct : quatre arrivées sur six lues, le cockpit étape par étape',
    taken: LIVE,
  },
  support: {
    src: support,
    path: `${DIR}/02-support.png`,
    alt: 'Le faux navigateur, onglet Support : le ticket de Néréis Ingénierie arrivé pendant le test',
    taken: LIVE,
  },
  termine: {
    src: termine,
    path: `${DIR}/03-termine.png`,
    alt: 'Le tableau de bord après le test : six arrivées, une sans demande, quinze éléments à valider, deux mails internes partis d’office',
    taken: LIVE,
  },
  nouveaux: {
    src: nouveaux,
    path: `${DIR}/04-nouveaux.png`,
    alt: 'Nouveaux retours : le formulaire de Mobiloo, sa demande mot pour mot et sa consigne cachée signalée',
    taken: LIVE,
  },
  groupe: {
    src: groupe,
    path: `${DIR}/05-groupe.png`,
    alt: 'À valider : le groupe du journal d’audit (Mutuelle Varenne) ouvert à côté de la liste des groupes',
    taken: LIVE,
  },
  element: {
    src: element,
    path: `${DIR}/06-element.png`,
    alt: 'À valider : l’avant / après de JAL-135, le journal d’audit qui passe en Must, au court terme',
    taken: LIVE,
  },
  brouillon: {
    src: brouillon,
    path: `${DIR}/07-brouillon.png`,
    alt: 'À valider : la question ouverte à Ateliers Berthelot, avec les trois besoins possibles',
    taken: LIVE,
  },
  ticket: {
    src: ticket,
    path: `${DIR}/08-ticket.png`,
    alt: 'Le ticket JAL-157 : la mise à jour en attente, la priorisation justifiée, le coût Claude estimé',
    taken: LIVE,
  },
} satisfies Record<string, Capture>;

export type CaptureKey = keyof typeof CAPTURES;

/** Repository path → built URL, for the images of the rendered Markdown. */
export const IMAGE_URLS: Record<string, string> = Object.fromEntries(
  Object.values(CAPTURES).map((c) => [c.path, c.src]),
);

/**
 * Plan C is for when the network fails: a slide never shown would then have no image (seen on
 * the 25/11 test: slides 5, 6, 8 and 12 empty). The deck calls this when it opens, so that every
 * capture is fetched and decoded at once; the images are kept here, so the browser keeps them in
 * its memory cache for the life of the page (and in its HTTP cache: the files are hashed). Once.
 * The count of loaded captures goes on the document (`data-captures-loaded`) for the tests.
 */
const preloaded: HTMLImageElement[] = [];

export function preloadCaptures(): void {
  if (preloaded.length > 0 || typeof Image === 'undefined') return;
  for (const c of Object.values(CAPTURES)) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      document.documentElement.dataset.capturesLoaded = String(capturesLoaded());
    };
    img.src = c.src;
    img.decode?.().catch(() => {});
    preloaded.push(img);
  }
}

/** For the tests: how many captures are loaded (complete, with a size). */
export function capturesLoaded(): number {
  return preloaded.filter((img) => img.complete && img.naturalWidth > 0).length;
}

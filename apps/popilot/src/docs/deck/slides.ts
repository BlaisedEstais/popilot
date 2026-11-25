/**
 * The deck of the restitution, in order: 20 minutes on the main path (opening, demo,
 * architecture, approach, conclusion), plan C (the demo in screenshots, if the network fails)
 * inside the demo, and the reserve for the questions at the end. Numbers are 1-based and follow
 * this order, plan C and reserve included, so that « 13, Entrée » always lands on the same slide.
 */
import { PARTS, type PartId, type SlideContext, type SlideDef } from './kit.tsx';
import { ARCHITECTURE } from './slides-architecture.tsx';
import { CONCLUSION, DEMARCHE } from './slides-demarche.tsx';
import { DEMO, OPENING, PLAN_C } from './slides-demo.tsx';
import { RESERVE } from './slides-reserve.tsx';

export const SLIDES: SlideDef[] = [
  ...OPENING,
  ...DEMO,
  ...PLAN_C,
  ...ARCHITECTURE,
  ...DEMARCHE,
  ...CONCLUSION,
  ...RESERVE,
];

export const PART_ORDER: PartId[] = [
  'ouverture',
  'demo',
  'planc',
  'architecture',
  'demarche',
  'conclusion',
  'reserve',
];

const INDEX = new Map(SLIDES.map((s, i) => [s.id, i]));

/** The number (1-based) of a slide, by its id. */
export function numberOf(id: string): number {
  const i = INDEX.get(id);
  if (i === undefined) throw new Error(`Unknown slide: ${id}`);
  return i + 1;
}

export function contextOf(index: number): SlideContext {
  const slide = SLIDES[index];
  const samePart = SLIDES.filter((s) => s.part === slide?.part);
  return {
    n: index + 1,
    total: SLIDES.length,
    inPart: slide ? samePart.indexOf(slide) + 1 : 1,
    partSize: samePart.length,
    numberOf,
  };
}

/** Speaking time of a part, in seconds. */
export function partSeconds(part: PartId): number {
  return SLIDES.filter((s) => s.part === part).reduce((sum, s) => sum + s.seconds, 0);
}

/** The 20 minutes of the main path. */
export const MAIN_SECONDS = SLIDES.filter((s) => PARTS[s.part].main).reduce(
  (sum, s) => sum + s.seconds,
  0,
);

/**
 * When a slide of the main path should start, in seconds from the start of the talk; null for
 * plan C and the reserve, off the path.
 */
export function plannedStart(index: number): number | null {
  const slide = SLIDES[index];
  if (!slide || !PARTS[slide.part].main) return null;
  return SLIDES.slice(0, index)
    .filter((s) => PARTS[s.part].main)
    .reduce((sum, s) => sum + s.seconds, 0);
}

export function clampSlide(n: number): number {
  if (!Number.isFinite(n)) return 1;
  return Math.min(Math.max(Math.round(n), 1), SLIDES.length);
}

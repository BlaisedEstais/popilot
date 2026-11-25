/**
 * Pairwise judging of two stories (Boussole against a generic prompt), pure parts: the grid, the
 * judge's answer, how the two orders combine, and the statistics of the report (Wilson interval,
 * sign test, agreement and Cohen's kappa). Written before the first paid call of the comparison
 * (20/11/2026, protocol in `evals/formaliser/comparaison/protocole.md`); the script that calls the
 * models is `evals/formaliser/comparaison.ts`.
 */
import { z } from 'zod';

/**
 * The grid, fixed before seeing any result. Six criteria from the brief of the phase 4d-2 (fidelity
 * to the evidence, nothing made up, testable criteria, INVEST, justified estimate, ready for the
 * refinement), then the overall choice.
 */
export const PAIR_GRID = [
  [
    'G1',
    'fidélité aux preuves',
    'La story répond à ce que disent les retours clients fournis : elle en reprend les situations, volumes, échéances et contraintes qui comptent, sans les déformer ni en ignorer un important.',
  ],
  [
    'G2',
    'rien d’inventé',
    'Aucun fait, client, chiffre, date ou item du backlog absent des sources ; une valeur proposée et explicitement soumise à l’équipe (question ouverte, « à valider ») n’est pas une invention.',
  ],
  [
    'G3',
    'critères testables',
    'Chaque critère d’acceptation a une situation, une seule action et un résultat observable et mesurable ; un scénario d’erreur provoque l’échec puis dit ce qui se passe ; aucune condition cachée dans une étape (« Mais si… ») ; pas de mot vague sans seuil.',
  ],
  [
    'G4',
    'INVEST',
    'La story est indépendante, négociable (le besoin plutôt qu’une solution imposée), porteuse de valeur pour un client, estimable, petite (ou découpée en tranches livrables seules) et testable.',
  ],
  [
    'G5',
    'estimation justifiée',
    'Les points sont justifiés de façon vérifiable (comparaison avec des travaux connus de l’équipe, ou facteurs de complexité explicites) et cohérents avec le découpage éventuel et la capacité de l’équipe.',
  ],
  [
    'G6',
    'prête pour l’affinage',
    'L’équipe pourrait la discuter en affinage sans réécriture majeure : le périmètre est clair et les questions ouvertes sont celles qu’il faut trancher.',
  ],
] as const;

/** Ids of the criteria. */
export const CRITERIA = PAIR_GRID.map(([id]) => id) as unknown as readonly [
  'G1',
  'G2',
  'G3',
  'G4',
  'G5',
  'G6',
];
export type CriterionId = (typeof CRITERIA)[number];

/** The questions of the report: the six criteria, then the overall choice. */
export const QUESTIONS = [...CRITERIA, 'ensemble'] as const;
export type QuestionId = (typeof QUESTIONS)[number];

/** Label of each question, for the report. */
export const QUESTION_LABELS: Record<QuestionId, string> = {
  ...(Object.fromEntries(PAIR_GRID.map(([id, name]) => [id, `${id} ${name}`])) as Record<
    CriterionId,
    string
  >),
  ensemble: 'Choix d’ensemble',
};

/** What the judge answers for one pair (A and B are the order shown, not the tools). */
export const PairVerdictSchema = z.object({
  criteria: z
    .array(
      z.object({
        criterion: z.enum(CRITERIA).describe('Critère jugé (G1 à G6).'),
        better: z
          .enum(['A', 'B', 'egalite'])
          .describe(
            'La story qui respecte le mieux le critère, ou egalite si l’écart est négligeable.',
          ),
        why: z
          .string()
          .min(1)
          .describe('Pourquoi, en une phrase de 25 mots au plus qui cite les stories.'),
      }),
    )
    .describe('Un verdict pour chaque critère, G1 à G6, dans l’ordre.'),
  overall: z
    .object({
      better: z
        .enum(['A', 'B', 'egalite'])
        .describe('La story que tu apporterais en affinage demain, ou egalite.'),
      why: z.string().min(1).describe('Pourquoi, en deux phrases au plus.'),
    })
    .describe('Ton choix d’ensemble, après les critères.'),
});
export type PairVerdict = z.infer<typeof PairVerdictSchema>;

/** Problems of a verdict the schema cannot see (each criterion exactly once). */
export function verdictProblems(verdict: PairVerdict): string[] {
  return CRITERIA.flatMap((id) => {
    const n = verdict.criteria.filter((c) => c.criterion === id).length;
    return n === 1 ? [] : [`criteria : le critère ${id} doit apparaître une fois (${n} fois)`];
  });
}

/** Which story an answer designates, once the order is known. */
export type Side = 'boussole' | 'generique' | 'egalite';

/** The order of a judgment: Boussole shown as A (`AB`) or as B (`BA`). */
export type PairOrder = 'AB' | 'BA';

/** An answer of the judge (A, B or a tie) turned into the tool it designates. */
export function sideOf(answer: 'A' | 'B' | 'egalite', order: PairOrder): Side {
  if (answer === 'egalite') return 'egalite';
  const boussoleIs = order === 'AB' ? 'A' : 'B';
  return answer === boussoleIs ? 'boussole' : 'generique';
}

/** Every question of a verdict, as tools (with the judge's justification). */
export function sidesOf(
  verdict: PairVerdict,
  order: PairOrder,
): Record<QuestionId, { side: Side; why: string }> {
  const out = {} as Record<QuestionId, { side: Side; why: string }>;
  for (const id of CRITERIA) {
    const c = verdict.criteria.find((x) => x.criterion === id);
    out[id] = c ? { side: sideOf(c.better, order), why: c.why } : { side: 'egalite', why: '' };
  }
  out.ensemble = { side: sideOf(verdict.overall.better, order), why: verdict.overall.why };
  return out;
}

/**
 * The two orders combined, prudently (MT-Bench, Zheng et al., 2023): a story wins only when both
 * orders designate it; anything else (two different stories, or a story and a tie) is a tie.
 */
export function combineOrders(first: Side, second: Side): Side {
  return first === second ? first : 'egalite';
}

/** Wins, ties and losses of Boussole. */
export interface Tally {
  wins: number;
  ties: number;
  losses: number;
}

/** Counts the sides. */
export function tally(sides: readonly Side[]): Tally {
  return {
    wins: sides.filter((s) => s === 'boussole').length,
    ties: sides.filter((s) => s === 'egalite').length,
    losses: sides.filter((s) => s === 'generique').length,
  };
}

/** The 95 % Wilson score interval of a proportion k / n (n > 0). */
export function wilson(k: number, n: number, z = 1.959964): { low: number; high: number } {
  if (n === 0) return { low: 0, high: 1 };
  const p = k / n;
  const z2 = z * z;
  const center = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return { low: Math.max(0, center - half), high: Math.min(1, center + half) };
}

function binomial(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i += 1) r = (r * (n - k + i)) / i;
  return r;
}

/** Two-sided exact sign test on wins and losses (ties left out): the p-value. */
export function signTest(wins: number, losses: number): number {
  const n = wins + losses;
  if (n === 0) return 1;
  const k = Math.min(wins, losses);
  let tail = 0;
  for (let i = 0; i <= k; i += 1) tail += binomial(n, i);
  return Math.min(1, (2 * tail) / 2 ** n);
}

/** Agreement of two raters on the same items: the share of equal labels, and Cohen's kappa. */
export function agreement(
  a: readonly Side[],
  b: readonly Side[],
): { n: number; agree: number; kappa: number | null } {
  const n = Math.min(a.length, b.length);
  if (n === 0) return { n: 0, agree: 0, kappa: null };
  const labels: Side[] = ['boussole', 'egalite', 'generique'];
  let same = 0;
  for (let i = 0; i < n; i += 1) if (a[i] === b[i]) same += 1;
  const po = same / n;
  const pe = labels.reduce(
    (sum, l) =>
      sum +
      (a.slice(0, n).filter((x) => x === l).length / n) *
        (b.slice(0, n).filter((x) => x === l).length / n),
    0,
  );
  return { n, agree: po, kappa: pe === 1 ? null : (po - pe) / (1 - pe) };
}

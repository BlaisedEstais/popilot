/**
 * `link_requests`: the requests of one arrival, each attached to a group of requests (one need, said
 * by several people) — an existing one, or a new one when none carries the need — with its typology
 * (kind and area). Rules of `packages/world-data/docs/regles-tri.md` § Un groupe: attach rather than
 * create, do not confuse neighbours, a vague request opens a group « à préciser » unless its most
 * likely need exists already.
 *
 * The catalog of groups is the current one (the groups created earlier in the same test included),
 * so the order of the arrivals decides, as it does for a human.
 */
import { z } from 'zod';
import type { AiClient } from '../../client.ts';
import type { Effort } from '../../config.ts';
import { UNTRUSTED_DATA_RULE } from '../../prompt.ts';
import {
  AREA_IDS,
  type AreaId,
  areasText,
  dayLabel,
  type ProductContext,
  wrap,
} from './context.ts';

/** Version of the prompt. */
export const LINK_PROMPT_VERSION = 'rattachement-v1';

export const GROUP_KINDS = ['bug', 'feature', 'improvement', 'to_clarify'] as const;
export type GroupKind = (typeof GROUP_KINDS)[number];

/** A group as the catalog shows it. */
export interface CatalogGroup {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly kind: GroupKind;
  readonly area: AreaId;
  readonly status: 'open' | 'watching' | 'closed';
  /** « JAL-157 Gantt v2 : … (en cours) », or empty. */
  readonly tickets: readonly string[];
  /** A few quotes of its requests, newest first. */
  readonly examples: readonly string[];
  readonly requestCount: number;
}

/** A request to place. */
export interface RequestToLink {
  readonly quote: string;
  readonly statement: string;
  readonly type: string;
  readonly area: AreaId;
  readonly vague: boolean;
}

/** What the model is given about the element. */
export interface LinkInput {
  /** « ticket de support de Néréis Ingénierie (Enterprise) ». */
  readonly from: string;
  readonly requests: readonly RequestToLink[];
  readonly groups: readonly CatalogGroup[];
}

const NewGroup = z.object({
  title: z
    .string()
    .describe('Le besoin, court (8 mots au plus), dit simplement, sans figer une solution.'),
  description: z
    .string()
    .describe('Deux phrases : le problème, qui le vit, ce qui est demandé, sans chiffre inventé.'),
  kind: z.enum(GROUP_KINDS).describe('bug, feature, improvement, ou to_clarify (demande floue).'),
  area: z.enum(AREA_IDS),
});

export const LinkSchema = z.object({
  links: z
    .array(
      z.object({
        request: z.number().int().min(1).describe('Le numéro de la demande (1, 2…).'),
        groupId: z
          .string()
          .nullable()
          .describe('L’identifiant du groupe existant qu’elle rejoint (G-04), ou null.'),
        newGroup: NewGroup.nullable().describe(
          'Le nouveau groupe à créer quand aucun groupe ne porte ce besoin, ou null.',
        ),
        needsClarification: z
          .boolean()
          .describe('Vrai quand la demande est floue et appelle une question au client.'),
        rationale: z.string().describe('Une phrase : le but commun, ou ce qui distingue.'),
      }),
    )
    .describe('Une décision par demande, dans l’ordre.'),
});
export type LinkOutput = z.infer<typeof LinkSchema>;

/** A decision, checked. */
export type LinkDecision =
  | {
      readonly request: number;
      readonly groupId: string;
      readonly needsClarification: boolean;
      readonly rationale: string;
    }
  | {
      readonly request: number;
      readonly newGroup: z.infer<typeof NewGroup>;
      readonly needsClarification: boolean;
      readonly rationale: string;
    };

export function linkInstructions(ctx: ProductContext): string {
  return `Tu es POpilot, l’agent du Product Owner de ${ctx.company}. Nous sommes le ${dayLabel(ctx.today)}.
Tu ranges les demandes des clients dans des groupes : un groupe est un besoin, dit avec d’autres mots par plusieurs personnes. Le Product Owner décide sur les groupes (combien de comptes, quel enjeu), pas sur les messages un par un.

## Les règles
- **Rattacher plutôt que créer** : une demande rejoint le groupe existant qui porte le même besoin, quels que soient les mots ou la solution proposée (« un lien public à envoyer par SMS » rejoint « Partager l’avancement d’un projet avec ses clients » ; une relance du même client rejoint son groupe). Demande-toi à quoi sert la demande, pour qui : deux demandes qui servent le même but relèvent du même groupe. Des symptômes différents d’une même cause (une même sortie du produit, une même fonction) forment un seul groupe.
- **Ne pas confondre les voisins** : deux buts différents dans une même zone restent deux groupes. Les jours fériés et fermetures de l’entreprise dans le planning ne sont pas les absences des personnes dans la vue Charge ; ce qu’un membre peut modifier n’est pas ce que voit un invité ; une intégration cassée (un bug) n’est pas une intégration nouvelle ; un bug apparu avec la mise en production de la veille n’est pas une demande d’amélioration ancienne de la même fonction.
- **Nouveau groupe** (newGroup, groupId null) quand aucun groupe ne porte le besoin. Un bug nouveau (une régression) a son groupe de kind bug.
- **Demande floue** (needsClarification vrai) : si son besoin le plus probable existe déjà (un « mode client » chez un client qui demandait un « mode présentation »), rattache-la à ce groupe ; sinon crée un groupe de kind to_clarify, dont le titre dit le besoin apparent (« Restreindre la modification du planning »). Ne la range pas dans un groupe voisin seulement parce que les mots se ressemblent.
- Un groupe créé plus tôt dans la journée (il est dans la liste) se rejoint comme les autres.

## Zones produit
${areasText()}

Tu rends une décision par demande, dans l’ordre : groupId (un identifiant de la liste) ou newGroup, jamais les deux.

${UNTRUSTED_DATA_RULE}`;
}

function groupLine(g: CatalogGroup): string {
  const tickets = g.tickets.length > 0 ? ` · tickets : ${g.tickets.join(' ; ')}` : ' · sans ticket';
  const status =
    g.status === 'watching' ? ' · en observation' : g.status === 'closed' ? ' · clos' : '';
  const examples =
    g.examples.length > 0 ? `\n  Exemples : ${g.examples.map((e) => `« ${e} »`).join(' ; ')}` : '';
  return `- ${g.id} [${g.kind} · ${g.area}${status}${tickets} · ${g.requestCount} demande(s)] ${g.title} — ${g.description}${examples}`;
}

export function linkPrompt(input: LinkInput): string {
  const requests = input.requests
    .map((r, i) =>
      wrap(
        {
          demande: String(i + 1),
          type: r.type,
          zone: r.area,
          ...(r.vague ? { floue: 'oui' } : {}),
        },
        `Citation : ${r.quote}\nBesoin : ${r.statement}`,
      ),
    )
    .join('\n');
  return `## Les groupes existants
${input.groups.map(groupLine).join('\n')}

## L’élément
Venu de : ${input.from}.

${requests}`;
}

export interface LinkOptions {
  readonly model?: string;
  readonly effort?: Effort;
  readonly abortSignal?: AbortSignal;
}

/** Places the requests of one arrival. */
export async function linkRequests(
  ai: AiClient,
  ctx: ProductContext,
  input: LinkInput,
  options: LinkOptions = {},
) {
  const ids = new Set(input.groups.map((g) => g.id));
  let repaired = false;
  const { output, meta } = await ai.runTask({
    task: 'link_requests',
    instructions: linkInstructions(ctx),
    prompt: linkPrompt(input),
    schema: LinkSchema,
    check: (draft) => {
      if (repaired) return [];
      repaired = true;
      return linkProblems(draft, input.requests.length, ids);
    },
    ...(options.model ? { model: options.model } : {}),
    ...(options.effort ? { effort: options.effort } : {}),
    ...(options.abortSignal ? { abortSignal: options.abortSignal } : {}),
  });
  return { decisions: checkLinks(output, input, ids), meta };
}

export function linkProblems(draft: LinkOutput, count: number, ids: Set<string>): string[] {
  const problems: string[] = [];
  for (let n = 1; n <= count; n++) {
    const found = draft.links.filter((l) => l.request === n);
    if (found.length !== 1) problems.push(`la demande ${n} doit avoir exactement une décision`);
  }
  for (const l of draft.links) {
    if (l.groupId !== null && l.newGroup !== null)
      problems.push(`demande ${l.request} : groupId ou newGroup, pas les deux`);
    if (l.groupId === null && l.newGroup === null)
      problems.push(`demande ${l.request} : il faut un groupId ou un newGroup`);
    if (l.groupId !== null && !ids.has(l.groupId))
      problems.push(`demande ${l.request} : le groupe ${l.groupId} n’existe pas dans la liste`);
  }
  return problems;
}

/** The decisions kept: one per request; an unknown group becomes a new one rather than a guess. */
export function checkLinks(output: LinkOutput, input: LinkInput, ids: Set<string>): LinkDecision[] {
  const out: LinkDecision[] = [];
  input.requests.forEach((r, i) => {
    const l = output.links.find((x) => x.request === i + 1);
    const fallback = {
      title: r.statement.slice(0, 80),
      description: r.statement,
      kind: (r.vague ? 'to_clarify' : r.type === 'bug' ? 'bug' : 'feature') as GroupKind,
      area: r.area,
    };
    if (!l) {
      out.push({
        request: i + 1,
        newGroup: fallback,
        needsClarification: r.vague,
        rationale: 'Aucune décision rendue : nouveau groupe par défaut.',
      });
      return;
    }
    if (l.groupId !== null && ids.has(l.groupId))
      out.push({
        request: i + 1,
        groupId: l.groupId,
        needsClarification: l.needsClarification,
        rationale: l.rationale,
      });
    else
      out.push({
        request: i + 1,
        newGroup: l.newGroup ?? fallback,
        needsClarification: l.needsClarification,
        rationale: l.rationale,
      });
  });
  return out;
}

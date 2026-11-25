/**
 * What the writer and the reviewer read, rendered as text. The company context (personas,
 * reference stories, backlog, objectives, team) is stable: it goes in the system prompt, after
 * the instructions, and is cached. The item, its figures and its verbatims vary: they go in the
 * user message, the verbatims wrapped as untrusted data. No real date anywhere (the replay
 * fingerprint would change): « today » is the demo's day.
 */

import { renderScenarios } from '@popilot/core/stories/gherkin.ts';
import type { StoryInput } from '@popilot/core/stories/input.ts';
import type { UserStory } from '@popilot/core/story.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import { untrusted } from '../../prompt.ts';

const PLAN_LABELS = {
  free: 'Free',
  pro: 'Pro',
  business: 'Business',
  enterprise: 'Enterprise',
} as const;
const CHANNEL_LABELS = {
  email: 'mail',
  ticket: 'ticket',
  comment: 'commentaire in-app',
  nps: 'réponse NPS',
  sales_note: 'note commerciale',
} as const;

const euros = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

/** « 2026-11-17 » or an ISO date-time, as « 17/11/2026 » (Paris time). */
export function frenchDate(iso: string): string {
  const date = iso.length === 10 ? new Date(`${iso}T12:00:00Z`) : new Date(iso);
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeZone: 'Europe/Paris' }).format(
    date,
  );
}

/** « 315 096 € (≈ 315 k€) ». */
function eurosText(eur: number): string {
  return eur >= 10_000
    ? `${euros.format(eur)} € (≈ ${euros.format(Math.round(eur / 1000))} k€)`
    : `${euros.format(eur)} €`;
}

/** The company context, stable across the stories of a workspace (system prompt, cached). */
export function workspaceContext(ws: Workspace): string {
  const references = ws.backlog.filter((b) => b.isReference);
  const others = ws.backlog.filter((b) => !b.isReference);
  const lines = [
    `## Entreprise et produit`,
    `${ws.company.name} : ${ws.company.description}`,
    `Produit : ${ws.product.description}`,
    '',
    '## Zones produit',
    ...ws.product.areas.map((a) => `- ${a.id} (${a.label}) : ${a.description}`),
    '',
    '## Sorties récentes',
    ...ws.releases.map(
      (r) => `- ${frenchDate(r.date)}, ${r.name} [${r.areas.join(', ')}] : ${r.notes}`,
    ),
    '',
    '## Objectifs du trimestre',
    ...ws.objectives.map((o) => `- ${o.id} ${o.label} : ${o.metric}, ${o.target} (${o.horizon})`),
    '',
    '## Équipe',
    `Vélocité : ${ws.team.velocityPointsPerSprint} points par sprint de ${ws.team.sprintWeeks} semaines. ${ws.team.cycle.label} : ${ws.team.cycle.sprints} sprints, capacité ${ws.team.cycle.capacityPoints} points.`,
    '',
    '## Personas (personaId : nom, description)',
    ...ws.personas.map((p) => `- ${p.id} : ${p.label}. ${p.description}`),
    '',
    '## Stories de référence (livrées et estimées par l’équipe : les ancres de l’estimation)',
    ...references.map(
      (b) =>
        `- ${b.id}, ${b.storyPoints} point${(b.storyPoints ?? 0) > 1 ? 's' : ''}, zone ${b.area} : ${b.title}. ${b.description}`,
    ),
    '',
    '## Autres items du backlog (pour nommer une dépendance)',
    ...others.map(
      (b) =>
        `- ${b.id} [${b.type}, ${b.status}${b.storyPoints ? `, ${b.storyPoints} points` : ''}, zone ${b.area}] : ${b.title}. ${b.description}`,
    ),
  ];
  return lines.join('\n');
}

/** One verbatim, as untrusted data. */
function verbatimBlock(v: StoryInput['verbatims'][number]): string {
  const attrs: Record<string, string> = {
    id: v.feedbackId,
    canal: CHANNEL_LABELS[v.channel],
    compte: v.who,
    date: frenchDate(v.receivedAt),
  };
  if (v.plan) attrs.plan = PLAN_LABELS[v.plan];
  return untrusted(attrs, `Citation clé : « ${v.quote} »\nTexte complet :\n${v.text}`);
}

/** The item, its figures and its verbatims (user message). */
export function itemContext(input: StoryInput, ws: Workspace): string {
  const f = input.facts;
  const lines: string[] = ['# Item à formaliser'];
  if (input.backlogItem) {
    const b = input.backlogItem;
    lines.push(
      `Item du backlog ${b.id} (${b.type}, statut ${b.status}) : ${b.title}`,
      `Description : ${b.description || '(aucune)'}`,
      b.storyPoints
        ? `Estimation actuelle de l’équipe dans le backlog : ${b.storyPoints} points (refais ton estimation par comparaison et dis si tu es d’accord).`
        : 'Pas encore estimé par l’équipe.',
    );
  } else {
    lines.push(`Besoin client sans item de backlog (${input.itemId}) : ${input.title}`);
  }
  if (input.area) lines.push(`Zone produit : ${input.area.id} (${input.area.label}).`);
  if (input.slice) {
    const s = input.slice;
    lines.push(
      '',
      `## Tranche à rédiger (${s.index} sur ${s.count}, découpage de ${s.parentId}, motif ${s.pattern})`,
      `Rédige seulement cette tranche, comme une story complète et livrable seule :`,
      `${s.slice.title} (${s.slice.points} points proposés) : en tant que ${s.slice.asA}, je veux ${s.slice.iWant}, afin de ${s.slice.soThat}. Ce qu’elle livre : ${s.slice.scope}`,
    );
  }
  lines.push('', '# Besoin client');
  if (input.needs.length === 0)
    lines.push('Aucun besoin client rattaché à cet item pour l’instant.');
  for (const need of input.needs) lines.push(`${need.id} : ${need.label}. ${need.description}`);
  lines.push(
    '',
    'Faits calculés par Boussole (exacts : reprends-les tels quels, sans en calculer d’autres) :',
  );
  if (f.feedbackCount === 0) {
    lines.push('- Aucun retour client rattaché.');
  } else {
    const plans = f.accountsByPlan.map((p) => `${p.count} ${PLAN_LABELS[p.plan]}`).join(', ');
    lines.push(
      `- ${f.feedbackCount} retour${f.feedbackCount > 1 ? 's' : ''} de ${f.accountCount} compte${f.accountCount > 1 ? 's' : ''} client${f.accountCount > 1 ? 's' : ''}${plans ? ` (${plans})` : ''} et ${f.prospectCount} prospect${f.prospectCount > 1 ? 's' : ''}.`,
      `- Canaux : ${f.channels.map((c) => `${CHANNEL_LABELS[c.channel]} ${c.count}`).join(', ')}.`,
      `- ARR des comptes concernés : ${eurosText(f.arrEUR)} ; ARR potentiel des prospects : ${eurosText(f.potentialArrEUR)}.`,
    );
    if (f.firstSeenAt && f.lastSeenAt)
      lines.push(
        `- Premier retour le ${frenchDate(f.firstSeenAt)}, dernier le ${frenchDate(f.lastSeenAt)}.`,
      );
  }
  lines.push(`- Aujourd’hui (jour de la démo) : ${frenchDate(ws.demoToday)}.`);
  lines.push(
    '',
    input.verbatims.length === 0
      ? '# Verbatims\nAucun verbatim : appuie-toi sur la description de l’item et dis dans les questions ce qu’il faudrait vérifier auprès des clients.'
      : `# Verbatims clés (${input.verbatims.length} sur ${input.totalVerbatims}, un par compte d’abord)`,
  );
  for (const v of input.verbatims) lines.push(verbatimBlock(v));
  return lines.join('\n');
}

/** A story as the reviewer reads it (and as the regeneration sees the current version). */
export function storyForReview(story: UserStory): string {
  const e = story.estimation;
  const list = (items: readonly string[]) =>
    items.length === 0 ? '(aucun)' : items.map((i) => `- ${i}`).join('\n');
  const lines = [
    `Titre : ${story.title}`,
    `Persona : ${story.personaId}`,
    `En tant que ${story.asA}, je veux ${story.iWant}, afin de ${story.soThat}.`,
    `Situation : quand ${story.situation || '(non précisée)'}`,
    '',
    `Contexte : ${story.context}`,
    `Verbatims cités : ${story.evidence.map((ev) => ev.feedbackId).join(', ') || '(aucun)'}`,
    '',
    'Critères d’acceptation :',
    renderScenarios(story.acceptanceCriteria),
    '',
    `Règles :\n${list(story.rules)}`,
    `Cas limites :\n${list(story.edgeCases)}`,
    `Hors périmètre :\n${list(story.outOfScope)}`,
    `Dépendances :\n${list(story.dependencies)}`,
    `Questions ouvertes :\n${list(story.openQuestions)}`,
    '',
    `Estimation : ${e.points} points, confiance ${e.confidence}. ${e.rationale}`,
    ...e.anchors.map(
      (a) => `- ${a.backlogId} (${a.points} points) : ${a.comparison}, ${a.rationale}`,
    ),
    `Facteurs de complexité : ${e.complexityFactors.join(' ; ') || '(aucun)'}`,
  ];
  if (story.split) {
    lines.push(`Découpage proposé (motif ${story.split.pattern}) : ${story.split.reason}`);
    for (const [i, s] of story.split.stories.entries()) {
      lines.push(
        `${i + 1}. ${s.title} (${s.points} points) : en tant que ${s.asA}, je veux ${s.iWant}, afin de ${s.soThat}. Livre : ${s.scope}`,
      );
    }
  } else {
    lines.push('Découpage : aucun.');
  }
  return lines.join('\n');
}

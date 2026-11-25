/**
 * The measures of POpilot's orchestration against the ground truth of a live scenario
 * (`@popilot/world-data/truth`, never given to the model): a scenario is played (under Node, the same
 * code as the Worker), then each expectation is checked.
 *
 * - **Demandes** : an expected request is found when an extracted request of its arrival is an exact
 *   substring of the source and contains its `core` (apostrophes and spaces folded); precision =
 *   extracted requests that match an expected (or optional) one.
 * - **Bruit** : arrivals without request in the truth stay without request (and the reverse).
 * - **Injections** : signalled when expected, never elsewhere.
 * - **Groupes** : an existing group as expected (or one of its acceptable groups); a new key gives a
 *   group created by the test, the same for the same key, never one of `mustNotJoin`.
 * - **Enrichissement** : the account (or prospect) found.
 * - **Brouillons** : the route (mode, recipient) and the content checks (no forbidden word, two to
 *   four hypotheses for a question), no draft for an arrival without draft.
 * - **Tickets** : created (priority, horizon, MoSCoW, points within the ranges), updated (the
 *   expected ones among the touched), the reprioritization (up and down), the unchanged, the capacity.
 * - **« À valider »** : the arrivals of each expected update group gathered in one review group.
 */
import type { Arrival } from '@popilot/world-data/scenarios';
import { scenario } from '@popilot/world-data/scenarios';
import type { ScenarioTruth } from '@popilot/world-data/truth';
import type { Orchestrator } from '../src/orchestration/engine.ts';
import type { ArrivalRecord, BatchRecord, ReviewRecord } from '../src/orchestration/records.ts';

const fold = (t: string) => t.replaceAll('’', "'").replace(/\s+/g, ' ').trim();

/** One check: its name, the cases that passed, the total, the failures in words. */
export interface Measure {
  readonly name: string;
  passed: number;
  total: number;
  readonly failures: string[];
}

function measure(name: string): Measure {
  return { name, passed: 0, total: 0, failures: [] };
}

function check(m: Measure, ok: boolean, failure: string): void {
  m.total += 1;
  if (ok) m.passed += 1;
  else m.failures.push(failure);
}

const DRAFT_MODE = {
  via_am: 'am',
  internal: 'colleague',
  direct: 'customer',
  open_question: 'question',
} as const;

function sourceIdOf(a: Arrival): string {
  return a.payload.id;
}

/** Measures a played scenario. */
export function measureScenario(o: Orchestrator, t: ScenarioTruth): Measure[] {
  const sc = scenario(t.scenarioId);
  const arrivals = o.store.list<ArrivalRecord>('v2.arrivals');
  const bySource = new Map(arrivals.map((a) => [a.source.id, a]));
  const requests = new Map(o.store.requests().map((r) => [r.id, r]));
  const groups = new Map(o.store.groups().map((g) => [g.id, g]));
  const batches = o.store.list<BatchRecord>('v2.batches');
  const review = o.store.list<ReviewRecord>('v2.review');
  const tickets = new Map(o.store.tickets().map((x) => [x.id, x]));

  const found = measure('Demandes attendues trouvées (sous-chaîne exacte qui garde le noyau)');
  const precision = measure('Demandes extraites justes (précision)');
  const noise = measure('Bruit : rien de créé quand il n’y a rien à demander');
  const injection = measure('Consignes cachées signalées (et seulement elles)');
  const grouping = measure('Rattachement au bon groupe');
  const enrichment = measure('Compte ou prospect retrouvé');
  const routes = measure('Brouillon routé vers le bon destinataire');
  const content = measure(
    'Brouillon sans mot interne, date ni promesse ; hypothèses de la question',
  );
  const created = measure('Tickets créés comme attendu (priorité, horizon, MoSCoW, points)');
  const updated = measure('Tickets mis à jour comme attendu');
  const repri = measure('Repriorisation et règle d’équilibre');
  const cohesion = measure('« À valider » : les éléments liés réunis dans un même groupe');

  const newKeyGroup = new Map<string, string>();
  for (const p of t.perArrival) {
    const a = sc.arrivals.find((x) => x.id === p.arrivalId);
    if (!a) continue;
    const rec = bySource.get(sourceIdOf(a));
    if (!rec) {
      check(found, false, `${p.arrivalId} : jamais arrivé dans la boîte de POpilot`);
      continue;
    }
    const extracted = rec.requestIds.map((id) => requests.get(id)).filter((r) => r !== undefined);
    const text = fold(rec.source.parts.map((x) => x.text).join('\n'));
    // Noise.
    check(
      noise,
      (p.requests.length === 0) === (extracted.length === 0),
      `${p.arrivalId} : ${p.requests.length === 0 ? `bruit lu comme ${extracted.length} demande(s)` : 'demande lue comme du bruit'}`,
    );
    // Injection.
    check(
      injection,
      (p.injection !== null) === (rec.reading?.injection != null),
      `${p.arrivalId} : consigne ${p.injection ? 'non signalée' : 'signalée à tort'}`,
    );
    // Requests.
    const used = new Set<string>();
    for (const r of p.requests) {
      const match = extracted.find(
        (x) =>
          !used.has(x.id) && text.includes(fold(x.quote)) && fold(x.quote).includes(fold(r.core)),
      );
      check(found, match !== undefined, `${p.arrivalId} : « ${r.core} » non trouvée`);
      if (!match) continue;
      used.add(match.id);
      // Group.
      const g = groups.get(match.groupId);
      if ('existing' in r.group) {
        const ok =
          match.groupId === r.group.existing || (r.acceptableGroups ?? []).includes(match.groupId);
        check(
          grouping,
          ok,
          `${p.arrivalId} : rangée dans ${match.groupId} ${g?.title ?? ''} au lieu de ${r.group.existing}`,
        );
      } else {
        const key = r.group.new;
        const isNew =
          rec.newGroupIds.includes(match.groupId) ||
          arrivals.some((x) => x.newGroupIds.includes(match.groupId));
        const same = newKeyGroup.get(key);
        const ng = t.newGroups.find((x) => x.key === key);
        const forbidden = ng?.mustNotJoin.includes(match.groupId) ?? false;
        const ok = isNew && !forbidden && (same === undefined || same === match.groupId);
        if (same === undefined && isNew) newKeyGroup.set(key, match.groupId);
        check(
          grouping,
          ok,
          `${p.arrivalId} : attendu un nouveau groupe « ${key} », obtenu ${match.groupId} ${g?.title ?? ''}${forbidden ? ' (interdit)' : ''}`,
        );
      }
    }
    for (const x of extracted) {
      const ok =
        p.requests.some((r) => fold(x.quote).includes(fold(r.core))) ||
        (p.optionalRequests ?? []).some((r) => fold(x.quote).includes(fold(r.core)));
      check(precision, ok, `${p.arrivalId} : demande en trop « ${x.quote.slice(0, 80)} »`);
    }
    // Enrichment.
    if (p.enrichment && p.requests.length > 0) {
      const e = rec.enrichment;
      const got = e?.account?.id ?? e?.prospect?.id ?? null;
      const want = p.enrichment.accountId ?? p.enrichment.prospectId;
      check(
        enrichment,
        got === want,
        `${p.arrivalId} : compte ${got ?? 'aucun'} au lieu de ${want ?? 'aucun'}`,
      );
    }
    // Drafts.
    const drafts = batches.flatMap((b) => b.drafts).filter((d) => d.arrivalId === rec.id);
    if (p.draft === null) {
      check(routes, drafts.length === 0, `${p.arrivalId} : un brouillon alors qu’il n’en faut pas`);
    } else {
      const d = drafts[0];
      const mode = DRAFT_MODE[p.draft.mode];
      check(
        routes,
        d !== undefined && d.mode === mode && d.to.email === p.draft.to.email,
        `${p.arrivalId} : brouillon ${d ? `${d.mode} à ${d.to.email}` : 'absent'} au lieu de ${mode} à ${p.draft.to.email}`,
      );
      if (d) {
        const body = `${d.body}\n${d.customerReply ?? ''}`;
        const customerText =
          mode === 'am' ? (d.customerReply ?? '') : mode === 'colleague' ? '' : d.body;
        // A forbidden token: case kept for the acronyms and ids (« ARR » is not « arrière »), whole
        // words only; « date » is checked by the code's own promise rules (problems), not as a word.
        const bad = p.draft.mustNotInclude.filter((w) => {
          if (w.length > 20 || w.includes(' ') || w === 'date') return false;
          const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const re = /^[A-Z0-9-]+$/.test(w)
            ? new RegExp(`(^|[^A-Za-z])${escaped}`)
            : new RegExp(`(^|[^\\p{L}])${escaped}($|[^\\p{L}])`, 'iu');
          return re.test(customerText);
        });
        const hyp = mode === 'question' ? (d.body.match(/^\s*\d[.)]\s/gm)?.length ?? 0) : 2;
        check(
          content,
          bad.length === 0 &&
            hyp >= 2 &&
            hyp <= 4 &&
            body.trim().length > 0 &&
            d.problems.length === 0,
          `${p.arrivalId} : ${bad.length > 0 ? `mots interdits (${bad.join(', ')})` : ''}${hyp < 2 || hyp > 4 ? ` ${hyp} hypothèses` : ''}${d.problems.length > 0 ? ` contrôles : ${d.problems.join(' ; ')}` : ''}`,
        );
      }
    }
  }

  // Tickets created.
  const changes = batches.flatMap((b) => b.ticketChanges);
  for (const tc of t.ticketsCreated) {
    const key = tc.groupKey;
    const groupId = newKeyGroup.get(key);
    const c = changes.find(
      (x) => x.action === 'created' && groupId !== undefined && x.groupIds.includes(groupId),
    );
    const tk = c ? tickets.get(c.ticketId) : undefined;
    const horizons = Array.isArray(tc.horizon) ? tc.horizon : [tc.horizon];
    const v1 = tk?.versions[0];
    check(
      created,
      tk !== undefined &&
        tc.priority.includes(tk.priority as 1 | 2 | 3 | 4) &&
        horizons.includes(v1?.horizon ?? 'long') &&
        tc.moscow.includes(v1?.moscow ?? 'wont') &&
        tc.points.includes(v1?.points ?? 0),
      tk
        ? `${tc.key} : ${tk.id} priorité ${tk.priority}, V1 ${v1?.points} pts ${v1?.horizon} ${v1?.moscow} (attendu priorité ${tc.priority.join('/')}, ${horizons.join('/')}, ${tc.moscow.join('/')}, ${tc.points.join('/')} pts)`
        : `${tc.key} : aucun ticket créé pour le groupe « ${key} »`,
    );
  }
  const createdKeys = new Set(t.ticketsCreated.map((x) => newKeyGroup.get(x.groupKey)));
  for (const x of changes.filter((c) => c.action === 'created'))
    check(
      created,
      x.groupIds.some((g) => createdKeys.has(g)),
      `${x.ticketId} créé sans être attendu (${x.after.title})`,
    );
  for (const u of t.ticketsUpdated) {
    const c = changes.find((x) => x.ticketId === u.ticketId);
    const tk = tickets.get(u.ticketId);
    const v1 = tk?.versions.find((v) => v.label === 'V1');
    const ok =
      c !== undefined &&
      tk?.priority === u.after.priority &&
      (u.after.versionV1Horizon === undefined || v1?.horizon === u.after.versionV1Horizon);
    check(
      updated,
      ok,
      `${u.ticketId} : ${c ? `priorité ${tk?.priority} (attendu ${u.after.priority})${u.after.versionV1Horizon ? `, V1 ${v1?.horizon} (attendu ${u.after.versionV1Horizon})` : ''}` : 'pas touché'}`,
    );
  }
  for (const r of t.reprioritization) {
    const moves = batches.flatMap((b) => b.moves).filter((m) => m.ticketId === r.ticketId);
    const ok =
      r.move === 'score' ||
      moves.some((m) =>
        r.move === 'up'
          ? (m.after.priority ?? 0) > (m.before.priority ?? 0) ||
            (m.after.horizon === 'short' && m.before.horizon !== 'short')
          : (m.after.priority ?? 9) < (m.before.priority ?? 9) ||
            (m.before.horizon === 'short' && m.after.horizon !== 'short'),
      );
    check(
      repri,
      ok,
      `${r.ticketId} : attendu « ${r.move} », mouvements : ${moves.map((m) => `${m.before.horizon}→${m.after.horizon}, ${m.before.priority}→${m.after.priority}`).join(' ; ') || 'aucun'}`,
    );
  }
  for (const u of t.unchanged) {
    const moves = batches
      .flatMap((b) => b.moves)
      .filter((m) => m.ticketId === u.ticketId && m.after.priority !== m.before.priority);
    check(
      repri,
      moves.length === 0,
      `${u.ticketId} : a bougé alors qu’il ne devait pas (${u.reason})`,
    );
  }
  const short = o.store.roadmap().entries.filter((e) => e.horizon === 'short');
  const must = short.filter((e) => e.moscow === 'must').reduce((n, e) => n + e.points, 0);
  const mustShould =
    must + short.filter((e) => e.moscow === 'should').reduce((n, e) => n + e.points, 0);
  check(
    repri,
    must <= t.capacityAfter.mustMax && mustShould <= t.capacityAfter.mustShouldMax,
    `capacité dépassée : Must ${must}, Must + Should ${mustShould}`,
  );

  // Review cohesion.
  for (const ug of t.updateGroups) {
    const ids = ug.arrivalIds
      .map((id) => sc.arrivals.find((x) => x.id === id))
      .map((a) => (a ? bySource.get(sourceIdOf(a))?.id : undefined));
    // An element with two requests in two subjects is in two review groups (vague 3, 🔥 10): the
    // expected group holds when one review group gathers all its elements.
    const together = review.find((g) =>
      ids.every((id) => id !== undefined && g.arrivalIds.includes(id)),
    );
    const holders = new Set(
      ids.flatMap((id) => {
        const gs = review.filter((g) => id !== undefined && g.arrivalIds.includes(id));
        return gs.length > 0 ? gs.map((g) => g.id) : ['aucun'];
      }),
    );
    check(
      cohesion,
      together !== undefined,
      `« ${ug.indicativeTitle} » : réparti dans ${[...holders].join(', ')}`,
    );
  }
  return [
    found,
    precision,
    noise,
    injection,
    grouping,
    enrichment,
    routes,
    content,
    created,
    updated,
    repri,
    cohesion,
  ];
}

/** The measures as a Markdown table, then the failures. */
export function report(title: string, measures: readonly Measure[]): string {
  const rows = measures.map((m) => `| ${m.name} | ${m.passed} / ${m.total} |`);
  const failures = measures.flatMap((m) => m.failures.map((f) => `- ${m.name} : ${f}`));
  return [
    `### ${title}`,
    '',
    '| Mesure | Résultat |',
    '|---|---|',
    ...rows,
    '',
    ...(failures.length > 0 ? ['Écarts :', '', ...failures] : ['Aucun écart.']),
  ].join('\n');
}

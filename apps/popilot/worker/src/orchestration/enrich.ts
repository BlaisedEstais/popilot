/**
 * The enrichment of an arrival (cahier V2 § 3, `regles-tri.md` § Une demande): the account behind it,
 * found in the back-office by its API (the organization of a ticket, the account of a comment, the
 * e-mail or domain of a mail's author, the company named in a mention), then its plan, ARR, AM or
 * self-serve, renewal, health, the usage of the features concerned, the journals of its last weeks and
 * the releases of the last days; and the existing product (the documentation of the areas). Code only.
 */
import type { Reading } from '@popilot/ai/pipelines/orchestration/read.ts';
import { popilot } from '@popilot/world-data/popilot';
import { euros, PLAN_LABELS, staffName } from './product.ts';
import type { EnrichmentRecord } from './records.ts';
import type { SourceItem } from './sources.ts';
import type { BackofficeApi, Log } from './tools.ts';

/** The usage keys of the back-office for each product area. */
const AREA_USAGE: Record<string, { key: string; label: string }[]> = {
  gantt: [{ key: 'gantt', label: 'Gantt' }],
  kanban: [{ key: 'kanban', label: 'Kanban' }],
  temps: [{ key: 'temps', label: 'Temps passés' }],
  charge: [{ key: 'charge', label: 'Vue Charge' }],
  rapports: [{ key: 'rapports', label: 'Rapports' }],
  mobile: [{ key: 'mobile', label: 'Appli mobile' }],
  integrations: [
    { key: 'slack', label: 'Slack' },
    { key: 'import', label: 'Imports' },
  ],
  api: [{ key: 'api', label: 'API' }],
  'admin-securite': [{ key: 'invites', label: 'Invités' }],
  'projets-taches': [{ key: 'liste', label: 'Liste des tâches' }],
};

const DAY = 86_400_000;

/** The company named in a mention's headline (« Responsable méthodes · Inoxa Process »). */
function headlineCompany(headline: string | null): string | null {
  if (!headline) return null;
  const parts = headline.split('·').map((p) => p.trim());
  return parts.length > 1 ? (parts.at(-1) ?? null) : null;
}

/** Finds the account (or prospect) behind an element, then reads what the back-office knows. */
export async function enrich(
  backoffice: BackofficeApi,
  source: SourceItem,
  reading: Reading,
): Promise<EnrichmentRecord> {
  let accountId = source.accountId;
  let prospectId = source.prospectId;
  let match: EnrichmentRecord['match'] = accountId || prospectId ? 'source' : null;
  if (!accountId && !prospectId) {
    const email = source.author.email;
    const tries: Array<{ email?: string; domain?: string; name?: string }> = [];
    if (email && !/@jalon\.example$/i.test(email)) tries.push({ email });
    const company = reading.organization ?? headlineCompany(source.headline);
    if (company) tries.push({ name: company });
    for (const query of tries) {
      const found = await backoffice.lookup(query);
      if (found.accountId || found.prospectId) {
        accountId = found.accountId;
        prospectId = found.prospectId;
        match = found.match;
        break;
      }
    }
  }
  const account = accountId ? await backoffice.account(accountId) : null;
  const prospect = !account && prospectId ? await backoffice.prospect(prospectId) : null;

  const at = Date.parse(source.at);
  const accountLogs = account ? await backoffice.logs({ accountId: account.id }) : [];
  const releases = await backoffice.logs({ category: 'release' });
  const recent = (l: Log, days: number) => {
    const t = Date.parse(l.at);
    return t <= at && t >= at - days * DAY;
  };
  const logs = [
    ...accountLogs.filter((l) => recent(l, 30)).slice(0, 4),
    ...releases.filter((l) => recent(l, 2)).slice(0, 2),
  ];

  const facts: string[] = [];
  const amName = account?.followUp === 'am' ? staffName(account.accountManagerId) : null;
  const salesName = staffName(account?.salesOwnerId ?? prospect?.salesOwnerId ?? null);
  if (account) {
    facts.push(
      `${account.name} : ${PLAN_LABELS[account.plan] ?? account.plan}, ${euros(account.arrEUR)} d’ARR, ${account.followUp === 'am' ? `suivi par ${amName ?? 'un AM'} (AM)` : 'self-serve'}${account.renewalDate ? `, renouvellement le ${account.renewalDate}` : ''}${account.seats ? `, ${account.seats} sièges` : ''}.`,
    );
    if (account.health)
      facts.push(
        `Santé ${account.health.score}/100${account.health.reasons.length > 0 ? ` : ${account.health.reasons.join(' ; ')}` : ''}.`,
      );
    if (account.status !== 'active') facts.push(`Compte ${account.status}.`);
  }
  if (prospect)
    facts.push(
      `Prospect ${prospect.name} : ${PLAN_LABELS[prospect.plan] ?? prospect.plan}, ${euros(prospect.potentialArrEUR)} d’ARR potentiel, suivi par ${salesName ?? 'un commercial'} ; étape : ${prospect.stage}${prospect.decisionDate ? ` ; décision le ${prospect.decisionDate}` : ''}${prospect.blockers.length > 0 ? ` ; bloquants : ${prospect.blockers.join(', ')}` : ''}.`,
    );
  for (const l of logs) facts.push(`Journal du ${l.at.slice(0, 10)} : ${l.message}.`);

  const areas = [...new Set(reading.requests.map((r) => r.area))];
  const usage = account
    ? areas.flatMap((a) =>
        (AREA_USAGE[a] ?? [])
          .filter((u) => typeof account.usage[u.key] === 'number')
          .map((u) => ({
            label: u.label,
            value: `${account.usage[u.key]} % des utilisateurs actifs sur 30 jours`,
          })),
      )
    : [];
  const docs = popilot.docs
    .filter((d) => areas.includes(d.area))
    .map((d) => ({ id: d.id, title: d.title }));
  return { match, account, prospect, amName, salesName, logs, facts, usage, docs };
}

/** « Néréis Ingénierie · Enterprise · 153 600 € · AM : Sarah Benali ». */
export function accountMeta(e: EnrichmentRecord | null): string | null {
  if (!e) return null;
  if (e.account)
    return `${PLAN_LABELS[e.account.plan] ?? e.account.plan} · ${euros(e.account.arrEUR)} · ${e.account.followUp === 'am' ? `AM : ${e.amName ?? '—'}` : 'self-serve'}`;
  if (e.prospect)
    return `Prospect ${PLAN_LABELS[e.prospect.plan] ?? e.prospect.plan} · ${euros(e.prospect.potentialArrEUR)} potentiels · ${e.salesName ?? ''}`;
  return null;
}

/** « Néréis Ingénierie · Enterprise · 153 600 € · AM » for the prompts. */
export function accountLine(e: EnrichmentRecord | null, fallback: string): string {
  if (e?.account)
    return `${e.account.name} · ${PLAN_LABELS[e.account.plan] ?? e.account.plan} · ${euros(e.account.arrEUR)} · ${e.account.followUp === 'am' ? `AM ${e.amName ?? ''}` : 'self-serve'}`;
  if (e?.prospect)
    return `${e.prospect.name} · prospect ${PLAN_LABELS[e.prospect.plan] ?? e.prospect.plan} · ${euros(e.prospect.potentialArrEUR)} potentiels`;
  return fallback;
}

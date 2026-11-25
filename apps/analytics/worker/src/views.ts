/**
 * What the analytics answer: usage by feature and by week (the whole base, about 1 060 accounts),
 * the product's metrics (Gantt opening time, Android reconnections…), the funnels with their
 * conversion rates, a simple retention (each feature's active accounts week after week, against
 * its first week), and the usage of one account. In memory only: the demo never changes them.
 * The usage of an account comes from the same world as the back-office's (its 30-day usage by
 * feature, `@popilot/world-data/backoffice`): the two tools of a real company would show the same
 * figures. Pure: tested on Node.
 */
import type { Analytics } from '@popilot/world-data/analytics';
import type { Backoffice } from '@popilot/world-data/backoffice';

type FeatureKey = Analytics['features'][number]['key'];
type UsageRow = Analytics['usage'][number];

/** The weeks, the last one partial (the demo is on Friday 27/11 in the morning). */
export function weeks(data: Analytics) {
  return data.weeks;
}

/** The last complete week (the partial one is shown apart). */
export function lastFullWeek(data: Analytics): string {
  const full = data.weeks.filter((w) => w.partial === null);
  return full[full.length - 1]?.week ?? data.weeks[0]?.week ?? '';
}

function row(data: Analytics, feature: FeatureKey, week: string): UsageRow | undefined {
  return data.usage.find((u) => u.feature === feature && u.week === week);
}

function pctChange(now: number, before: number): number | null {
  if (before === 0) return null;
  return Math.round(((now - before) / before) * 1000) / 10;
}

/** Each feature with its last complete week, the move against the four weeks before, its series. */
export function featureList(data: Analytics) {
  const last = lastFullWeek(data);
  const full = data.weeks.filter((w) => w.partial === null).map((w) => w.week);
  const prior = full.slice(-5, -1);
  return data.features.map((f) => {
    const series = data.weeks.map((w) => row(data, f.key, w.week));
    const now = row(data, f.key, last);
    const before = prior.map((w) => row(data, f.key, w)?.activeAccounts ?? 0);
    const avg = before.length ? before.reduce((s, v) => s + v, 0) / before.length : 0;
    return {
      ...f,
      week: last,
      activeAccounts: now?.activeAccounts ?? 0,
      activeUsers: now?.activeUsers ?? 0,
      events: now?.events ?? 0,
      eventsPerUser:
        now && now.activeUsers > 0 ? Math.round((now.events / now.activeUsers) * 10) / 10 : 0,
      changePct: pctChange(now?.activeAccounts ?? 0, avg),
      series: series.map((r, i) => ({
        week: data.weeks[i]?.week ?? '',
        activeAccounts: r?.activeAccounts ?? 0,
        activeUsers: r?.activeUsers ?? 0,
        events: r?.events ?? 0,
      })),
    };
  });
}

/** One feature: its weeks, and the metrics and funnels that speak of it. */
export function featureDetail(data: Analytics, key: string) {
  const f = featureList(data).find((x) => x.key === key);
  if (!f) return null;
  return {
    feature: f,
    weeks: data.weeks,
    metrics: data.metrics.filter((m) => m.key.startsWith(`${key}.`)),
    funnels: data.funnels.filter((fu) => fu.id.toLowerCase().includes(key)).map(funnelWithRates),
  };
}

/** Every feature for one week. */
export function usageOfWeek(data: Analytics, week: string) {
  const known = data.weeks.find((w) => w.week === week);
  if (!known) return null;
  return {
    week: known,
    features: data.features.map((f) => ({
      key: f.key,
      label: f.label,
      ...(row(data, f.key, week) ?? { activeAccounts: 0, activeUsers: 0, events: 0 }),
    })),
  };
}

/** A funnel with each step's share of the first step and of the previous one (in %, one decimal). */
export function funnelWithRates(funnel: Analytics['funnels'][number]) {
  return {
    ...funnel,
    segments: funnel.segments.map((s) => {
      const first = s.steps[0]?.count ?? 0;
      return {
        label: s.label,
        conversionPct:
          first === 0
            ? 0
            : Math.round(((s.steps[s.steps.length - 1]?.count ?? 0) / first) * 1000) / 10,
        steps: s.steps.map((step, i) => {
          const previous = i === 0 ? step.count : (s.steps[i - 1]?.count ?? 0);
          return {
            ...step,
            ofFirstPct: first === 0 ? 0 : Math.round((step.count / first) * 1000) / 10,
            ofPreviousPct: previous === 0 ? 0 : Math.round((step.count / previous) * 1000) / 10,
          };
        }),
      };
    }),
  };
}

/**
 * A simple retention: for each feature, its active accounts each week as an index of its first
 * week (100). It is not a cohort retention (the data has no cohorts): it shows which features keep
 * their accounts week after week, and when they lose them (the Gantt from 17/11).
 */
export function retention(data: Analytics) {
  const first = data.weeks[0]?.week ?? '';
  return {
    baseWeek: first,
    weeks: data.weeks,
    features: data.features.map((f) => {
      const base = row(data, f.key, first)?.activeAccounts ?? 0;
      return {
        key: f.key,
        label: f.label,
        index: data.weeks.map((w) => {
          const v = row(data, f.key, w.week)?.activeAccounts ?? 0;
          return { week: w.week, value: base === 0 ? null : Math.round((v / base) * 100) };
        }),
      };
    }),
    note: 'Indice des comptes actifs de chaque fonction, semaine du 14/09 = 100 ; la dernière semaine est partielle (du lundi 23 au vendredi 27/11 à 9 h).',
  };
}

/** The 30-day usage of one account by feature (share of its active users), and the base's. */
export function accountUsage(data: Analytics, base: Backoffice, accountId: string) {
  const account = base.accounts.find((a) => a.id === accountId);
  if (!account) return null;
  const active = base.accounts.filter((a) => a.status === 'active');
  const users = active.reduce((s, a) => s + a.activeUsers30d, 0);
  const usage = account.featureUsage30d as Record<string, number>;
  return {
    accountId: account.id,
    name: account.name,
    plan: account.plan,
    activeUsers30d: account.activeUsers30d,
    seats: account.seats,
    period: '30 derniers jours au 27/11/2026',
    features: data.features.map((f) => {
      const pct = usage[f.key];
      const basePct =
        pct === undefined || users === 0
          ? null
          : Math.round(
              active.reduce(
                (s, a) =>
                  s +
                  ((a.featureUsage30d as Record<string, number>)[f.key] ?? 0) * a.activeUsers30d,
                0,
              ) / users,
            );
      return {
        key: f.key,
        label: f.label,
        pct: pct ?? null,
        basePct,
        available: f.plans.includes(account.plan),
      };
    }),
  };
}

/** The front page: the last week's figures, the biggest moves, the metrics that jumped. */
export function overview(data: Analytics) {
  const list = featureList(data);
  const movers = [...list]
    .filter((f) => f.changePct !== null)
    .sort((a, b) => Math.abs(b.changePct ?? 0) - Math.abs(a.changePct ?? 0))
    .slice(0, 5)
    .map((f) => ({
      key: f.key,
      label: f.label,
      changePct: f.changePct,
      activeAccounts: f.activeAccounts,
    }));
  const last = lastFullWeek(data);
  const weekList = data.weeks.map((w) => w.week);
  const before = weekList[weekList.indexOf(last) - 1] ?? last;
  const jumps = data.metrics
    .map((m) => ({
      key: m.key,
      label: m.label,
      unit: m.unit,
      before: m.values[before] ?? 0,
      now: m.values[last] ?? 0,
      note: m.note ?? null,
    }))
    .filter((m) => m.before > 0 && (m.now / m.before >= 2 || m.now / m.before <= 0.5))
    .sort((a, b) => b.now / b.before - a.now / a.before);
  return {
    week: last,
    previousWeek: before,
    features: list.length,
    top: [...list]
      .sort((a, b) => b.activeAccounts - a.activeAccounts)
      .slice(0, 5)
      .map((f) => ({
        key: f.key,
        label: f.label,
        activeAccounts: f.activeAccounts,
        activeUsers: f.activeUsers,
      })),
    movers,
    jumps,
  };
}

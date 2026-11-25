/** The back-office's formats and words. */
const EUR = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});
const DAY = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
});
const STAMP = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Paris',
});

export const eur = (n: number) => EUR.format(n);
export const int = (n: number) => n.toLocaleString('fr-FR');
/** « 5,2 M€ ». */
export const millions = (n: number) =>
  `${(n / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })}\u00a0M€`;
/** « 28/02/2027 ». */
export const day = (d: string) => DAY.format(new Date(`${d.slice(0, 10)}T00:00:00Z`));
/** « 27/11/26 10:20 ». */
export const stamp = (d: string) => STAMP.format(new Date(d));

export const HEALTH: Record<
  string,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  good: { label: 'Bon', tone: 'success' },
  watch: { label: 'À surveiller', tone: 'warning' },
  risk: { label: 'À risque', tone: 'danger' },
  churned: { label: 'Perdu', tone: 'neutral' },
};

export const FEATURE: Record<string, string> = {
  kanban: 'Kanban',
  liste: 'Liste',
  gantt: 'Gantt',
  temps: 'Temps',
  charge: 'Charge',
  rapports: 'Rapports',
  mobile: 'Mobile',
  invites: 'Invités',
  slack: 'Slack',
  import: 'Imports',
  api: 'API',
  ia: 'IA',
};

export const LOG_LEVEL: Record<string, 'neutral' | 'warning' | 'danger'> = {
  info: 'neutral',
  warning: 'warning',
  error: 'danger',
};

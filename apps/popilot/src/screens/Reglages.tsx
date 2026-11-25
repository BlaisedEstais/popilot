/**
 * Réglages: when the agent works (the triggers), how the PO plugs their Claude Code into POpilot
 * (the MCP's address, a token shown once, the command, the tutorial step by step), the access code
 * (real calls and free generation) and the cost caps, read only (cahier V2 § 7 and § 8,
 * `docs/v2/architecture.md` § 6, § 10, § 12, § 13).
 */
import { ApiError, type McpTokenCreated, type Settings, type Triggers } from '@popilot/popilot-api';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  cn,
  formatDay,
  formatInt,
  formatPercent,
  formatTime,
  formatUsd,
  IconChip,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
  Mono,
  PageHeader,
  toast,
} from '@popilot/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  BookOpenCheck,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  CircleAlert,
  Copy,
  Eye,
  History,
  KeyRound,
  Layers,
  LockKeyhole,
  LockKeyholeOpen,
  Mail,
  Minus,
  PenLine,
  Plug,
  Plus,
  Radio,
  ShieldCheck,
  TriangleAlert,
  UserRound,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { keys, useApi } from '../api.ts';
import { ErrorState, Loading, Page, PageBody } from '../components/states.tsx';
import { useNavigate } from '../nav.ts';

type Day = Triggers['weeklyReview']['day'];

const DAYS: { id: Day; short: string; long: string }[] = [
  { id: 'mon', short: 'lun.', long: 'lundi' },
  { id: 'tue', short: 'mar.', long: 'mardi' },
  { id: 'wed', short: 'mer.', long: 'mercredi' },
  { id: 'thu', short: 'jeu.', long: 'jeudi' },
  { id: 'fri', short: 'ven.', long: 'vendredi' },
  { id: 'sat', short: 'sam.', long: 'samedi' },
  { id: 'sun', short: 'dim.', long: 'dimanche' },
];

const DAY_LONG = Object.fromEntries(DAYS.map((d) => [d.id, d.long])) as Record<Day, string>;

/** The official install command of Claude Code (code.claude.com/docs/en/setup, read 23/11/2026). */
const INSTALL_UNIX = 'curl -fsSL https://claude.ai/install.sh | bash';
const INSTALL_WINDOWS = 'irm https://claude.ai/install.ps1 | iex';
const SETUP_DOC = 'https://code.claude.com/docs/en/setup';

const FIELD =
  'h-9 rounded-lg border border-input bg-card px-3 text-[14px] text-foreground outline-none transition-colors focus:border-pilot-300 focus-visible:ring-2 focus-visible:ring-ring/30';

/** « 20 $ » for a round amount, « 12,50 $ » otherwise. */
function usd(n: number): string {
  return Number.isInteger(n) ? `${formatInt(n)} $` : formatUsd(n);
}

/** « 08:30 » → « 8 h 30 », « 17:00 » → « 17 h ». */
function hour(time: string): string {
  const [h = '0', m = '00'] = time.split(':');
  return m === '00' ? `${Number(h)} h` : `${Number(h)} h ${m}`;
}

function joinFr(words: string[]): string {
  return words.length <= 1
    ? (words[0] ?? '')
    : `${words.slice(0, -1).join(', ')} et ${words.at(-1)}`;
}

function dateTime(iso: string): string {
  return `${formatDay(iso)}, ${formatTime(iso)}`;
}

async function copy(text: string, title: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(title, { description: 'Dans le presse-papiers.' });
  } catch {
    toast.error('Copie impossible', {
      description: 'Le navigateur a refusé : sélectionnez le texte et copiez-le à la main.',
    });
  }
}

// ─── Small shared pieces ──────────────────────────────────────────────────────────────────────

/** An accessible on/off switch: green when on (an active mode, as on a flight deck). */
function Switch({
  checked,
  onChange,
  label,
  testId,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pilot-400',
        checked ? 'bg-success' : 'bg-ink-200 dark:bg-white/15',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'inline-block size-5 rounded-full bg-white shadow-xs transition-transform duration-200',
          checked ? 'translate-x-[18px]' : 'translate-x-0.5',
        )}
      />
    </button>
  );
}

/** A line of code or a secret, wrapped (never wider than the screen), with « Copier ». */
function CodeLine({
  value,
  copied,
  tone = 'default',
  testId,
}: {
  value: string;
  /** The toast's title: « Adresse copiée ». */
  copied: string;
  tone?: 'default' | 'warning';
  testId?: string;
}) {
  return (
    <div
      className={cn(
        'flex items-start gap-2 rounded-xl border py-1.5 pr-1.5 pl-3',
        tone === 'warning' ? 'border-warning-line bg-card' : 'border-border bg-muted/60',
      )}
    >
      <code
        className="min-w-0 flex-1 py-1 font-mono text-[12.5px] leading-relaxed text-foreground [overflow-wrap:anywhere]"
        data-testid={testId}
      >
        {value}
      </code>
      <Button size="xs" variant="secondary" onClick={() => void copy(value, copied)}>
        <Copy />
        Copier
      </Button>
    </div>
  );
}

/** One trigger: its glyph, what it does, its control on the right, its details under. */
function TriggerRow({
  icon,
  title,
  description,
  control,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: ReactNode;
  control?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="py-4 first:pt-1 last:pb-1">
      <div className="flex items-start gap-3">
        {icon}
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold leading-snug">{title}</div>
          <p className="mt-0.5 text-[12.5px] leading-snug text-muted-foreground">{description}</p>
        </div>
        {control}
      </div>
      {children ? <div className="mt-3 pl-10">{children}</div> : null}
    </div>
  );
}

// ─── 1. Triggers ──────────────────────────────────────────────────────────────────────────────

function TriggersCard({ triggers }: { triggers: Triggers }) {
  const api = useApi();
  const client = useQueryClient();
  const [draft, setDraft] = useState<Triggers>(triggers);
  const [batch, setBatch] = useState(String(triggers.batchSize));
  const batchSize = Number.parseInt(batch, 10);
  const batchValid = Number.isInteger(batchSize) && batchSize >= 1 && batchSize <= 50;
  const noDay = draft.schedule.enabled && draft.schedule.days.length === 0;
  const next: Triggers = { ...draft, batchSize: batchValid ? batchSize : triggers.batchSize };
  const dirty = JSON.stringify(next) !== JSON.stringify(triggers);

  const save = useMutation({
    mutationFn: (t: Triggers) => api.saveSettings({ triggers: t }),
    onSuccess: (settings) => {
      client.setQueryData<Settings>(keys.settings, settings);
      void client.invalidateQueries({ queryKey: keys.dashboard });
      toast.success('Déclencheurs enregistrés', {
        description: 'L’agent suit ces réglages dès maintenant ; le tableau de bord les montre.',
      });
    },
    onError: (e) => toast.error('Enregistrement impossible', { description: e.message }),
  });

  const setSchedule = (patch: Partial<Triggers['schedule']>) =>
    setDraft((d) => ({ ...d, schedule: { ...d.schedule, ...patch } }));
  const setReview = (patch: Partial<Triggers['weeklyReview']>) =>
    setDraft((d) => ({ ...d, weeklyReview: { ...d.weeklyReview, ...patch } }));
  const toggleDay = (day: Day) =>
    setSchedule({
      days: draft.schedule.days.includes(day)
        ? draft.schedule.days.filter((d) => d !== day)
        : DAYS.map((d) => d.id).filter((d) => d === day || draft.schedule.days.includes(d)),
    });
  const stepBatch = (delta: number) =>
    setBatch(String(Math.min(50, Math.max(1, (batchValid ? batchSize : 1) + delta))));

  return (
    <Card className="flex flex-col lg:col-span-7" data-testid="triggers">
      <CardHeader
        icon={<IconChip icon={Zap} hue="amber" size="sm" />}
        title="Déclencheurs"
        description="Quand l’agent se met au travail, à l’heure de Paris"
      />
      <CardContent className="flex-1 divide-y divide-border">
        <TriggerRow
          icon={<IconChip icon={Radio} hue="pilot" size="sm" />}
          title="À chaque élément"
          description="Chaque retour est lu dès son arrivée : une ou des demandes, l’enrichissement (back-office, backlog, roadmap, doc), le rattachement à un groupe."
          control={
            <Switch
              checked={draft.perItem}
              onChange={(perItem) => setDraft((d) => ({ ...d, perItem }))}
              label="Lire chaque élément dès son arrivée"
              testId="trigger-per-item"
            />
          }
        />
        <TriggerRow
          icon={<IconChip icon={Layers} hue="violet" size="sm" />}
          title="Consolidation à N éléments en attente"
          description="Quand N éléments lus attendent : regroupement, tickets créés ou mis à jour, repriorisation, brouillons de réponse, puis « À valider »."
        >
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center rounded-lg border border-input bg-card">
              <button
                type="button"
                onClick={() => stepBatch(-1)}
                disabled={batchValid && batchSize <= 1}
                className="inline-flex size-9 items-center justify-center text-secondary-foreground hover:text-foreground disabled:opacity-40"
                aria-label="Un de moins"
              >
                <Minus className="size-4" />
              </button>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={50}
                value={batch}
                onChange={(e) => setBatch(e.target.value)}
                onBlur={() => batchValid || setBatch(String(triggers.batchSize))}
                aria-label="Nombre d’éléments en attente avant la consolidation"
                aria-invalid={!batchValid}
                data-testid="trigger-batch"
                className="h-9 w-14 border-x border-input bg-transparent text-center font-display text-[16px] font-semibold tabular-nums outline-none [appearance:textfield] focus:bg-muted/50 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <button
                type="button"
                onClick={() => stepBatch(1)}
                disabled={batchValid && batchSize >= 50}
                className="inline-flex size-9 items-center justify-center text-secondary-foreground hover:text-foreground disabled:opacity-40"
                aria-label="Un de plus"
              >
                <Plus className="size-4" />
              </button>
            </div>
            <span className="text-[12.5px] text-muted-foreground">
              {batchValid
                ? 'N = la taille du test en direct par défaut, entre 1 et 50'
                : 'Un nombre entre 1 et 50'}
            </span>
          </div>
        </TriggerRow>
        <TriggerRow
          icon={<IconChip icon={CalendarClock} hue="blue" size="sm" />}
          title="À l’heure"
          description="La même consolidation à heure fixe, s’il y a de l’attente."
          control={
            <Switch
              checked={draft.schedule.enabled}
              onChange={(enabled) => setSchedule({ enabled })}
              label="Consolider à heure fixe"
              testId="trigger-schedule"
            />
          }
        >
          <div
            className={cn(
              'space-y-3 transition-opacity',
              !draft.schedule.enabled && 'pointer-events-none opacity-45',
            )}
            aria-disabled={!draft.schedule.enabled}
          >
            <fieldset className="flex flex-wrap gap-1.5">
              <legend className="sr-only">Jours</legend>
              {DAYS.map((d) => {
                const on = draft.schedule.days.includes(d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    aria-pressed={on}
                    aria-label={d.long}
                    disabled={!draft.schedule.enabled}
                    onClick={() => toggleDay(d.id)}
                    className={cn(
                      'inline-flex h-8 min-w-12 items-center justify-center gap-1 rounded-lg border px-2.5 text-[13px] font-medium transition-colors',
                      on
                        ? 'border-info-line bg-info-soft text-info-ink'
                        : 'border-border bg-card text-secondary-foreground hover:border-border-strong',
                    )}
                  >
                    {on ? <Check className="size-3.5" /> : null}
                    {d.short}
                  </button>
                );
              })}
            </fieldset>
            <label className="flex items-center gap-2.5 text-[13px] text-secondary-foreground">
              à
              <input
                type="time"
                value={draft.schedule.time}
                onChange={(e) => e.target.value && setSchedule({ time: e.target.value })}
                disabled={!draft.schedule.enabled}
                className={cn(FIELD, 'w-28 tabular-nums')}
                aria-label="Heure de la consolidation"
              />
            </label>
            {noDay ? (
              <p className="flex items-center gap-1.5 text-[12.5px] text-warning-ink">
                <TriangleAlert className="size-3.5" />
                Cochez au moins un jour, ou coupez l’horaire.
              </p>
            ) : null}
          </div>
        </TriggerRow>
        <TriggerRow
          icon={<IconChip icon={CalendarDays} hue="teal" size="sm" />}
          title="Revue hebdomadaire : rappel pour votre Claude Code"
          description={
            <>
              POpilot ne la lance pas : c’est votre Claude Code, branché par le MCP, qui la fait (la
              plus chère). Voir le{' '}
              <button
                type="button"
                onClick={() =>
                  document
                    .querySelector('[data-testid="tutorial"]')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
                className="font-medium text-agent-ink underline decoration-agent-line underline-offset-[3px] hover:decoration-agent"
                data-testid="review-tutorial-link"
              >
                tuto « Brancher Claude Code »
              </button>
              .
            </>
          }
          control={
            <Switch
              checked={draft.weeklyReview.enabled}
              onChange={(enabled) => setReview({ enabled })}
              label="Rappeler la revue hebdomadaire à votre Claude Code"
              testId="trigger-review"
            />
          }
        >
          <div
            className={cn(
              'flex flex-wrap items-center gap-2.5 text-[13px] text-secondary-foreground transition-opacity',
              !draft.weeklyReview.enabled && 'pointer-events-none opacity-45',
            )}
          >
            le
            <span className="relative inline-flex">
              <select
                value={draft.weeklyReview.day}
                onChange={(e) => setReview({ day: e.target.value as Day })}
                disabled={!draft.weeklyReview.enabled}
                className={cn(FIELD, 'w-36 cursor-pointer appearance-none pr-8')}
                aria-label="Jour de la revue"
              >
                {DAYS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.long}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            </span>
            à
            <input
              type="time"
              value={draft.weeklyReview.time}
              onChange={(e) => e.target.value && setReview({ time: e.target.value })}
              disabled={!draft.weeklyReview.enabled}
              className={cn(FIELD, 'w-28 tabular-nums')}
              aria-label="Heure de la revue"
            />
          </div>
        </TriggerRow>
      </CardContent>
      <CardFooter className="flex-wrap justify-end gap-2">
        <span className="mr-auto text-[12.5px]">
          {dirty ? 'Modifications non enregistrées' : 'Enregistré pour ce monde'}
        </span>
        {dirty ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setDraft(triggers);
              setBatch(String(triggers.batchSize));
            }}
          >
            Annuler
          </Button>
        ) : null}
        <Button
          variant="validate"
          size="sm"
          disabled={!dirty || !batchValid || noDay}
          loading={save.isPending}
          onClick={() => save.mutate(next)}
          data-testid="triggers-save"
        >
          <Check />
          Enregistrer
        </Button>
      </CardFooter>
    </Card>
  );
}

const ACCESS_KEY = ['access'] as const;

// ─── 3. Access code ───────────────────────────────────────────────────────────────────────────

function AccessCard({ fallback }: { fallback: Settings['access'] }) {
  const api = useApi();
  const client = useQueryClient();
  const [code, setCode] = useState('');
  // The access of this browser, from its own route (`GET /api/access`); the settings' copy until then.
  const status = useQuery({ queryKey: ACCESS_KEY, queryFn: () => api.accessStatus() });
  const access = status.data ?? fallback;
  const send = useMutation({
    mutationFn: (c: string) => api.access(c),
    onSuccess: (granted) => {
      setCode('');
      client.setQueryData(ACCESS_KEY, granted);
      void client.invalidateQueries({ queryKey: keys.settings });
      void client.invalidateQueries({ queryKey: keys.dashboard });
      void client.invalidateQueries({ queryKey: keys.scenarios });
      toast.success('Code accepté', {
        description: 'Appels réels et génération libre ouverts dans ce navigateur.',
      });
    },
  });
  const error = send.error;
  return (
    <Card data-testid="access">
      <CardHeader
        icon={
          <IconChip
            icon={access.granted ? LockKeyholeOpen : LockKeyhole}
            hue={access.granted ? 'emerald' : 'ink'}
            size="sm"
          />
        }
        title="Code d’accès"
        description="Pour les appels réels au modèle et la génération libre"
        actions={
          access.granted ? (
            <Badge tone="success" size="sm" icon={Check}>
              Ouvert
            </Badge>
          ) : (
            <Badge tone="neutral" size="sm" icon={LockKeyhole}>
              Fermé
            </Badge>
          )
        }
      />
      <CardContent className="space-y-3">
        <p className="text-[13px] leading-relaxed text-secondary-foreground">
          {access.granted
            ? `Ouvert dans ce navigateur${access.expiresAt ? ` jusqu’au ${dateTime(access.expiresAt)}` : ''}. Les étapes de l’agent appellent le vrai modèle, dans les plafonds ci-dessous.`
            : 'Le code ouvre, pour 12 h dans ce navigateur, les appels réels au modèle et la génération libre. Sans code, la visite, le rejeu et les scénarios préparés restent ouverts à tous.'}
        </p>
        {access.granted ? null : (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim()) send.mutate(code.trim());
            }}
          >
            <input
              type="password"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (send.isError) send.reset();
              }}
              autoComplete="off"
              placeholder="Code d’accès"
              aria-label="Code d’accès"
              aria-invalid={send.isError}
              data-testid="access-code"
              className={cn(FIELD, 'min-w-0 flex-1')}
            />
            <Button
              type="submit"
              variant="ink"
              disabled={!code.trim()}
              loading={send.isPending}
              data-testid="access-submit"
            >
              Valider
            </Button>
          </form>
        )}
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger-line bg-danger-soft px-3 py-2.5 text-[12.5px] leading-snug text-danger-ink"
            data-testid="access-error"
          >
            <TriangleAlert className="mt-px size-3.5 shrink-0" />
            <span>
              {error instanceof ApiError && error.status === 429
                ? 'Trop d’essais : réessayez dans une minute.'
                : error.message}
            </span>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

// ─── 4. Caps ──────────────────────────────────────────────────────────────────────────────────

function CapsCard({ caps }: { caps: Settings['caps'] }) {
  const go = useNavigate();
  const tiles = [
    { label: 'Par jour', value: usd(caps.dayUsd), note: 'minuit, heure de Paris' },
    { label: 'Par semaine', value: usd(caps.weekUsd), note: 'du lundi au dimanche' },
    {
      label: 'Alerte',
      value: formatPercent(caps.warnRatio),
      note: `${usd(caps.dayUsd * caps.warnRatio)} / ${usd(caps.weekUsd * caps.warnRatio)}`,
    },
  ];
  return (
    <Card data-testid="caps">
      <CardHeader
        icon={<IconChip icon={Wallet} hue="amber" size="sm" />}
        title="Coûts et plafonds"
        description="Une seule garde pour toute la démo, tous visiteurs confondus"
      />
      <CardContent className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-xl bg-muted/70 px-3 py-2.5">
              <div className="text-[11.5px] font-medium text-muted-foreground">{t.label}</div>
              <div className="mt-0.5 font-display text-[20px] font-semibold leading-tight tracking-[-0.02em] tabular-nums">
                {t.value}
              </div>
              <div className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{t.note}</div>
            </div>
          ))}
        </div>
        <ul className="space-y-1.5 text-[12.5px] leading-snug text-secondary-foreground">
          <li className="flex gap-2">
            <Mail className="mt-0.5 size-3.5 shrink-0 text-warning" />
            Un mail prévient Blaise à {formatPercent(caps.warnRatio)} du jour ou de la semaine, et
            au premier refus.
          </li>
          <li className="flex gap-2">
            <History className="mt-0.5 size-3.5 shrink-0 text-info" />
            Au-delà, la démo rejoue les réponses enregistrées jusqu’à la fin de la période, et le
            dit.
          </li>
        </ul>
      </CardContent>
      <CardFooter>
        <span className="mr-auto">Lecture seule</span>
        <Button variant="secondary" size="sm" onClick={() => go('/couts')} data-testid="caps-link">
          Voir les coûts
          <ArrowRight />
        </Button>
      </CardFooter>
    </Card>
  );
}

/** The world's MCP token lives in the gateway (`/_world/mcp-token`), not in the settings. */
const MCP_TOKEN_KEY = ['mcp-token'] as const;

// ─── 2. Claude Code ───────────────────────────────────────────────────────────────────────────

function ConnectCard({ mcp }: { mcp: Settings['mcp'] }) {
  const api = useApi();
  const client = useQueryClient();
  const [created, setCreated] = useState<McpTokenCreated | null>(null);
  const create = useMutation({
    mutationFn: () => api.createMcpToken(),
    onSuccess: (token) => {
      setCreated(token);
      void client.invalidateQueries({ queryKey: MCP_TOKEN_KEY });
      toast.success('Jeton créé', {
        description: 'Copiez-le maintenant : il ne sera plus montré.',
      });
    },
    onError: (e) => toast.error('Jeton non créé', { description: e.message }),
  });
  const current = useQuery({ queryKey: MCP_TOKEN_KEY, queryFn: () => api.mcpToken() });
  const revoke = useMutation({
    mutationFn: () => api.revokeMcpToken(),
    onSuccess: () => {
      setCreated(null);
      client.setQueryData(MCP_TOKEN_KEY, null);
      toast.success('Jeton révoqué', {
        description: 'Le Claude Code qui s’en servait n’a plus accès à POpilot.',
      });
    },
    onError: (e) => toast.error('Révocation impossible', { description: e.message }),
  });
  return (
    <Card className="self-start lg:sticky lg:top-4 lg:col-span-5" data-testid="mcp">
      <CardHeader
        icon={<IconChip icon={Plug} hue="pilot" size="sm" />}
        title="Brancher Claude Code"
        description="Votre Claude Code travaille dans ce monde, par le MCP de POpilot"
      />
      <CardContent className="space-y-5">
        <div className="space-y-1.5">
          <div className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
            Adresse du MCP
          </div>
          <CodeLine value={mcp.url} copied="Adresse copiée" testId="mcp-url" />
          <p className="text-[12px] text-muted-foreground">
            Transport HTTP ; chaque requête porte un jeton de ce monde.
          </p>
        </div>

        {created ? (
          <div
            className="space-y-3 rounded-2xl border border-warning-line bg-warning-soft p-3.5"
            data-testid="mcp-created"
          >
            <div className="flex items-start gap-2.5">
              <Eye className="mt-0.5 size-4 shrink-0 text-warning-ink" />
              <div className="min-w-0 flex-1 text-[13px] leading-snug text-warning-ink">
                <span className="font-semibold">Montré une seule fois.</span> Copiez le jeton ou,
                mieux, la commande entière : POpilot n’en garde que l’empreinte.
              </div>
              <button
                type="button"
                onClick={() => setCreated(null)}
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-warning-ink hover:bg-warning-line/40"
                aria-label="Masquer le jeton"
              >
                <X className="size-3.5" />
              </button>
            </div>
            <div className="space-y-1.5">
              <div className="text-[12px] font-semibold text-warning-ink">Jeton</div>
              <CodeLine
                value={created.token}
                copied="Jeton copié"
                tone="warning"
                testId="mcp-token"
              />
            </div>
            <div className="space-y-1.5">
              <div className="text-[12px] font-semibold text-warning-ink">
                Commande à coller dans un terminal
              </div>
              <CodeLine
                value={created.command}
                copied="Commande copiée"
                tone="warning"
                testId="mcp-command"
              />
            </div>
          </div>
        ) : (
          <Button
            variant="ink"
            className="w-full"
            loading={create.isPending}
            onClick={() => create.mutate()}
            data-testid="mcp-create"
          >
            <KeyRound />
            Créer un jeton
          </Button>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
              Jeton de ce monde
            </div>
            {created ? (
              <Button
                variant="ghost"
                size="xs"
                loading={create.isPending}
                onClick={() => create.mutate()}
              >
                <Plus />
                En créer un autre
              </Button>
            ) : null}
          </div>
          {current.data ? (
            <div
              className="flex items-center gap-3 rounded-xl border border-border px-3 py-2.5"
              data-testid="mcp-tokens"
            >
              <KeyRound className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium">Claude Code de Camille</div>
                <div className="text-[12px] text-muted-foreground">
                  Créé le {dateTime(current.data.createdAt)} ·{' '}
                  {current.data.lastUsedAt
                    ? `servi le ${dateTime(current.data.lastUsedAt)}`
                    : 'jamais servi'}
                </div>
              </div>
              <Menu>
                <MenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="xs"
                    loading={revoke.isPending}
                    className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                  >
                    Révoquer
                  </Button>
                </MenuTrigger>
                <MenuContent align="end" className="w-64">
                  <MenuLabel>Révoquer ce jeton ?</MenuLabel>
                  <p className="px-2.5 pb-2 text-[12.5px] leading-snug text-muted-foreground">
                    Le Claude Code qui s’en sert perd l’accès tout de suite. Un nouveau jeton se
                    crée en un clic.
                  </p>
                  <MenuSeparator />
                  <MenuItem
                    onSelect={() => revoke.mutate()}
                    className="text-danger-ink [&_svg]:text-danger-ink"
                    data-testid="mcp-revoke"
                  >
                    <X />
                    Révoquer le jeton
                  </MenuItem>
                </MenuContent>
              </Menu>
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-border px-3 py-3 text-[12.5px] text-muted-foreground">
              Aucun jeton : aucun Claude Code n’est branché sur ce monde. Un nouveau jeton remplace
              le précédent.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function Step({
  n,
  title,
  last = false,
  children,
}: {
  n: number;
  title: string;
  last?: boolean;
  children: ReactNode;
}) {
  return (
    <li className={cn('relative flex gap-3.5', last ? 'pb-0' : 'pb-6')}>
      {last ? null : (
        <span aria-hidden className="absolute top-8 bottom-1 left-[13.5px] w-px bg-border" />
      )}
      <span className="relative inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-ink-900 font-display text-[13px] font-semibold text-white tabular-nums ring-4 ring-card dark:bg-white dark:text-ink-900">
        {n}
      </span>
      <div className="min-w-0 flex-1 space-y-2 pt-0.5">
        <div className="text-[14px] font-semibold leading-snug">{title}</div>
        {children}
      </div>
    </li>
  );
}

function TutorialCard({ settings }: { settings: Settings }) {
  const { mcp, triggers } = settings;
  const reads = mcp.tools.filter((t) => !t.writes);
  const writes = mcp.tools.filter((t) => t.writes);
  const command = `claude mcp add --transport http popilot ${mcp.url} --header "Authorization: Bearer pp_…"`;
  const schedule = triggers.schedule.enabled
    ? `${joinFr(triggers.schedule.days.map((d) => DAY_LONG[d]))} à ${hour(triggers.schedule.time)}`
    : null;
  const review = triggers.weeklyReview.enabled
    ? `le ${DAY_LONG[triggers.weeklyReview.day]} à ${hour(triggers.weeklyReview.time)}`
    : null;
  const text = 'text-[13px] leading-relaxed text-secondary-foreground';
  return (
    <Card className="lg:col-span-7" data-testid="tutorial">
      <CardHeader
        icon={<IconChip icon={BookOpenCheck} hue="ink" size="sm" />}
        title="Le tuto, pas à pas"
        description="Le gros du travail (regroupement, tickets, repriorisation, revue) est prévu pour votre Claude Code"
      />
      <CardContent>
        <ol>
          <Step n={1} title="Installer Claude Code">
            <p className={text}>
              Dans un terminal (macOS, Linux ou WSL), puis <Mono>claude --version</Mono> pour
              vérifier. Il faut un compte Claude Pro, Max, Team, Enterprise ou Console.
            </p>
            <CodeLine value={INSTALL_UNIX} copied="Commande copiée" />
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              Sous Windows, dans PowerShell :{' '}
              <Mono className="[overflow-wrap:anywhere]">{INSTALL_WINDOWS}</Mono>. Les autres façons
              d’installer :{' '}
              <a
                href={SETUP_DOC}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-agent-ink underline-offset-4 hover:underline"
              >
                la doc d’installation
              </a>
            </p>
          </Step>
          <Step n={2} title="Créer un jeton">
            <p className={text}>
              Bouton « Créer un jeton » de la carte « Brancher Claude Code ». Il n’est montré qu’une
              fois ; vous pouvez le révoquer à tout moment.
            </p>
          </Step>
          <Step n={3} title="Coller la commande">
            <p className={text}>
              La commande complète, jeton compris, s’affiche à la création. Sa forme :
            </p>
            <CodeLine value={command} copied="Commande copiée" testId="tutorial-command" />
          </Step>
          <Step n={4} title="Vérifier">
            <CodeLine value="claude mcp list" copied="Commande copiée" />
            <p className={text}>« popilot » doit figurer dans la liste, connecté.</p>
          </Step>
          <Step n={5} title="Lui demander le travail">
            <p className={text}>Dans Claude Code, par exemple :</p>
            <blockquote className="rounded-xl border-l-2 border-agent bg-agent-soft px-3.5 py-2.5 text-[13.5px] leading-relaxed text-foreground">
              « Lis les éléments à valider dans POpilot et propose un regroupement »
            </blockquote>
          </Step>
          <Step n={6} title="Ce que POpilot le laisse faire">
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { title: 'Lire', icon: Eye, tools: reads, tone: 'info' as const },
                { title: 'Proposer', icon: PenLine, tools: writes, tone: 'agent' as const },
              ].map((col) => (
                <div key={col.title} className="rounded-xl border border-border p-3">
                  <div className="mb-2 flex items-center gap-2">
                    <Badge tone={col.tone} size="sm" icon={col.icon}>
                      {col.title}
                    </Badge>
                    <span className="text-[12px] text-muted-foreground">
                      {col.tools.length} outil{col.tools.length > 1 ? 's' : ''}
                    </span>
                  </div>
                  <ul className="space-y-1.5">
                    {col.tools.map((t) => (
                      <li key={t.name} className="text-[12.5px] leading-snug">
                        <Mono className="text-foreground">{t.name}</Mono>
                        <span className="block text-muted-foreground">{t.description}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="flex gap-2 text-[12.5px] leading-snug text-secondary-foreground">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-success" />
              Toute écriture passe par « À valider » : rien ne change sans votre feu vert. Les
              outils tiers ont chacun leur MCP ; jamais d’accès direct à leur base.
            </p>
          </Step>
          <Step n={7} title="L’horaire conseillé" last>
            <p className={text}>
              Plusieurs fois par semaine pour l’opérationnel (regroupement, tickets,
              repriorisation), une fois par semaine pour la revue.
            </p>
            <div className="flex flex-wrap gap-2 text-[12.5px]">
              <Badge tone="outline" icon={CalendarClock}>
                {schedule ? `Consolidation : ${schedule}` : 'Pas d’horaire réglé'}
              </Badge>
              <Badge tone="outline" icon={CalendarDays}>
                {review ? `Revue : ${review}` : 'Pas de revue réglée'}
              </Badge>
            </div>
          </Step>
        </ol>
      </CardContent>
    </Card>
  );
}

// ─── The page ─────────────────────────────────────────────────────────────────────────────────

/** The settings before `/api/settings` exists: the cahier's caps, the state « avant »'s triggers. */
function defaultSettings(): Settings {
  return {
    triggers: {
      perItem: true,
      batchSize: 6,
      schedule: { enabled: true, days: ['mon', 'wed', 'fri'], time: '08:30' },
      weeklyReview: { enabled: true, day: 'fri', time: '17:00' },
    },
    mcp: { url: `${window.location.origin}/popilot/mcp`, tools: [] },
    access: { granted: false, expiresAt: null },
    caps: { dayUsd: 20, weekUsd: 50, warnRatio: 0.6 },
    po: { name: 'Camille Martin', email: 'camille.martin@jalon.example', role: 'Product Owner' },
  };
}

export function Reglages() {
  const api = useApi();
  const settings = useQuery({ queryKey: keys.settings, queryFn: () => api.settings() });

  if (settings.isPending) return <Loading rows={3} />;
  // Before the orchestration serves `/api/settings`, the page still plugs Claude Code in (the
  // token is the gateway's) and takes the access code (the portage's), on default settings.
  const waiting =
    settings.isError && settings.error instanceof ApiError && settings.error.status === 404;
  if (settings.isError && !waiting)
    return <ErrorState error={settings.error} retry={() => void settings.refetch()} />;
  const s = settings.data ?? defaultSettings();

  return (
    <Page>
      <PageHeader
        className="px-4 md:px-8"
        eyebrow={
          <>
            <UserRound className="size-3.5" />
            {s.po.name} · {s.po.role}
          </>
        }
        title="Réglages"
        description="Quand l’agent travaille, comment brancher votre Claude Code, et ce qui protège la démo."
      />
      <PageBody>
        {waiting ? (
          <Card
            variant="muted"
            className="flex items-start gap-3 p-4 text-[13px]"
            data-testid="settings-waiting"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning-ink" />
            <p>
              <span className="font-semibold">Les déclencheurs attendent leur API</span> (
              <code>/api/settings</code>, chantier d’orchestration) : ils sont montrés à leurs
              valeurs par défaut et ne s’enregistrent pas encore. Le jeton du MCP et le code d’accès
              marchent déjà.
            </p>
          </Card>
        ) : null}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 [&>*]:min-w-0">
          <TriggersCard key={JSON.stringify(s.triggers)} triggers={s.triggers} />
          <div className="space-y-5 lg:col-span-5">
            <AccessCard fallback={s.access} />
            <CapsCard caps={s.caps} />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 [&>*]:min-w-0">
          <ConnectCard mcp={s.mcp} />
          <TutorialCard settings={s} />
        </div>
      </PageBody>
    </Page>
  );
}

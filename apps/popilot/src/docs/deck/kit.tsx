/**
 * The deck's building blocks. A slide is laid out on a fixed stage of 1280 × 720 (the proportions
 * of a laptop screen, where the design system's components keep their natural sizes), then scaled
 * to its frame: 1.5 at 1920 × 1080. Everything is HTML and CSS with `@popilot/ui` and the color
 * roles (cyan = what the agent does, green = what the PO validates, ink = the code); the
 * diagrams are made of cards and arrows, never of a drawn SVG.
 */
import { Badge, cn, LogoMark } from '@popilot/ui';
import { ArrowDown, ArrowRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { CAPTURES, type CaptureKey } from './captures.ts';
import { FIGURES, type FigureKey } from './figures.ts';

export const STAGE_W = 1280;
export const STAGE_H = 720;

export type PartId =
  | 'ouverture'
  | 'demo'
  | 'planc'
  | 'architecture'
  | 'demarche'
  | 'conclusion'
  | 'reserve';

export interface Part {
  label: string;
  /** On the 20-minute path (plan C and the reserve are not). */
  main: boolean;
  /** Under the part's name, in the plan. */
  hint?: string;
}

export const PARTS: Record<PartId, Part> = {
  ouverture: { label: 'Ouverture', main: true },
  demo: { label: 'Démonstration', main: true },
  planc: { label: 'Plan C', main: false, hint: 'si le réseau lâche : la démo en captures' },
  architecture: { label: 'Architecture', main: true },
  demarche: { label: 'Démarche', main: true },
  conclusion: { label: 'Conclusion', main: true },
  reserve: { label: 'Réserve', main: false, hint: 'pour les questions' },
};

export interface SlideContext {
  /** 1-based. */
  n: number;
  total: number;
  /** The rank of this slide in its part, and the part's size. */
  inPart: number;
  partSize: number;
  /** The number of another slide (to say « plan C : 5 à 12 »). */
  numberOf: (id: string) => number;
}

export interface SlideDef {
  id: string;
  part: PartId;
  /** Its name in the plan. */
  label: string;
  /** Speaking time, in seconds. */
  seconds: number;
  dark?: boolean;
  /** The verdict, as the slide's title; a slide without one lays out its own page. */
  title?: ReactNode;
  body: (ctx: SlideContext) => ReactNode;
  /** What the speaker says (first person), shown apart from the slide. */
  notes: ReactNode;
  /** Where each claim can be checked. */
  sources?: string[];
}

/** « 1 min 15 », « 45 s ». */
export function formatSeconds(s: number): string {
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (!m) return `${r} s`;
  return r ? `${m} min ${String(r).padStart(2, '0')}` : `${m} min`;
}

/** « 10:30 ». */
export function formatClock(s: number): string {
  const m = Math.floor(Math.abs(s) / 60);
  const r = Math.abs(s) % 60;
  return `${s < 0 ? '−' : ''}${m}:${String(r).padStart(2, '0')}`;
}

// ── The frame ────────────────────────────────────────────────────────────────

function CockpitGlow() {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_80%_at_100%_0%,oklch(0.635_0.228_355/0.34),transparent_62%),radial-gradient(40%_70%_at_0%_100%,oklch(0.55_0.2_285/0.28),transparent_60%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.06] [background-image:linear-gradient(white_1px,transparent_1px),linear-gradient(90deg,white_1px,transparent_1px)] [background-size:32px_32px] [mask-image:linear-gradient(180deg,black,transparent_90%)]"
      />
    </>
  );
}

function PaperGlow() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 bg-[radial-gradient(38%_55%_at_100%_0%,oklch(0.635_0.228_355/0.07),transparent_70%)]"
    />
  );
}

export function SlideFrame({ slide, ctx }: { slide: SlideDef; ctx: SlideContext }) {
  const part = PARTS[slide.part];
  return (
    <div
      data-slide={slide.id}
      className={cn(
        'relative flex flex-col overflow-hidden font-sans antialiased',
        slide.dark ? 'dark bg-ink-950 text-white' : 'bg-background text-foreground',
      )}
      style={{ width: STAGE_W, height: STAGE_H }}
    >
      {slide.dark ? <CockpitGlow /> : <PaperGlow />}
      <div className="relative flex min-h-0 flex-1 flex-col px-16 pt-11">
        {slide.title ? (
          <header className="shrink-0">
            <div className="flex items-center gap-2.5 text-[12.5px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
              <span className="h-[3px] w-5 rounded-full bg-current opacity-60" aria-hidden />
              {part.label}
              {ctx.partSize > 1 ? (
                <span className="font-mono text-[12px] font-normal tracking-normal normal-case">
                  {ctx.inPart} / {ctx.partSize}
                </span>
              ) : null}
            </div>
            <h2 className="mt-3 max-w-[1100px] font-display text-[37px] leading-[1.13] font-semibold tracking-[-0.03em] text-balance">
              {slide.title}
            </h2>
          </header>
        ) : null}
        <div
          data-slide-body
          className={cn('relative min-h-0 flex-1 overflow-hidden', slide.title ? 'mt-7' : '')}
        >
          {slide.body(ctx)}
        </div>
      </div>
      <footer className="relative flex h-12 shrink-0 items-center justify-between px-16 text-[12.5px] text-muted-foreground">
        <span className="flex items-center gap-2">
          <LogoMark size={18} />
          <span className="font-display font-semibold tracking-[-0.02em] text-foreground">
            <span className={slide.dark ? 'text-pilot-300' : 'text-pilot-600'}>PO</span>pilot
          </span>
          <span>· restitution Thiga</span>
        </span>
        <span className="font-mono tabular-nums" data-testid="slide-number">
          {ctx.n} / {ctx.total}
        </span>
      </footer>
    </div>
  );
}

// ── Figures to confirm ───────────────────────────────────────────────────────

/** The visible mark of a figure not confirmed yet. */
export function Tbc({ hint, className }: { hint?: string; className?: string }) {
  return (
    <span
      className={cn(
        'rounded-md border border-dashed border-warning-line bg-warning-soft px-1.5 text-warning-ink [box-decoration-break:clone]',
        className,
      )}
      data-tbc
    >
      {hint ? `${hint} ` : null}
      <span className="text-[0.72em] font-semibold whitespace-nowrap">⟨à confirmer⟩</span>
    </span>
  );
}

/** A figure of `figures.ts`: its value once confirmed, until then its hint and the mark. */
export function Fig({ k, className }: { k: FigureKey; className?: string }) {
  const f = FIGURES[k];
  if (f.value !== null) return <span className={className}>{f.value}</span>;
  return <Tbc hint={f.hint} className={className} />;
}

// ── Blocks ───────────────────────────────────────────────────────────────────

/** Who does a step: the code (ink), the AI (cyan), the PO (green). */
export type Role = 'code' | 'ia' | 'po' | 'outil';

const ROLE_BADGE: Record<
  Role,
  { tone: 'outline' | 'agent' | 'success' | 'neutral'; text: string }
> = {
  code: { tone: 'outline', text: 'code' },
  ia: { tone: 'agent', text: 'IA' },
  po: { tone: 'success', text: 'PO' },
  outil: { tone: 'neutral', text: 'outil' },
};

export function RoleTag({
  by,
  children,
  className,
}: {
  by: Role;
  children?: ReactNode;
  className?: string;
}) {
  const r = ROLE_BADGE[by];
  return (
    <Badge tone={r.tone} className={cn('h-6 rounded-md px-2 text-[12px]', className)}>
      {children ?? r.text}
    </Badge>
  );
}

const BOX_TONE: Record<Role | 'plain' | 'warn', string> = {
  plain: 'border-border bg-card shadow-card',
  code: 'border-border bg-card shadow-card',
  ia: 'border-agent-line bg-card shadow-card',
  po: 'border-success-line bg-card shadow-card',
  outil: 'border-border bg-card shadow-card',
  warn: 'border-warning-line bg-warning-soft',
};

const BOX_EDGE: Partial<Record<Role | 'plain' | 'warn', string>> = {
  ia: 'bg-agent',
  po: 'bg-success',
  code: 'bg-ink-400',
};

/** A card of a diagram: a title, a line or two; its left edge says who does it. */
export function Box({
  tone = 'plain',
  icon: Icon,
  title,
  children,
  className,
  edge = true,
}: {
  tone?: Role | 'plain' | 'warn';
  icon?: LucideIcon;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
  edge?: boolean;
}) {
  const edgeColor = edge ? BOX_EDGE[tone] : undefined;
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border px-5 py-3.5',
        BOX_TONE[tone],
        className,
      )}
    >
      {edgeColor ? (
        <span aria-hidden className={cn('absolute inset-y-0 left-0 w-[3px]', edgeColor)} />
      ) : null}
      {title ? (
        <div className="flex items-center gap-2 font-display text-[17.5px] leading-tight font-semibold tracking-[-0.015em]">
          {Icon ? (
            <Icon className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />
          ) : null}
          <span className="min-w-0">{title}</span>
        </div>
      ) : null}
      {children ? (
        <div
          className={cn(
            'text-[15px] leading-snug text-secondary-foreground',
            title ? 'mt-1.5' : '',
          )}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** An arrow between two blocks of a diagram. */
export function Arrow({
  dir = 'right',
  label,
  className,
}: {
  dir?: 'right' | 'down';
  label?: ReactNode;
  className?: string;
}) {
  const Icon = dir === 'right' ? ArrowRight : ArrowDown;
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center gap-1 text-ink-400',
        dir === 'down' ? 'flex-col' : '',
        className,
      )}
    >
      <Icon className="size-5" strokeWidth={2.25} />
      {label ? (
        <span className="text-[11.5px] font-medium text-muted-foreground">{label}</span>
      ) : null}
    </span>
  );
}

/** A big figure, its label under it. */
export function Stat({
  value,
  label,
  className,
  accent,
}: {
  value: ReactNode;
  label: ReactNode;
  className?: string;
  accent?: string;
}) {
  return (
    <div
      className={cn('rounded-2xl border border-border bg-card px-5 py-4 shadow-card', className)}
    >
      <div
        className="font-display text-[40px] leading-none font-semibold tracking-[-0.035em] tabular-nums"
        style={accent ? { color: accent } : undefined}
      >
        {value}
      </div>
      <div className="mt-2 text-[14px] leading-snug text-secondary-foreground">{label}</div>
    </div>
  );
}

/** A real screenshot, in a frame. */
export function Shot({
  k,
  className,
  position = 'top',
}: {
  k: CaptureKey;
  className?: string;
  position?: 'top' | 'center';
}) {
  const c = CAPTURES[k];
  return (
    <figure
      className={cn(
        'overflow-hidden rounded-2xl border border-border bg-card shadow-raised',
        className,
      )}
    >
      <img
        src={c.src}
        alt={c.alt}
        className={cn(
          'block size-full object-cover',
          position === 'top' ? 'object-top' : 'object-center',
        )}
        draggable={false}
      />
    </figure>
  );
}

/** A small uppercase heading inside a slide. */
export function Kicker({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'text-[12px] font-semibold tracking-[0.1em] text-muted-foreground uppercase',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** A monospace bit: an identifier, a route, a command. */
export function Code({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <code
      className={cn(
        'rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.86em] text-foreground',
        className,
      )}
    >
      {children}
    </code>
  );
}

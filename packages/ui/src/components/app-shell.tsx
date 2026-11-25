import { type LucideIcon, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useState,
} from 'react';
import { cn } from '../lib/cn.ts';

/** Whether the sidebar is folded to its icons (`Sidebar collapsed`): its parts read it here. */
const CollapsedContext = createContext(false);

/** Whether the sidebar around is folded to its icons. */
export function useSidebarCollapsed(): boolean {
  return useContext(CollapsedContext);
}

/**
 * The sidebar's fold (Blaise, 25/11): one click folds it to its icons; it also folds by itself
 * while a side panel is open (`panelOpen`: one level or two) and comes back when it closes. A
 * choice made by hand wins over the automatic one, for the rest of the visit.
 */
export function useSidebarFold(panelOpen: boolean): { collapsed: boolean; toggle: () => void } {
  const [manual, setManual] = useState<boolean | null>(null);
  const collapsed = manual ?? panelOpen;
  const toggle = useCallback(() => setManual(!collapsed), [collapsed]);
  return { collapsed, toggle };
}

/** The button that folds and unfolds the sidebar. */
export function SidebarToggle({
  collapsed,
  onToggle,
  className,
}: {
  collapsed: boolean;
  onToggle: () => void;
  className?: string;
}) {
  const label = collapsed ? 'Déplier la barre latérale' : 'Replier la barre latérale';
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      aria-expanded={!collapsed}
      title={label}
      data-testid="sidebar-toggle"
      className={cn(
        'inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-accent hover:text-foreground',
        className,
      )}
    >
      <Icon className="size-[18px]" />
    </button>
  );
}

/**
 * The frame of an app inside a tab of the fake browser: a sidebar on the left, the page on the
 * right, each scrolling on its own. Every tool of the demo can use it with its own sidebar.
 */
export function AppShell({
  sidebar,
  children,
  className,
}: {
  sidebar: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn('grid h-full min-h-0 grid-cols-[auto_minmax(0,1fr)] bg-background', className)}
    >
      {sidebar}
      <div className="flex min-h-0 min-w-0 flex-col">{children}</div>
    </div>
  );
}

export function Sidebar({
  className,
  children,
  collapsed = false,
}: {
  className?: string;
  children: ReactNode;
  /** Folded to its icons, 64 px wide (`useSidebarFold`). */
  collapsed?: boolean;
}) {
  return (
    <CollapsedContext.Provider value={collapsed}>
      <aside
        data-collapsed={collapsed || undefined}
        className={cn(
          'flex h-full min-h-0 flex-col border-r border-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 ease-out motion-reduce:transition-none',
          collapsed ? 'w-16' : 'w-[248px]',
          className,
        )}
      >
        {children}
      </aside>
    </CollapsedContext.Provider>
  );
}

/** The top of the sidebar: the brand, and what workspace this is. */
export function SidebarHeader({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn('px-4 pt-4 pb-3', className)}>{children}</div>;
}

/** The scrolling middle of the sidebar. */
export function SidebarNav({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <nav className={cn('pp-scroll min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-2', className)}>
      {children}
    </nav>
  );
}

/** A titled group of links: « Pilotage », « Comprendre », « Arbitrer », « Formaliser ». */
export function SidebarSection({
  title,
  className,
  children,
}: {
  title?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const collapsed = useSidebarCollapsed();
  return (
    <div className={className}>
      {title && collapsed ? (
        <div aria-hidden className="mx-2.5 mb-2 border-t border-border" />
      ) : title ? (
        <div className="mb-1 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground/90">
          {title}
        </div>
      ) : null}
      <ul className="space-y-0.5">{children}</ul>
    </div>
  );
}

/**
 * One link of the sidebar; `count` shows what waits there (cyan when it waits for the PO). `hint`
 * is a word under the label (the block of the subject a page belongs to, « Votre travail »), and
 * `emphasis` sets the link apart (the PO's own work). Folded, only the icon stays, its label in
 * the tooltip and its count as a dot.
 */
export function SidebarItem({
  icon: Icon,
  label,
  active = false,
  count,
  countTone = 'neutral',
  live = false,
  hint,
  emphasis = false,
  className,
  ...props
}: Omit<ComponentProps<'a'>, 'children'> & {
  icon: LucideIcon;
  label: ReactNode;
  active?: boolean;
  count?: number;
  countTone?: 'neutral' | 'agent';
  /** A breathing dot: something runs there now. */
  live?: boolean;
  /** A word under the label. */
  hint?: ReactNode;
  /** Set apart from the others (the PO's own work). */
  emphasis?: boolean;
}) {
  const collapsed = useSidebarCollapsed();
  const waiting = count !== undefined && count > 0;
  return (
    <li>
      <a
        aria-current={active ? 'page' : undefined}
        title={collapsed && typeof label === 'string' ? label : undefined}
        className={cn(
          'group/item relative flex items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors',
          hint && !collapsed ? 'min-h-11 py-1.5' : 'h-9',
          collapsed && 'justify-center px-0',
          emphasis && !active && 'ring-1 ring-inset ring-agent-line',
          active
            ? 'bg-sidebar-active text-foreground'
            : 'text-sidebar-foreground hover:bg-accent hover:text-foreground',
          className,
        )}
        {...props}
      >
        {active ? (
          <span
            aria-hidden
            className="absolute top-2 bottom-2 -left-3 w-[3px] rounded-r-full bg-pilot-500"
          />
        ) : null}
        <span className="relative inline-flex shrink-0">
          <Icon
            aria-hidden
            className={cn(
              'size-[18px] shrink-0',
              active || emphasis
                ? 'text-pilot-600 dark:text-pilot-300'
                : 'text-ink-400 group-hover/item:text-ink-600',
            )}
            strokeWidth={active ? 2.25 : 2}
          />
          {/* Folded: a dot for what waits for the PO (cyan) or runs now (green), nothing else. */}
          {collapsed && ((waiting && countTone === 'agent') || live) ? (
            <span
              aria-hidden
              className={cn(
                'absolute -top-1 -right-1.5 size-2 rounded-full ring-2 ring-sidebar',
                waiting && countTone === 'agent' ? 'bg-pilot-600' : 'bg-success',
              )}
            />
          ) : null}
        </span>
        {collapsed ? (
          <span className="sr-only">
            {label}
            {count !== undefined ? ` (${count})` : ''}
          </span>
        ) : (
          <>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate">{label}</span>
              {hint ? (
                <span
                  className={cn(
                    'block truncate text-[11px] font-medium',
                    emphasis ? 'text-agent-ink' : 'text-muted-foreground',
                  )}
                >
                  {hint}
                </span>
              ) : null}
            </span>
            {live ? (
              <span
                aria-hidden
                className="size-2 animate-live-dot rounded-full bg-success text-success"
              />
            ) : null}
            {count !== undefined ? (
              <span
                className={cn(
                  'min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold leading-5 tabular-nums',
                  countTone === 'agent' && count > 0
                    ? 'bg-pilot-600 text-white shadow-[0_2px_6px_-2px_var(--color-pilot-600)]'
                    : 'bg-ink-100 text-secondary-foreground dark:bg-white/10',
                )}
              >
                {count}
              </span>
            ) : null}
          </>
        )}
      </a>
    </li>
  );
}

export function SidebarFooter({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn('space-y-3 border-t border-border p-3', className)}>{children}</div>;
}

/**
 * The head of a page: where it is (eyebrow), its title in the display face, what it is about,
 * and its actions on the right.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  children,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn('px-8 pt-6 pb-5', className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          {eyebrow ? (
            <div className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-medium text-muted-foreground">
              {eyebrow}
            </div>
          ) : null}
          <h1 className="font-display text-[26px] font-semibold leading-tight tracking-[-0.025em]">
            {title}
          </h1>
          {description ? (
            <div className="mt-1 max-w-2xl text-[14px] text-secondary-foreground">
              {description}
            </div>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
      {children}
    </header>
  );
}

/** A titled block of a page. */
export function Section({
  title,
  description,
  actions,
  icon,
  className,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={className}>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {icon}
          <div className="min-w-0">
            <h2 className="font-display text-[16px] font-semibold tracking-[-0.015em]">{title}</h2>
            {description ? (
              <p className="text-[13px] text-muted-foreground">{description}</p>
            ) : null}
          </div>
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

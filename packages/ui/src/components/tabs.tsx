import { Tabs as TabsPrimitive, Tooltip as TooltipPrimitive } from 'radix-ui';
import { type ComponentProps, createContext, type ReactNode, useContext } from 'react';
import { cn } from '../lib/cn.ts';

type TabsVariant = 'pills' | 'underline';
const VariantContext = createContext<TabsVariant>('pills');

/** Tabs (Radix: keyboard and screen readers handled). */
export function Tabs({ className, ...props }: ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn('flex flex-col gap-4', className)}
      {...props}
    />
  );
}

/**
 * The row of tabs: `pills` is a segmented control on a soft track (switching views of one list),
 * `underline` a row of words over a hairline (the sections of a page).
 */
export function TabsList({
  className,
  variant = 'pills',
  ...props
}: ComponentProps<typeof TabsPrimitive.List> & { variant?: TabsVariant }) {
  return (
    <VariantContext.Provider value={variant}>
      <TabsPrimitive.List
        data-slot="tabs-list"
        className={cn(
          variant === 'pills'
            ? 'inline-flex w-fit items-center gap-0.5 rounded-xl bg-muted p-1 ring-1 ring-inset ring-border/60'
            : 'flex w-full items-center gap-5 border-b border-border',
          className,
        )}
        {...props}
      />
    </VariantContext.Provider>
  );
}

export function TabsTrigger({
  className,
  count,
  countTone = 'neutral',
  children,
  ...props
}: ComponentProps<typeof TabsPrimitive.Trigger> & {
  /** A number after the label (what waits in that tab). */
  count?: number;
  countTone?: 'neutral' | 'agent' | 'warning';
}) {
  const variant = useContext(VariantContext);
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        'group/tab inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium transition-colors disabled:opacity-50 [&_svg]:size-4',
        variant === 'pills'
          ? 'h-8 rounded-lg px-3 text-muted-foreground hover:text-foreground data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-[0_1px_2px_oklch(0.21_0.035_285/0.08),0_0_0_1px_oklch(0.21_0.035_285/0.04)]'
          : '-mb-px h-10 border-b-2 border-transparent px-0.5 text-muted-foreground hover:text-foreground data-[state=active]:border-pilot-500 data-[state=active]:text-foreground',
        className,
      )}
      {...props}
    >
      {children}
      {count !== undefined ? (
        <span
          className={cn(
            'min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold leading-[18px] tabular-nums',
            countTone === 'agent' && count > 0
              ? 'bg-pilot-600 text-white'
              : countTone === 'warning' && count > 0
                ? 'bg-warning-soft text-warning-ink'
                : 'bg-ink-150 text-secondary-foreground group-data-[state=active]/tab:bg-ink-100 dark:bg-white/10',
          )}
        >
          {count}
        </span>
      ) : null}
    </TabsPrimitive.Trigger>
  );
}

export function TabsContent({ className, ...props }: ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn('outline-none data-[state=active]:animate-enter', className)}
      {...props}
    />
  );
}

/** A tooltip on anything: `<Tip content="…"><button/></Tip>`. Put a `TipProvider` near the root. */
export function Tip({
  content,
  children,
  side = 'top',
}: {
  content: ReactNode;
  children: ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
}) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={6}
          className="z-50 max-w-72 rounded-lg bg-ink-900 px-2.5 py-1.5 text-[12px] leading-snug text-white shadow-pop data-[state=delayed-open]:animate-enter dark:bg-ink-100 dark:text-ink-900"
        >
          {content}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}

export function TipProvider({ children }: { children: ReactNode }) {
  return <TooltipPrimitive.Provider delayDuration={250}>{children}</TooltipPrimitive.Provider>;
}

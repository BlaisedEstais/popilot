/** The back-office's plain building blocks: a titled panel, a filter select, a loading line. */
import { cn } from '@popilot/ui';
import type { ReactNode } from 'react';

export function Panel({
  title,
  actions,
  children,
  className,
}: {
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('rounded-md border border-border bg-card', className)}>
      <header className="flex items-center gap-2 border-b border-border bg-ink-25 px-3 py-1.5">
        <h2 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-secondary-foreground">
          {title}
        </h2>
        <div className="ml-auto flex items-center gap-2">{actions}</div>
      </header>
      <div>{children}</div>
    </section>
  );
}

export function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <label className="inline-flex items-center gap-1.5 text-[12px] text-muted-foreground">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 rounded border border-border bg-card px-1.5 text-[12.5px] text-foreground"
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

export function PageTitle({
  title,
  sub,
  actions,
}: {
  title: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end gap-3 px-5 pt-4 pb-3">
      <div className="min-w-0">
        <h1 className="text-[18px] font-semibold tracking-[-0.01em]">{title}</h1>
        {sub ? <p className="text-[12.5px] text-muted-foreground">{sub}</p> : null}
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  );
}

export function Loading() {
  return <p className="px-5 py-6 text-muted-foreground">Chargement…</p>;
}

/** A plain table: tight rows, grey head. */
export function Grid({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[12.5px]">
        <thead>
          <tr className="border-b border-border bg-ink-25 text-left text-[11px] uppercase tracking-[0.03em] text-muted-foreground">
            {head.map((h, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed headers.
              <th key={i} className="px-3 py-1.5 font-semibold whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&_td]:px-3 [&_td]:py-1.5 [&_tr]:border-b [&_tr]:border-border [&_tr:last-child]:border-0">
          {children}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Links of the screens: a fake URL of POpilot itself (`popilot.app/tickets/JAL-157`) navigates in
 * the app; any other tool's (`support.app/…`) opens in its tab of the fake browser.
 */
import { cn, ShellLink } from '@popilot/ui';
import { parseFakeUrl } from '@popilot/ui/bridge';
import type { ReactNode } from 'react';
import { useNavigate } from '../nav.ts';
import { canonicalPath } from '../router.ts';

/**
 * The in-app path of a fake URL of POpilot (`popilot.app/groupes/G-01` → `/demandes/groupes/G-01`:
 * the groups are a view of « Demandes » since 25/11), or null.
 */
export function inAppPath(url: string): string | null {
  const { host, path } = parseFakeUrl(url);
  if (host !== 'popilot.app') return null;
  return canonicalPath(path);
}

export function SmartLink({
  url,
  children,
  className,
  showTool = false,
}: {
  url: string;
  children?: ReactNode;
  className?: string;
  showTool?: boolean;
}) {
  const go = useNavigate();
  const path = inAppPath(url);
  if (path === null)
    return (
      <ShellLink url={url} showTool={showTool} className={className}>
        {children}
      </ShellLink>
    );
  return (
    <a
      href={`#${path}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        go(path);
      }}
      className={cn(
        'font-medium text-agent-ink underline decoration-agent-line underline-offset-[3px] transition-colors hover:decoration-agent',
        className,
      )}
    >
      {children ?? url}
    </a>
  );
}

/** A plain in-app link (a request, a group, a ticket id). */
export function AppLink({
  to,
  children,
  className,
}: {
  to: string;
  children: ReactNode;
  className?: string;
}) {
  const go = useNavigate();
  return (
    <a
      href={`#${to}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        go(to);
      }}
      className={cn(
        'font-medium text-foreground underline decoration-border-strong underline-offset-[3px] transition-colors hover:decoration-foreground',
        className,
      )}
    >
      {children}
    </a>
  );
}

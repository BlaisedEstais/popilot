import { ArrowUpRight } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import {
  inBrowser,
  onGoto,
  openInBrowser,
  parseFakeUrl,
  reportLocation,
  watchGeneration,
} from '../bridge.ts';
import { cn } from '../lib/cn.ts';
import { toolOfHost } from '../tools.ts';

/**
 * A link to another tool of the demo, opened in its tab of the fake browser: « Ouvrir dans
 * Support ↗ » (a proof of POpilot opens the ticket in the Support tab, cahier V2, § 2). Outside
 * the browser it does nothing (the fake hosts are not real sites).
 */
export function ShellLink({
  url,
  children,
  newTab = false,
  className,
  showTool = false,
}: {
  /** « support.app/jalon/tickets/48262 ». */
  url: string;
  children?: ReactNode;
  newTab?: boolean;
  className?: string;
  /** Shows the tool's favicon before the text. */
  showTool?: boolean;
}) {
  const { host } = parseFakeUrl(url);
  const tool = toolOfHost(host);
  const Icon = tool?.icon;
  return (
    <a
      href={`#ouvrir:${url}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openInBrowser(url, newTab ? 'new' : 'reuse');
      }}
      title={inBrowser() ? `Ouvrir ${url}` : `${url} (s’ouvre dans le navigateur de la démo)`}
      className={cn(
        'group/link inline-flex items-center gap-1 font-medium text-agent-ink underline decoration-agent-line underline-offset-[3px] transition-colors hover:decoration-agent',
        className,
      )}
    >
      {showTool && tool && Icon ? (
        <span
          aria-hidden
          className="inline-flex size-4 items-center justify-center rounded-[4px] no-underline"
          style={{ backgroundColor: tool.color, color: tool.glyph }}
        >
          <Icon className="size-2.5" strokeWidth={2.5} />
        </span>
      ) : null}
      {children ?? url}
      <ArrowUpRight
        aria-hidden
        className="size-3.5 transition-transform group-hover/link:translate-x-px group-hover/link:-translate-y-px"
      />
    </a>
  );
}

/**
 * For an app in a tab: tells the browser its path and title when they change, and follows the
 * browser's back, forward and address bar (`navigate` receives the path). The first report of a
 * page that just loaded replaces the tab's address (where the app landed), the next ones add to
 * its history. It also watches the world's generation on the page's answers (`watchGeneration`):
 * a page that outlived a reset has every tab rebuilt. Installed at the first render, before the
 * screens' first requests (their effects run before the app's).
 */
export function useBrowserBridge(
  path: string,
  title: string | undefined,
  navigate: (path: string) => void,
  /** The path is a redirection (an old address): it replaces the tab's address too. */
  replace = false,
) {
  watchGeneration();
  const landed = useRef(false);
  useEffect(() => {
    reportLocation(path, title, !landed.current || replace);
    landed.current = true;
  }, [path, title, replace]);
  useEffect(() => onGoto(navigate), [navigate]);
}

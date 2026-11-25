/**
 * The live channel of the whole app: once the dashboard's view is read (it carries `seq`), the app
 * listens to the world's journal from there (`/popilot/ws`, entries decoded by the client; or the
 * demo's engine). Each event updates the
 * dashboard in place (runs replaced by id, the cockpit, the test) and marks the lists it changes
 * as stale; the dashboard's figures are read again a moment after a burst of events.
 */
import type { ChannelState, Dashboard, LiveEvent } from '@popilot/popilot-api';
import { plural } from '@popilot/ui';
import { noticeGeneration } from '@popilot/ui/bridge';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { keys, useApi } from './api.ts';

/** A dashboard updated by one event (nothing when the view already includes it). */
export function applyEvent(view: Dashboard, event: LiveEvent): Dashboard {
  if (event.seq <= view.seq) return view;
  // `now` stays the world's clock (the demo's Friday): an event's `at` is the journal's real
  // time, which made the header jump to today's date during a test (🔥 1). An event that carries
  // the world's clock (`worldAt`) moves it; otherwise the view read again after a burst does.
  const worldAt = 'worldAt' in event ? event.worldAt : undefined;
  const next: Dashboard = { ...view, seq: event.seq, now: worldAt ?? view.now };
  switch (event.type) {
    case 'run': {
      const at = next.runs.findIndex((r) => r.id === event.run.id);
      next.runs =
        at < 0
          ? [event.run, ...next.runs]
          : next.runs.map((r) => (r.id === event.run.id ? event.run : r));
      break;
    }
    case 'test':
      next.liveTest = event.test;
      break;
    case 'pipeline':
      next.pipeline = event.pipeline;
      next.current = event.current;
      break;
    case 'review':
      next.review = event.counts;
      next.kpis = {
        ...next.kpis,
        toValidate: {
          ...next.kpis.toValidate,
          value: event.counts.pending,
          delta: event.counts.items ? plural(event.counts.groups, 'groupe') : null,
          note: event.counts.items
            ? `dont ${plural(event.counts.drafts, 'brouillon')}`
            : 'tout est validé',
        },
      };
      break;
    case 'costs':
      next.costs = { ...next.costs, dayUsd: event.dayUsd };
      next.kpis = {
        ...next.kpis,
        costTodayUsd: { ...next.kpis.costTodayUsd, value: event.dayUsd },
      };
      break;
    default:
      break;
  }
  return next;
}

interface LiveState {
  channel: ChannelState;
  /** The last event heard (the dashboard flashes what it touches). */
  last: LiveEvent | null;
}

const LiveContext = createContext<LiveState>({ channel: 'connecting', last: null });

export function useLive(): LiveState {
  return useContext(LiveContext);
}

/** The dashboard's view, kept live by the provider. */
export function useDashboard() {
  const api = useApi();
  return useQuery({ queryKey: keys.dashboard, queryFn: () => api.dashboard() });
}

export function LiveProvider({ children }: { children: ReactNode }) {
  const api = useApi();
  const client = useQueryClient();
  const dashboard = useDashboard();
  const [state, setState] = useState<LiveState>({ channel: 'connecting', last: null });
  // Listen once the dashboard's view is read (from its number), or from the start if it failed
  // (an API not served yet): the journal still tells what the V1's tasks do.
  const started = dashboard.isSuccess || dashboard.isError;
  const refresh = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stale = useRef(new Set<string>());

  useEffect(() => {
    if (!started) return;
    const flush = () => {
      for (const key of stale.current) void client.invalidateQueries({ queryKey: [key] });
      stale.current.clear();
      void client.invalidateQueries({ queryKey: keys.dashboard, exact: true });
    };
    const mark = (...names: string[]) => {
      for (const n of names) stale.current.add(n);
      clearTimeout(refresh.current);
      refresh.current = setTimeout(flush, 900);
    };
    const unsubscribe = api.subscribe({
      since: client.getQueryData<Dashboard>(keys.dashboard)?.seq ?? 0,
      onState: (channel) => setState((s) => ({ ...s, channel })),
      // A channel that reopens on a newer generation: the world was reset elsewhere, this page
      // shows the world of before (and the journal's numbers start again): every tab is rebuilt.
      onGeneration: noticeGeneration,
      onEvent: (event) => {
        client.setQueryData<Dashboard>(keys.dashboard, (view) =>
          view ? applyEvent(view, event) : view,
        );
        setState((s) => ({ ...s, last: event }));
        if (event.type === 'arrival') mark('arrivals');
        if (event.type === 'review') mark('review', 'tickets', 'priorities');
        if (event.type === 'test') mark('live-test');
        if (event.type === 'data') mark(...event.changed, 'arrivals', 'priorities');
        if (event.type === 'run' && event.run.status !== 'running') mark('arrivals');
        // A V1 long task moved (a story written, a scoring…): its lists may have changed.
        if (event.type === 'task' && event.entry === 'run.ended')
          mark('requests', 'groups', 'tickets', 'prioritization', 'priorities', 'ledger');
      },
    });
    return () => {
      clearTimeout(refresh.current);
      unsubscribe();
    };
  }, [api, client, started]);

  return <LiveContext.Provider value={state}>{children}</LiveContext.Provider>;
}

/**
 * The minimal fake browser of the foundation: tabs written in the code, an address bar, one frame
 * per tab (loaded at its first opening), « Réinitialiser ». It proves the plumbing (each tab reaches
 * its app's Worker through the gateway, in the visitor's world) until the design system's browser
 * (`@popilot/ui`, built by `@popilot/shell` into `apps/shell/dist`) replaces it: the Worker serves
 * that build as soon as `wrangler.jsonc` binds it (`ASSETS`). The fictional addresses here are
 * placeholders; the design system names the tools.
 */
import { APPS } from '@popilot/platform/apps';
import { escapeHtml } from '@popilot/platform/worker';
import { shortWorldId } from '@popilot/platform/world';
import type { WorldInfo } from './world-registry.ts';

/** A tab of the minimal browser. */
interface Tab {
  readonly id: string;
  readonly label: string;
  /** Where its frame starts, at the gateway. */
  readonly src: string;
  /** The app mount the address bar removes from the frame's path. */
  readonly mount: string;
  /** The fictional host shown in the address bar. */
  readonly host: string;
}

export const MINIMAL_TABS: readonly Tab[] = [
  {
    id: 'popilot',
    label: 'POpilot',
    src: APPS.popilot.mount,
    mount: APPS.popilot.mount,
    host: 'popilot.app',
  },
  {
    id: 'docs',
    label: 'Doc et présentation',
    src: `${APPS.popilot.mount}docs/`,
    mount: APPS.popilot.mount,
    host: 'popilot.app',
  },
  {
    id: 'jalon',
    label: 'Jalon',
    src: APPS.jalon.mount,
    mount: APPS.jalon.mount,
    host: 'jalon.app',
  },
  {
    id: 'support',
    label: 'Support',
    src: APPS.support.mount,
    mount: APPS.support.mount,
    host: 'aide.jalon.app',
  },
  {
    id: 'inbox',
    label: 'Boîte mail',
    src: APPS.inbox.mount,
    mount: APPS.inbox.mount,
    host: 'mail.jalon.app',
  },
  {
    id: 'feedback',
    label: 'Retours clients',
    src: APPS.feedback.mount,
    mount: APPS.feedback.mount,
    host: 'retours.jalon.app',
  },
  {
    id: 'backoffice',
    label: 'Back-office',
    src: APPS.backoffice.mount,
    mount: APPS.backoffice.mount,
    host: 'admin.jalon.app',
  },
  {
    id: 'analytics',
    label: 'Analytics',
    src: APPS.analytics.mount,
    mount: APPS.analytics.mount,
    host: 'stats.jalon.app',
  },
];

const SCRIPT = `
const tabs = JSON.parse(document.getElementById('tabs-data').textContent);
const frames = new Map();
const address = document.getElementById('address');
const chip = document.getElementById('world');
let active = tabs[0].id;

function fakeAddress(tab, frame) {
  let path = '';
  try {
    const loc = frame.contentWindow.location;
    if (loc.pathname.startsWith(tab.mount)) path = '/' + loc.pathname.slice(tab.mount.length) + loc.search;
  } catch (e) { /* a frame of another origin: keep the bare host */ }
  return tab.host + (path === '/' ? '' : path.replace(/\\/$/, ''));
}

function show(id) {
  const tab = tabs.find((t) => t.id === id);
  if (!tab) return;
  active = id;
  let frame = frames.get(id);
  if (!frame) {
    frame = document.createElement('iframe');
    frame.title = tab.label;
    frame.dataset.tab = id;
    frame.addEventListener('load', () => { if (active === id) address.textContent = fakeAddress(tab, frame); });
    frame.src = tab.src;
    document.getElementById('frames').append(frame);
    frames.set(id, frame);
  }
  for (const [key, f] of frames) f.hidden = key !== id;
  for (const button of document.querySelectorAll('[role=tab]')) button.setAttribute('aria-selected', String(button.dataset.tab === id));
  address.textContent = fakeAddress(tab, frame);
}

document.getElementById('tabbar').addEventListener('click', (event) => {
  const button = event.target.closest('[role=tab]');
  if (button) show(button.dataset.tab);
});

document.getElementById('reset').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const res = await fetch('/_world/reset', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    if (!res.ok) throw new Error(String(res.status));
    const info = await res.json();
    chip.textContent = info.world + ' · génération ' + info.generation;
    chip.dataset.generation = String(info.generation);
    for (const frame of frames.values()) frame.contentWindow.location.reload();
  } catch (e) {
    chip.textContent = 'Réinitialisation impossible, réessayez';
  } finally {
    button.disabled = false;
  }
});

show(active);
`;

/** The page, with the visitor's world in its corner. */
export function minimalBrowser(world: WorldInfo, nonce: string): string {
  const tabButtons = MINIMAL_TABS.map(
    (t) =>
      `<button role="tab" type="button" data-tab="${t.id}" aria-selected="false">${escapeHtml(t.label)}</button>`,
  ).join('');
  // JSON inside a script element: `<` is escaped so that no value can close the element.
  const data = JSON.stringify(MINIMAL_TABS).replaceAll('<', '\\u003c');
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>POpilot · démo</title>
<style nonce="${nonce}">
  :root { color-scheme: light dark; --chrome: #dfe3ea; --tab: #eef1f5; --active: #fff; --ink: #1f2328; --muted: #5d6470; --line: #c9ced8; --accent: #4f46e5; }
  @media (prefers-color-scheme: dark) { :root { --chrome: #202227; --tab: #2a2d33; --active: #34373e; --ink: #eceef2; --muted: #a3a9b4; --line: #3a3e46; --accent: #8b85ff; } }
  * { box-sizing: border-box; }
  html, body { height: 100%; margin: 0; }
  body { display: flex; flex-direction: column; background: var(--chrome); color: var(--ink); font: 13px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; }
  #tabbar { display: flex; gap: 2px; padding: 8px 8px 0; overflow-x: auto; scrollbar-width: none; }
  [role=tab] { flex: 0 0 auto; border: 0; border-radius: 10px 10px 0 0; padding: 8px 14px; background: var(--tab); color: var(--muted); font: inherit; cursor: pointer; }
  [role=tab][aria-selected=true] { background: var(--active); color: var(--ink); font-weight: 600; }
  #bar { display: flex; align-items: center; gap: 8px; padding: 6px 8px; background: var(--active); border-bottom: 1px solid var(--line); }
  #address { flex: 1; min-width: 0; padding: 6px 12px; border-radius: 999px; background: var(--tab); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #address::before { content: "🔒 "; }
  #world { color: var(--muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
  #reset { border: 1px solid var(--line); border-radius: 8px; padding: 6px 10px; background: transparent; color: var(--ink); font: inherit; cursor: pointer; }
  #reset:disabled { opacity: .5; cursor: progress; }
  #frames { flex: 1; position: relative; background: var(--active); }
  #frames iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
  @media (max-width: 600px) { #world { display: none; } }
</style>
</head>
<body>
<nav id="tabbar" role="tablist" aria-label="Onglets">${tabButtons}</nav>
<div id="bar">
  <div id="address" aria-live="polite"></div>
  <span id="world" data-generation="${world.generation}">${escapeHtml(shortWorldId(world.world))} · génération ${world.generation}</span>
  <button id="reset" type="button" title="Remet tout le monde de la démo à son état de départ">Réinitialiser</button>
</div>
<div id="frames"></div>
<script id="tabs-data" type="application/json" nonce="${nonce}">${data}</script>
<script nonce="${nonce}">${SCRIPT}</script>
</body>
</html>`;
}

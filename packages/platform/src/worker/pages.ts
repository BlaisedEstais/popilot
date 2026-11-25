/**
 * The « bientôt » page of an app that has no screens yet: it says what the app will be and proves
 * the plumbing (the gateway reached this Worker, with the visitor's world and its generation).
 * Replaced by the app's own front-end when its chantier builds it.
 */
import { shortWorldId, type WorldRef } from '../world.ts';
import { escapeHtml } from './http.ts';

/** One line of facts under the title. */
export interface PageFact {
  readonly label: string;
  readonly value: string;
  /** An id for scripts and tests (`data-fact`). */
  readonly id?: string;
}

/** A small page in the demo's plain style, with an optional inline script (nonce-protected). */
export function comingSoonPage(options: {
  readonly title: string;
  readonly label: string;
  readonly world: WorldRef | null;
  readonly nonce: string;
  readonly facts?: readonly PageFact[];
  readonly script?: string;
}): string {
  const { title, label, world, nonce, facts = [], script } = options;
  const all: PageFact[] = [
    {
      label: 'Monde',
      value:
        world === null ? 'aucun' : `${shortWorldId(world.world)} · génération ${world.generation}`,
      id: 'world',
    },
    ...facts,
  ];
  const rows = all
    .map(
      (f) =>
        `<div class="fact"${f.id ? ` data-fact="${escapeHtml(f.id)}"` : ''}><dt>${escapeHtml(f.label)}</dt><dd>${escapeHtml(f.value)}</dd></div>`,
    )
    .join('');
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style nonce="${nonce}">
  :root { color-scheme: light dark; --bg: #f7f7f5; --card: #fff; --ink: #1d1d1f; --muted: #6b6b70; --line: #e4e4e0; --accent: #4f46e5; }
  @media (prefers-color-scheme: dark) { :root { --bg: #151517; --card: #1e1e21; --ink: #f2f2f3; --muted: #a0a0a8; --line: #2e2e33; --accent: #8b85ff; } }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: var(--bg); color: var(--ink); font: 15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; padding: 24px 16px; }
  main { width: min(560px, 100%); background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 28px; }
  .tag { display: inline-block; font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--accent); }
  h1 { font-size: 24px; margin: 6px 0 4px; }
  p { margin: 0 0 18px; color: var(--muted); }
  dl { margin: 0; border-top: 1px solid var(--line); }
  .fact { display: flex; justify-content: space-between; gap: 16px; padding: 10px 0; border-bottom: 1px solid var(--line); }
  dt { color: var(--muted); } dd { margin: 0; font-variant-numeric: tabular-nums; text-align: right; }
</style>
</head>
<body>
<main>
  <span class="tag">Bientôt</span>
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(label)}. Les écrans arrivent avec leur chantier ; ce Worker répond déjà, dans le monde du visiteur.</p>
  <dl>${rows}</dl>
</main>
${script === undefined ? '' : `<script nonce="${nonce}">${script}</script>`}
</body>
</html>`;
}

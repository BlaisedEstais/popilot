/**
 * The world this page was served in: the Worker writes it in the page as a JSON data block
 * (`@popilot/worker-kit/front`). Shown discreetly (administration, footer) so that two worlds can
 * be told apart.
 */
export interface PageWorld {
  readonly world: string;
  readonly generation: number;
  readonly label: string;
}

export function pageWorld(): PageWorld | null {
  const el = document.getElementById('popilot-world');
  if (!el?.textContent) return null;
  try {
    return JSON.parse(el.textContent) as PageWorld;
  } catch {
    return null;
  }
}

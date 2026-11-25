/**
 * What the doc tab may publish of a repository Markdown file. The tab is public (the demo's
 * address) and its text ships in the built JavaScript, so this runs at build time
 * (`vite.config.ts`, imports ending in `?doc`), not when a page is shown. Some of the repository's
 * files are the agents' memory: they carry notes for the agents, a personal address, local paths
 * of the author's computer. Out, before anything is built:
 *
 * - the banners for the agents (`> 🤖 …`);
 * - the sections that are notes on the work in progress, by file (`DROPPED_SECTIONS`);
 * - any e-mail address outside the fictional `*.example` domains of the demo;
 * - any local path (`~/…`, `/Users/…`), and the paths into another project of the author;
 * - the list lines that only point to that other project.
 *
 * Pure (no Node, no DOM): the Vite plugin and a test can both call it.
 */

/** By repository path: the `## ` sections that are working notes, not documentation. */
const DROPPED_SECTIONS: Record<string, RegExp[]> = {
  'docs/v2/architecture.md': [/^## 11\. /, /^## 16\. /],
};

const EMAIL = /[\w.+-]+@[a-z][\w-]*(?:\.[\w-]+)*\.[a-z]{2,}\b/gi;
const LOCAL_PATH_CODE = /`(?:~|\/Users)\/[^`]*`/g;
const LOCAL_PATH = /(?:~\/|\/Users\/)[^\s`)»,;]*/g;
const OTHER_PROJECT_PATH = /`medley\/[^`]*`/gi;

function dropAgentBanners(lines: string[]): string[] {
  const out: string[] = [];
  let inBanner = false;
  for (const line of lines) {
    if (line.startsWith('> 🤖')) {
      inBanner = true;
      continue;
    }
    if (inBanner && line.startsWith('>')) continue;
    inBanner = false;
    out.push(line);
  }
  return out;
}

function dropSections(lines: string[], dropped: RegExp[]): string[] {
  if (!dropped.length) return lines;
  const out: string[] = [];
  let skipping = false;
  for (const line of lines) {
    if (/^#{1,2} /.test(line)) skipping = dropped.some((re) => re.test(line));
    if (!skipping) out.push(line);
  }
  return out;
}

export function publicText(path: string, markdown: string): string {
  let lines = markdown.replace(/\r\n/g, '\n').split('\n');
  lines = dropAgentBanners(lines);
  lines = dropSections(lines, DROPPED_SECTIONS[path] ?? []);
  lines = lines.filter((line) => !/^\s*[-*] Medley\b/.test(line));
  return lines
    .join('\n')
    .replace(EMAIL, (address) =>
      /\.example$/i.test(address) ? address : 'l’adresse d’alerte de Blaise',
    )
    .replace(LOCAL_PATH_CODE, 'un fichier local, hors du dépôt')
    .replace(LOCAL_PATH, 'un fichier local, hors du dépôt')
    .replace(OTHER_PROJECT_PATH, 'un autre projet de Blaise');
}

/** What must never be in the published text (for the test of the built files). */
export const NEVER_PUBLISHED = [/@gmail\.com/i, /~\/Documents/, /_SECRETS/, /\/Users\//];

/**
 * A repository Markdown file, rendered for the doc tab with `marked`. The HTML comes only from
 * the repository's own files (read at build time), never from the API or a visitor. On the way:
 *
 * - the title (`# …`) goes to the page's header, and the first banner for the agents
 *   (`> 🤖 **Mémoire des agents.** …`) is dropped: it speaks to the agents, not to the reader;
 * - a relative link to another file of the tab opens its page (`#/architecture`); a link to a
 *   file the tab does not show stays as plain text; a web link opens in a new tab;
 * - the headings get ids (for the « Sur cette page » list) and the French spaces are made
 *   unbreakable before « : ; ! ? » and inside « », as in the rest of POpilot;
 * - a ```mermaid block shows as a labelled code block; a table scrolls inside its frame;
 * - an image of the repository shows if the tab's build has it (`IMAGE_URLS`: the deck's
 *   screenshots), otherwise its text stays.
 */
import { Marked, Renderer, type Tokens } from 'marked';
import { IMAGE_URLS } from './deck/captures.ts';
import { type DocPage, pageOfPath } from './pages.ts';

export interface DocHeading {
  id: string;
  text: string;
  depth: number;
}

export interface RenderedDoc {
  title: string;
  html: string;
  headings: DocHeading[];
}

const NARROW = ' ';
const NBSP = ' ';

/** French no-break spaces (the doc's texts are written with plain ones). */
function frenchSpacing(text: string): string {
  return text
    .replace(/[ \t]+([;!?])/g, `${NARROW}$1`)
    .replace(/[ \t]+([:»%€])/g, `${NBSP}$1`)
    .replace(/« +/g, `«${NBSP}`);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** The text of a bit of rendered HTML, for React (tags dropped, entities decoded). */
function plainText(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** `Le temps réel` → `le-temps-reel`. */
export function slugify(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/<[^>]+>/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'section'
  );
}

/** `docs/v2` + `../chantiers/x.md` → `docs/chantiers/x.md`. */
function resolvePath(dir: string, href: string): string {
  const parts = dir ? dir.split('/') : [];
  for (const seg of href.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return parts.join('/');
}

/** The title, and the text without its title and its first banner for the agents. */
function splitHead(markdown: string): { title: string; body: string } {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  while (i < lines.length && !lines[i]?.trim()) i++;
  let title = '';
  if (lines[i]?.startsWith('# ')) {
    title = (lines[i] ?? '').slice(2).trim();
    i++;
  }
  while (i < lines.length && !lines[i]?.trim()) i++;
  if (lines[i]?.startsWith('> 🤖')) while (i < lines.length && lines[i]?.startsWith('>')) i++;
  return { title, body: lines.slice(i).join('\n') };
}

/** A page's Markdown file, or (`extra`) the file shown under its screen. */
export function renderDoc(page: DocPage, part: 'source' | 'extra' = 'source'): RenderedDoc {
  const source = part === 'extra' ? page.extra : page.source;
  if (!source) return { title: page.label, html: '', headings: [] };
  const { title, body } = splitHead(source.text);
  const dir = source.path.split('/').slice(0, -1).join('/');
  const headings: DocHeading[] = [];
  const seen = new Map<string, number>();

  const anchorOf = (text: string) => {
    const base = slugify(text);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n ? `${base}-${n}` : base;
  };

  /** Where a link goes in the tab: a hash path, an outside address, or nowhere (plain text). */
  const target = (href: string): { kind: 'tab' | 'web' | 'none'; href: string } => {
    if (/^(https?:|mailto:)/i.test(href)) return { kind: 'web', href };
    const [pathPart = '', anchor] = href.split('#');
    if (!pathPart)
      return { kind: 'tab', href: `#/${page.slug}${anchor ? `/${slugify(anchor)}` : ''}` };
    let decoded = pathPart;
    try {
      decoded = decodeURIComponent(pathPart);
    } catch {
      // A malformed escape: keep it as written.
    }
    const other = pageOfPath(resolvePath(dir, decoded));
    if (!other) return { kind: 'none', href };
    return { kind: 'tab', href: `#/${other.slug}${anchor ? `/${slugify(anchor)}` : ''}` };
  };

  const marked = new Marked({
    gfm: true,
    walkTokens(token) {
      if (token.type === 'text' && !('tokens' in token && token.tokens)) {
        (token as Tokens.Text).text = frenchSpacing((token as Tokens.Text).text);
      }
    },
    renderer: {
      heading(this: Renderer, token: Tokens.Heading) {
        const inner = this.parser.parseInline(token.tokens);
        const id = anchorOf(token.text);
        if (token.depth <= 3) headings.push({ id, text: plainText(inner), depth: token.depth });
        const level = Math.min(Math.max(token.depth, 2), 6);
        return `<h${level} id="${id}">${inner}</h${level}>\n`;
      },
      link(this: Renderer, token: Tokens.Link) {
        const inner = this.parser.parseInline(token.tokens);
        const t = target(token.href);
        if (t.kind === 'none') return `<span class="pp-doc-xref">${inner}</span>`;
        if (t.kind === 'web')
          return `<a href="${escapeHtml(t.href)}" target="_blank" rel="noopener noreferrer" class="pp-doc-web">${inner}</a>`;
        return `<a href="${escapeHtml(t.href)}">${inner}</a>`;
      },
      image(token: Tokens.Image) {
        let path = token.href;
        try {
          path = decodeURIComponent(token.href);
        } catch {
          // A malformed escape: keep it as written.
        }
        const url = /^https?:/i.test(path) ? undefined : IMAGE_URLS[resolvePath(dir, path)];
        if (url)
          return `<img src="${escapeHtml(url)}" alt="${escapeHtml(token.text)}" class="pp-doc-img" loading="lazy" />`;
        // Other images of the repository are not served with the tab: their text stays.
        return token.text ? `<span class="pp-doc-xref">${escapeHtml(token.text)}</span>` : '';
      },
      code(token: Tokens.Code) {
        const lang = (token.lang ?? '').trim().split(/\s+/)[0] ?? '';
        const code = escapeHtml(token.text.replace(/\n$/, ''));
        if (lang === 'mermaid')
          return `<figure class="pp-doc-diagram"><figcaption>Schéma (Mermaid, en texte)</figcaption><pre><code>${code}</code></pre></figure>\n`;
        const label = lang ? `<span class="pp-doc-lang">${escapeHtml(lang)}</span>` : '';
        return `<div class="pp-doc-code">${label}<pre><code>${code}</code></pre></div>\n`;
      },
      table(this: Renderer, token: Tokens.Table) {
        return `<div class="pp-doc-table">${Renderer.prototype.table.call(this, token)}</div>\n`;
      },
    },
  });

  const html = marked.parse(body, { async: false });
  return { title: title || page.label, html, headings };
}

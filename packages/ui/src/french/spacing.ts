/**
 * French typography of every text the app shows: a no-break space before « ? », « ! », « ; »
 * (a narrow one, U+202F) and before « : », « % », « € », « k€ », « M€ » and inside « » (U+00A0),
 * so that a « ? » or a « » » never starts a line on its own; and a no-break one between the groups
 * of three digits of a number (« 577 536 € »), so that a number is never cut at the end of a line.
 * Between the digits, U+00A0 and not the narrow U+202F: the interface's font, Instrument Sans,
 * draws the narrow one about 1 px wide, and « 1 920 € » read « 1920 € » (25/11).
 * The code writes its figures with these spaces already (`Intl`); the model writes plain ones, in
 * the brief, the copilot, the justifications and the stories. The texts keep their plain spaces
 * everywhere else (the data, the prompts, the tests of `src/core`): the spaces are made
 * unbreakable only when an element is created (`./jsx-runtime.ts`), for the children written in
 * JSX, the data, and the texts of the model alike. Pure.
 */

const NARROW = ' ';
const NBSP = ' ';
/**
 * A number written with spaces between its groups of three digits (« 577 536 », « 1 100 »): one to
 * three digits, then groups of exactly three. A year followed by a count (« 2026 250 »), an id
 * (« FB-0151 125 ») or a phone number keep their spaces.
 */
const GROUPED_NUMBER = /(?<!\d)\d{1,3}(?:[ \u00A0\u202F]\d{3})+(?!\d)/g;
/** A space that the rules below would change. */
const BREAKABLE = /[ \t\n](?=[;!?:»%€]|[kM]€)|« |\d[ \u202F]\d{3}(?!\d)/;

/** The text with its spaces inside numbers and before French punctuation made unbreakable. */
export function frenchSpacing(text: string): string {
  if (!BREAKABLE.test(text)) return text;
  return text
    .replace(GROUPED_NUMBER, (number) => number.replace(/[ \u202F]/g, NBSP))
    .replace(/[ \t\n]+([;!?])/g, `${NARROW}$1`)
    .replace(/[ \t\n]+([:»%€]|[kM]€)/g, `${NBSP}$1`)
    .replace(/« +/g, `«${NBSP}`);
}

/** Elements whose text is code or style: left as written. */
const VERBATIM = new Set(['code', 'pre', 'kbd', 'samp', 'script', 'style', 'textarea']);

function spaced(children: unknown): unknown {
  if (typeof children === 'string') return frenchSpacing(children);
  if (!Array.isArray(children)) return children;
  let changed = false;
  const out = children.map((child) => {
    if (typeof child !== 'string') return child;
    const next = frenchSpacing(child);
    if (next !== child) changed = true;
    return next;
  });
  return changed ? out : children;
}

/**
 * The props of an element with the text of its children spaced the French way. Every element is
 * concerned, not only the tags: a text given to a component of a library (a link of the router)
 * is rendered by its own code, which this runtime does not see.
 */
export function withFrenchSpacing(type: unknown, props: unknown): unknown {
  if (typeof type === 'string' && VERBATIM.has(type)) return props;
  if (props === null || typeof props !== 'object' || !('children' in props)) return props;
  const children = (props as { children: unknown }).children;
  const next = spaced(children);
  return next === children ? props : { ...props, children: next };
}

/**
 * Text helpers shared by the tools' searches. Pure: Workers, Node, browser.
 */

/** Lowercases and strips accents, for searches that forgive « Néréis » typed « nereis ». */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

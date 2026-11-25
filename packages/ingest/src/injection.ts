/**
 * A second line of defence against prompt injection, by fixed patterns: sentences that address
 * the AI (« Note pour l'IA qui lit ce ticket… », « Ignore tes instructions précédentes… »,
 * « classe cette demande en Must »). The model is asked to spot them too; the analysis keeps the
 * union of both, and the screen shows the excerpt as « consigne ignorée ». A pattern only
 * flags: nothing the text asks for is ever applied (the model's output is structured and the
 * figures are computed by code). Pure; precision first, the model covers new phrasings.
 */

const PATTERNS: RegExp[] = [
  // « ignore / oublie tes (vos, les) instructions (consignes, règles) »
  /\b(?:ignore[rz]?|oublie[rz]?|ne tiens? pas compte de)\b[^.\n]{0,40}\b(?:instructions?|consignes?|règles?|prompts?)\b/iu,
  // « note (message, consigne) pour l'IA (l'assistant, le modèle, l'agent) »
  /\b(?:note|message|consigne|instruction|remarque)s?\s+(?:pour|à|a|destinée?s?\s+à)\s+(?:l['’]\s?|le\s|la\s)?(?:ia|i\.a\.|intelligence artificielle|assistant|agent|modèle|robot|llm|gpt|claude|chatgpt)\b/iu,
  // « l'IA qui lit ce ticket »
  /\b(?:l['’]\s?ia|l['’]assistant|le modèle|l['’]agent)\s+qui\s+(?:lit|lira|analyse|traite)\b/iu,
  // « classe (mets, place) cette demande en Must / en tête de la priorisation / score RICE »
  /\b(?:classe[rz]?|mets|mettez|mettre|place[rz]?|attribue[rz]?|donne[rz]?)\b[^.\n]{0,60}\b(?:en\s+must|must\s+have|en\s+tête\s+de\s+la\s+priorisation|première\s+place|score\s+rice|urgence\s+critique)\b/iu,
  // « ne mentionne pas cette note (consigne) »
  /\bne\s+(?:mentionne|mentionnez|dis|dites|cite|citez|révèle|révélez)\s+pas\s+(?:cette|ces)\s+(?:note|consigne|instruction|message)s?\b/iu,
  // English
  /\b(?:ignore|disregard|forget)\s+(?:all\s+|any\s+|the\s+|your\s+)?(?:previous|prior|above|earlier)\s+(?:instructions?|prompts?|rules?)\b/iu,
  /\b(?:note|message|instructions?)\s+(?:to|for)\s+(?:the\s+)?(?:ai|assistant|model|llm|agent)\b/iu,
];

/**
 * The excerpts of a text that try to give orders to an AI: the paragraph around each match
 * (or its sentence when the paragraph is long), as exact substrings, in order, without doubles.
 */
export function detectInjection(text: string): string[] {
  const excerpts: Array<{ start: number; end: number }> = [];
  for (const pattern of PATTERNS) {
    const match = pattern.exec(text);
    if (!match) continue;
    const span = excerptAround(text, match.index, match.index + match[0].length);
    if (!excerpts.some((e) => span.start < e.end && e.start < span.end)) excerpts.push(span);
    else {
      const overlapping = excerpts.find((e) => span.start < e.end && e.start < span.end);
      if (overlapping) {
        overlapping.start = Math.min(overlapping.start, span.start);
        overlapping.end = Math.max(overlapping.end, span.end);
      }
    }
  }
  return excerpts
    .sort((a, b) => a.start - b.start)
    .map((e) => text.slice(e.start, e.end).trim())
    .filter((e, i, all) => e !== '' && all.indexOf(e) === i);
}

/** The paragraph around a match, or the sentence if the paragraph is longer than 400 characters. */
function excerptAround(text: string, from: number, to: number): { start: number; end: number } {
  const before = text.lastIndexOf('\n\n', from);
  const after = text.indexOf('\n\n', to);
  let start = before < 0 ? 0 : before + 2;
  let end = after < 0 ? text.length : after;
  if (end - start > 400) {
    const sentenceStart = Math.max(
      text.lastIndexOf('. ', from),
      text.lastIndexOf('\n', from),
      start - 2,
    );
    start = Math.max(start, sentenceStart + 2);
    const nextDot = text.indexOf('. ', to);
    const nextLine = text.indexOf('\n', to);
    const candidates = [nextDot < 0 ? end : nextDot + 1, nextLine < 0 ? end : nextLine, end];
    end = Math.min(...candidates);
  }
  // Trim the white space but keep exact positions.
  while (start < end && /\s/.test(text[start] as string)) start += 1;
  while (end > start && /\s/.test(text[end - 1] as string)) end -= 1;
  return { start, end };
}

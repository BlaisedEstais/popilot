/**
 * An amount never breaks at the end of a line (« 1 920 € » cut after « 1 920 », 25/11): the
 * spaces inside a number and before its unit become non-breaking. A no-break space of a normal
 * width between the thousands, not the narrow one (U+202F), that Instrument Sans draws about 1 px
 * wide: « 1 920 € » read « 1920 € » in « Ce qui arrive » (25/11). Display only: the texts sent to
 * the model keep their plain spaces.
 */
export function unbreakable(text: string): string {
  return text
    .replace(/(\d)[ \u00a0\u202f](?=\d{3}(?!\d))/g, '$1\u00a0')
    .replace(/(\d)[ ](?=(?:k€|M€|€|\$|%|pts?\b))/g, '$1\u00a0');
}

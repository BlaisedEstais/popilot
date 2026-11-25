/**
 * React keys for a list whose labels may repeat (seconde revue jury du 25/11, N1). A ticket's
 * changes can carry the same field four times (« Question ouverte »): keyed by the field alone, two
 * children share a key, React cannot tell them apart, and when the panel moves to another ticket it
 * keeps the old ones on screen. Here each label keeps its text and gets its rank among its twins:
 * « Question ouverte », « Question ouverte·2 »… Stable for the same list, unique always.
 */
export function uniqueKeys(labels: readonly string[]): string[] {
  const seen = new Map<string, number>();
  const used = new Set<string>();
  return labels.map((label) => {
    let n = (seen.get(label) ?? 0) + 1;
    let key = n === 1 ? label : `${label}·${n}`;
    // A label may itself look like « x·2 »: skip ranks already taken.
    while (used.has(key)) {
      n += 1;
      key = `${label}·${n}`;
    }
    seen.set(label, n);
    used.add(key);
    return key;
  });
}

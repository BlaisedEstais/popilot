/**
 * A word diff for the « before / after » views: the longest common subsequence of the words
 * (spaces kept as their own tokens), then runs of kept, removed and added text. Quadratic, meant
 * for a ticket's fields (a few hundred words at most), not for whole documents. Pure.
 */

export type DiffOp = 'equal' | 'insert' | 'delete';
export interface DiffPart {
  op: DiffOp;
  text: string;
}

function tokens(text: string): string[] {
  return text.match(/\s+|[^\s]+/g) ?? [];
}

/** The parts that turn `before` into `after`, adjacent parts of the same kind merged. */
export function wordDiff(before: string, after: string): DiffPart[] {
  const a = tokens(before);
  const b = tokens(after);
  const n = a.length;
  const m = b.length;
  // lcs[i][j]: length of the LCS of a[i..] and b[j..], in one flat array.
  const lcs = new Uint32Array((n + 1) * (m + 1));
  const at = (i: number, j: number) => i * (m + 1) + j;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[at(i, j)] =
        a[i] === b[j]
          ? (lcs[at(i + 1, j + 1)] ?? 0) + 1
          : Math.max(lcs[at(i + 1, j)] ?? 0, lcs[at(i, j + 1)] ?? 0);
    }
  }
  const parts: DiffPart[] = [];
  const push = (op: DiffOp, text: string) => {
    const last = parts[parts.length - 1];
    if (last && last.op === op) last.text += text;
    else parts.push({ op, text });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    const ai = a[i] ?? '';
    const bj = b[j] ?? '';
    if (ai === bj) {
      push('equal', ai);
      i++;
      j++;
    } else if ((lcs[at(i + 1, j)] ?? 0) >= (lcs[at(i, j + 1)] ?? 0)) {
      push('delete', ai);
      i++;
    } else {
      push('insert', bj);
      j++;
    }
  }
  while (i < n) push('delete', a[i++] ?? '');
  while (j < m) push('insert', b[j++] ?? '');
  return cleanupSemantic(parts);
}

const words = (text: string) => (text.match(/[^\s]+/g) ?? []).length;

/**
 * Makes a rewritten sentence readable: a short run of kept words (two at most, and shorter than the
 * changes on each side) is folded into them, then each changed stretch shows all its removed
 * words, then all its added ones: « ~~Plusieurs clients~~ ++Quinze retours de neuf comptes++ »
 * rather than a word-by-word zigzag (the idea of diff-match-patch's semantic cleanup).
 */
function cleanupSemantic(parts: DiffPart[]): DiffPart[] {
  const folded: DiffPart[] = [];
  parts.forEach((p, k) => {
    const prev = parts[k - 1];
    const next = parts[k + 1];
    const kept = words(p.text);
    if (
      p.op === 'equal' &&
      prev &&
      next &&
      prev.op !== 'equal' &&
      next.op !== 'equal' &&
      kept <= 2 &&
      kept < words(prev.text) &&
      kept < words(next.text)
    ) {
      folded.push({ op: 'delete', text: p.text }, { op: 'insert', text: p.text });
    } else folded.push({ ...p });
  });
  const out: DiffPart[] = [];
  let del = '';
  let ins = '';
  const flush = () => {
    if (del) out.push({ op: 'delete', text: del });
    if (ins) out.push({ op: 'insert', text: ins });
    del = '';
    ins = '';
  };
  for (const p of folded) {
    if (p.op === 'delete') del += p.text;
    else if (p.op === 'insert') ins += p.text;
    else {
      flush();
      out.push(p);
    }
  }
  flush();
  // A replaced stretch whose removed and added texts both end with the same space reads better
  // with that space outside it, before the kept text (both texts stay exactly rebuilt).
  for (let k = 0; k + 2 < out.length; k++) {
    const del = out[k];
    const ins = out[k + 1];
    const next = out[k + 2];
    if (del?.op !== 'delete' || ins?.op !== 'insert' || next?.op !== 'equal') continue;
    const trail = ins.text.match(/\s+$/)?.[0];
    if (trail && del.text.endsWith(trail) && !/^\s/.test(next.text)) {
      del.text = del.text.slice(0, -trail.length);
      ins.text = ins.text.slice(0, -trail.length);
      next.text = trail + next.text;
    }
  }
  return out.filter((p) => p.text !== '');
}

/** How many words were added and removed. */
export function diffStats(parts: DiffPart[]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const p of parts) {
    const words = (p.text.match(/[^\s]+/g) ?? []).length;
    if (p.op === 'insert') added += words;
    if (p.op === 'delete') removed += words;
  }
  return { added, removed };
}

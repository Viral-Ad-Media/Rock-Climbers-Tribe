/**
 * Small line and word diff for the revisions screen (no dependencies).
 * Lines are compared with an LCS table; changed line pairs get a word-level diff.
 */

export type DiffPart = { text: string; type: "same" | "add" | "del" };
export type DiffRow =
  | { kind: "same"; left: string; right: string }
  | { kind: "change"; left: DiffPart[] | null; right: DiffPart[] | null };

function lcs<T>(a: T[], b: T[]): [number, number][] {
  const n = a.length;
  const m = b.length;
  // Guard against huge inputs: fall back to "everything changed"
  if (n * m > 4_000_000) return [];
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const pairs: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

export function wordDiff(a: string, b: string): { left: DiffPart[]; right: DiffPart[] } {
  const ta = a.split(/(\s+)/).filter(Boolean);
  const tb = b.split(/(\s+)/).filter(Boolean);
  const pairs = lcs(ta, tb);
  const left: DiffPart[] = [];
  const right: DiffPart[] = [];
  const push = (arr: DiffPart[], text: string, type: DiffPart["type"]) => {
    const last = arr[arr.length - 1];
    if (last && last.type === type) last.text += text;
    else arr.push({ text, type });
  };
  let i = 0;
  let j = 0;
  for (const [pi, pj] of [...pairs, [ta.length, tb.length] as [number, number]]) {
    while (i < pi) push(left, ta[i++], "del");
    while (j < pj) push(right, tb[j++], "add");
    if (pi < ta.length && pj < tb.length) {
      push(left, ta[i++], "same");
      push(right, tb[j++], "same");
    }
  }
  return { left, right };
}

/** Splits article HTML into one line per block so diffs line up with paragraphs and headings. */
export function htmlLines(html: string) {
  return html
    .replace(/\r\n?/g, "\n")
    .replace(/(<\/(?:p|h[1-6]|li|ul|ol|blockquote|figure|div|table|tr|details|pre)>)\s*/gi, "$1\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

export function diffLines(a: string[], b: string[]): DiffRow[] {
  const pairs = lcs(a, b);
  const rows: DiffRow[] = [];
  let i = 0;
  let j = 0;
  for (const [pi, pj] of [...pairs, [a.length, b.length] as [number, number]]) {
    const dels = a.slice(i, pi);
    const adds = b.slice(j, pj);
    const n = Math.max(dels.length, adds.length);
    for (let k = 0; k < n; k++) {
      const l = dels[k];
      const r = adds[k];
      if (l !== undefined && r !== undefined) {
        const w = wordDiff(l, r);
        rows.push({ kind: "change", left: w.left, right: w.right });
      } else rows.push({ kind: "change", left: l !== undefined ? [{ text: l, type: "del" }] : null, right: r !== undefined ? [{ text: r, type: "add" }] : null });
    }
    i = pi;
    j = pj;
    if (pi < a.length && pj < b.length) {
      rows.push({ kind: "same", left: a[pi], right: b[pj] });
      i++;
      j++;
    }
  }
  return rows;
}

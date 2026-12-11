/* Diff (Myers, 결정적) — DOM 없이 동작하므로 Web Worker에서도 그대로 실행된다. */

export type GroupType = 'miss' | 'add' | 'chg';

export interface Group {
  a0: number;
  a1: number;
  b0: number;
  b1: number;
  textA?: string;
  textB?: string;
  type?: GroupType;
}

export interface DiffInput {
  cp: string[];
  tok: number[];
  tokens: string[];
}

export interface DiffResult {
  a2b: Int32Array;
  b2a: Int32Array;
  ga: Int32Array;
  gb: Int32Array;
  groups: Group[];
  eq: number;
  identical: boolean;
  selfCheck: boolean;
}

/** 반환: 연산 배열(0 일치, 1 A에만, 2 B에만) 또는 편집 거리가 maxD를 넘으면 null */
function myers(
  a: ArrayLike<string>,
  b: ArrayLike<string>,
  a0: number,
  a1: number,
  b0: number,
  b1: number,
  maxD: number,
): number[] | null {
  const pre: number[] = [];
  while (a0 < a1 && b0 < b1 && a[a0] === b[b0]) { pre.push(0); a0++; b0++; }
  let suf = 0;
  while (a1 > a0 && b1 > b0 && a[a1 - 1] === b[b1 - 1]) { suf++; a1--; b1--; }
  const N = a1 - a0, M = b1 - b0;
  let mid: number[] = [];
  if (N === 0) mid = new Array(M).fill(2);
  else if (M === 0) mid = new Array(N).fill(1);
  else {
    const MAX = Math.min(N + M, maxD), off = MAX + 1, V = new Int32Array(2 * MAX + 3), trace: Int32Array[] = [];
    let found = -1;
    outer: for (let d = 0; d <= MAX; d++) {
      trace.push(V.slice(off - d - 1, off + d + 2));
      for (let k = -d; k <= d; k += 2) {
        let x = (k === -d || (k !== d && V[off + k - 1] < V[off + k + 1])) ? V[off + k + 1] : V[off + k - 1] + 1, y = x - k;
        while (x < N && y < M && a[a0 + x] === b[b0 + y]) { x++; y++; }
        V[off + k] = x;
        if (x >= N && y >= M) { found = d; break outer; }
      }
    }
    if (found < 0) return null;
    let x = N, y = M;
    for (let d = found; d > 0; d--) {
      const Vp = trace[d], g = (k: number) => Vp[k + d + 1], k = x - y;
      const pk = (k === -d || (k !== d && g(k - 1) < g(k + 1))) ? k + 1 : k - 1, px = g(pk), py = px - pk;
      while (x > px && y > py) { mid.push(0); x--; y--; }
      if (x === px) { mid.push(2); y--; } else { mid.push(1); x--; }
    }
    while (x > 0 && y > 0) { mid.push(0); x--; y--; }
    mid.reverse();
  }
  for (let i = 0; i < suf; i++) mid.push(0);
  return pre.concat(mid);
}

/** 단어 단위로 먼저 맞추고, 어긋난 구간만 글자 단위로 다시 맞춘다. */
export function diffAll(A: DiffInput, B: DiffInput): DiffResult {
  const nA = A.cp.length, nB = B.cp.length;
  const a2b = new Int32Array(nA).fill(-1), b2a = new Int32Array(nB).fill(-1), ga = new Int32Array(nA).fill(-1), gb = new Int32Array(nB).fill(-1);
  const groups: Group[] = [];
  let cur: Group | null = null, i = 0, j = 0, eq = 0;
  const apply = (op: number) => {
    if (op === 0) { a2b[i] = j; b2a[j] = i; i++; j++; eq++; cur = null; return; }
    if (!cur) { cur = { a0: i, a1: i, b0: j, b1: j }; groups.push(cur); }
    if (op === 1) { ga[i] = groups.length - 1; i++; cur.a1 = i; } else { gb[j] = groups.length - 1; j++; cur.b1 = j; }
  };
  const sub = (aEnd: number, bEnd: number) => {
    const ops = myers(A.cp, B.cp, i, aEnd, j, bEnd, 2500);
    if (ops) ops.forEach(apply); else { while (i < aEnd) apply(1); while (j < bEnd) apply(2); }
  };
  const tops = myers(A.tokens, B.tokens, 0, A.tokens.length, 0, B.tokens.length, 4000);
  if (!tops) sub(nA, nB);
  else {
    const aEndOf = (t: number) => t < A.tok.length ? A.tok[t] : nA, bEndOf = (t: number) => t < B.tok.length ? B.tok[t] : nB;
    let ti = 0, tj = 0, k = 0;
    while (k < tops.length) {
      if (tops[k] === 0) { const n = aEndOf(ti + 1) - A.tok[ti]; for (let q = 0; q < n; q++) apply(0); ti++; tj++; k++; }
      else { while (k < tops.length && tops[k] !== 0) { if (tops[k] === 1) ti++; else tj++; k++; } sub(aEndOf(ti), bEndOf(tj)); }
    }
  }
  // 자체 검증: 정렬 결과가 실제로 유효한지 독립적으로 재확인
  let ok = i === nA && j === nB, last = -1, cnt = 0;
  for (let q = 0; q < nA && ok; q++) {
    if (a2b[q] >= 0) { if (A.cp[q] !== B.cp[a2b[q]] || a2b[q] <= last || ga[q] !== -1) ok = false; last = a2b[q]; cnt++; }
    else if (ga[q] < 0) ok = false;
  }
  for (let q = 0; q < nB && ok; q++) if ((b2a[q] >= 0) === (gb[q] >= 0)) ok = false;
  const identical = A.cp.join('') === B.cp.join('');
  if (cnt !== eq || identical !== (groups.length === 0)) ok = false;
  return { a2b, b2a, ga, gb, groups, eq, identical, selfCheck: ok };
}

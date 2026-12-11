/* 수정 요청 정리 — 불일치·서식 차이를 "어디(붙임·조·항·호)를 어떻게 고칠지" 한 줄씩 정리한다. */
import type { Side } from './text';
import type { Group } from './diff';
import { FMT_NAME, F_BOLD, F_UNDER, F_COLOR, F_LIGHT } from './text';

export interface Piece { l: string; m: string; r: string }
export interface ReportRow {
  k: number;         // Word 위치(cp) — 정렬용
  loc: string;       // 붙임2-1 제7조(목적) ③항 2호
  kind: string;      // 띄어쓰기·번호·문구·빠진 글자·불필요한 글자·서식
  cur: Piece; fix: Piece;
  curNote?: string; fixNote?: string;
  gi?: number; fi?: number;
}
interface FmtLike { a0: number; a1: number; b0: number; b1: number; fa: number; fb: number }

const CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const clean = (s: string) => s.replace(/[\s ]+/g, ' ').trim();

/** Word 원문 문단을 차례로 훑어 붙임·조·항·호를 기억하고, 글자 위치 → 위치 이름을 돌려주는 함수를 만든다.
 *  Word 쪽 글자 노드(segs)가 그대로 있을 때(칠하기 전에) 불러야 한다. */
export function buildLocator(root: HTMLElement, A: Side): (k: number) => string {
  const segAt = new Map<Node, number>();
  for (const sg of A.segs) segAt.set(sg.node, sg.start);
  const cpOf = (raw: number) => { let lo = 0, hi = A.ri.length; while (lo < hi) { const m = (lo + hi) >> 1; if (A.ri[m] < raw) lo = m + 1; else hi = m; } return lo; };
  const marks: { k: number; loc: string }[] = [];
  let att = '', art = '', hang = '', ho = '', mok = '', head = '';
  for (const p of root.querySelectorAll<HTMLElement>('p')) {
    const tw = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    let start = -1;
    for (let n = tw.nextNode(); n; n = tw.nextNode()) if (segAt.has(n)) { start = segAt.get(n)!; break; }
    if (start < 0) continue;
    let t = clean(p.textContent ?? '');
    if (!t) continue;
    let m: RegExpMatchArray | null;
    if ((m = t.match(/^[[(<〔【]?\s*(붙임|별첨|별지|부록|첨부)\s*(\d+(?:\s*[-.]\s*\d+)*)/))) {
      att = m[1] + m[2].replace(/\s+/g, ''); art = hang = ho = mok = head = '';
    } else if ((m = t.match(/^제\s*(\d+)\s*조(?:\s*의\s*(\d+))?\s*(?:\(([^)]{1,40})\))?/))) {
      art = `제${m[1]}조${m[2] ? '의' + m[2] : ''}${m[3] ? `(${short(m[3].trim(), 14)})` : ''}`; hang = ho = mok = '';
      t = t.slice(m[0].length).trim(); // "제3조(정의) ① …"처럼 같은 문단에 항이 이어질 수 있음
      if (t && CIRC.includes(t[0])) hang = t[0];
    } else if (CIRC.includes(t[0])) { hang = t[0]; ho = mok = ''; }
    else if ((m = t.match(/^(\d{1,3})\s*[.)]\s*\S/))) { ho = art ? `${m[1]}호` : `${m[1]}.`; mok = ''; }
    else if ((m = t.match(/^([가나다라마바사아자차카타파하])\s*[.)]\s*\S/))) mok = `${m[1]}목`;
    else if (!art && t.length <= 30 && !/^[(（[<]/.test(t)) head = t; // "(직영점 판매원)" 같은 부제는 건너뜀
    let loc = [att, art, hang && hang + '항', ho, mok].filter(Boolean).join(' ');
    if (!att && !art && head) loc = `‘${short(head, 20)}’` + (ho ? ' ' + ho : '');
    const td = p.closest('td,th') as HTMLTableCellElement | null;
    if (td) { // 표: 행 첫 칸과 열 머리글로 칸을 가리킨다
      const tr = td.parentElement as HTMLTableRowElement, tb = td.closest('table') as HTMLTableElement;
      const isHead = tb.rows[0] === tr;
      const rowName = !isHead && td.cellIndex > 0 ? clean(tr.cells[0]?.textContent ?? '') : '';
      const colName = !isHead && tb.rows[0] ? clean(tb.rows[0].cells[td.cellIndex]?.textContent ?? '') : '';
      const parts = isHead ? ['머리글'] : [rowName && `‘${short(rowName, 14)}’ 행`, colName && `‘${short(colName, 14)}’ 열`].filter(Boolean);
      loc = (loc ? loc + ' · ' : '') + '표' + (parts.length ? ' ' + parts.join(' ') : '');
    }
    marks.push({ k: cpOf(start), loc });
  }
  return k => {
    let lo = 0, hi = marks.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (marks[m].k <= k) lo = m + 1; else hi = m; }
    return lo ? marks[lo - 1].loc || '문서 앞부분' : '문서 앞부분';
  };
}

/** cp i-1과 i 사이에 줄바꿈(문단 경계 등)이 있나 */
function brkBefore(S: Side, i: number) {
  if (i <= 0 || i >= S.cp.length) return true;
  for (let r = S.ri[i - 1] + S.rl[i - 1]; r < S.ri[i]; r++) if (S.brk.has(r)) return true;
  return false;
}
/** 바뀐 부분 앞뒤를 띄어쓰기 단위(어절)까지 넓혀 "지켜야할 > 지켜야 할"처럼 읽히게 한다. 이웃 불일치는 넘지 않는다. */
function widen(A: Side, B: Side, g: Group, prev: Group | undefined, next: Group | undefined): [Piece, Piece] {
  const ok = (c: string | undefined) => c != null && c !== ' ';
  let kl = 0, kr = 0;
  // 문단을 넘어가지 않음. 바뀐 자리 바로 옆 경계는 Word 쪽 줄바꿈 자체가 차이일 수 있어 화면 쪽만 본다
  const edge = (a: number, b: number, first: boolean) => (!first && brkBefore(A, a)) || brkBefore(B, b);
  while (kl < 12 && g.a0 - kl - 1 >= (prev?.a1 ?? 0) && g.b0 - kl - 1 >= (prev?.b1 ?? 0) && ok(B.cp[g.b0 - kl - 1]) && !edge(g.a0 - kl, g.b0 - kl, kl === 0)) kl++;
  while (kr < 12 && g.a1 + kr < (next?.a0 ?? A.cp.length) && g.b1 + kr < (next?.b0 ?? B.cp.length) && ok(B.cp[g.b1 + kr]) && !edge(g.a1 + kr, g.b1 + kr, kr === 0)) kr++;
  const s = (S: Side, i: number, j: number) => S.cp.slice(i, j).join('');
  const cut = (x: string) => (x.length > 60 ? x.slice(0, 28) + ' … ' + x.slice(-28) : x);
  return [
    { l: s(B, g.b0 - kl, g.b0), m: cut(s(B, g.b0, g.b1)), r: s(B, g.b1, g.b1 + kr) },
    { l: s(A, g.a0 - kl, g.a0), m: cut(s(A, g.a0, g.a1)), r: s(A, g.a1, g.a1 + kr) },
  ];
}
const flat = (p: Piece) => p.l + p.m + p.r;
const NUM = /^\(?(\d{1,3}|[①-⑳]|[가나다라마바사아자차카타파하]|[a-zA-Z]|[ivxIVX]{1,4})[.)]?$/;

export function buildRows(A: Side, B: Side, groups: Group[], fg: FmtLike[], locate: (k: number) => string): ReportRow[] {
  const rows: ReportRow[] = [];
  groups.forEach((g, gi) => {
    const [cur, fix] = widen(A, B, g, groups[gi - 1], groups[gi + 1]);
    const ca = A.cp.slice(g.a0, g.a1).join('').trim(), cb = B.cp.slice(g.b0, g.b1).join('').trim();
    const kind = flat(cur).replace(/ /g, '') === flat(fix).replace(/ /g, '') ? '띄어쓰기'
      : (!ca || NUM.test(ca)) && (!cb || NUM.test(cb)) && (ca || cb) && !/\d/.test((A.cp[g.a0 - 1] ?? '') + (A.cp[g.a1] ?? '')) ? '번호' // "31일→30일"처럼 숫자 사이는 제외
      : g.type === 'miss' ? '빠진 글자' : g.type === 'add' ? '불필요한 글자' : '문구';
    // 화면에만 있는 글자가 Word 문단 경계에 걸리면, 화면에서 앞 글자와 붙어 있는 쪽(앞 문단 끝)으로 본다
    const at = g.a0 > 0 && brkBefore(A, g.a0) && !brkBefore(B, g.b0) ? g.a0 - 1 : g.a0;
    rows.push({ k: g.a0, loc: locate(at), kind, cur, fix, gi });
  });
  fg.forEach((g, fi) => {
    const text = A.cp.slice(g.a0, g.a1).join('').trim();
    const has = (f: number) => FMT_NAME.filter(([b]) => f & b).map(([, n]) => n);
    const todo: string[] = [];
    const addB = g.fa & ~g.fb, delB = g.fb & ~g.fa;
    if (addB & F_BOLD) todo.push('굵게'); if (addB & F_UNDER) todo.push('밑줄');
    const acts = [todo.length ? `${todo.join('·')} 적용` : ''];
    if (addB & F_COLOR) acts.push('색 글자로');
    if (delB & F_BOLD) acts.push('굵게 해제'); if (delB & F_UNDER) acts.push('밑줄 해제');
    if (delB & (F_COLOR | F_LIGHT) && !(addB & F_COLOR)) acts.push('검정 글자로');
    if (addB & F_LIGHT) acts.push('연한 글자로');
    rows.push({
      k: g.a0, loc: locate(g.a0), kind: '서식', fi,
      cur: { l: '', m: short(text, 40), r: '' }, fix: { l: '', m: short(text, 40), r: '' },
      curNote: has(g.fb).join('·') || '서식 없음', fixNote: acts.filter(Boolean).join(' · '),
    });
  });
  return rows.sort((x, y) => x.k - y.k || (x.fi != null ? 1 : 0) - (y.fi != null ? 1 : 0));
}

const vis = (s: string) => (s ? s : '(없음)');
const showSp = (p: Piece) => flat(p).trim() ? flat(p) : '(없음)';
/** 담당자 피드백처럼: "붙임1 제17조 ②항 9호 | 띄어쓰기 | 지켜야할 > 지켜야 할" */
export function rowLine(r: ReportRow, i: number) {
  const what = r.kind === '서식' ? `“${r.fix.m}” — ${r.fixNote} (현재: ${r.curNote})` : `${showSp(r.cur)} > ${showSp(r.fix)}`;
  return `${i + 1}. ${r.loc} | ${r.kind} | ${what}`;
}
export function rowCells(r: ReportRow, i: number) {
  return [String(i + 1), r.loc, r.kind,
    r.kind === '서식' ? `${r.cur.m} (${r.curNote})` : vis(flat(r.cur)),
    r.kind === '서식' ? `${r.fix.m} (${r.fixNote})` : vis(flat(r.fix))];
}
export const HEAD = ['#', '위치', '구분', '현재 화면', '원문대로 수정'];
export function toTsv(rows: ReportRow[]) {
  return [HEAD, ...rows.map(rowCells)].map(c => c.map(x => x.replace(/[\t\n]/g, ' ')).join('\t')).join('\n');
}
export function toCsv(rows: ReportRow[]) {
  return '﻿' + [HEAD, ...rows.map(rowCells)].map(c => c.map(x => `"${x.replace(/"/g, '""')}"`).join(',')).join('\r\n');
}

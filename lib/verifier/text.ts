/* 화면/원문에서 텍스트 수집 + 정규화 */

export interface Seg { node: Text; start: number; len: number }
/** brk: raw 안에서 '실제 줄바꿈'인 위치 — 블록 경계·<br>로 넣은 \n, white-space가 pre 계열인 글자 안의 \n.
 *  일반 글자 속 \n(HTML 소스의 줄바꿈)은 화면에서 띄어쓰기 한 칸으로 보이므로 여기 넣지 않는다. */
export interface Collected { raw: string; segs: Seg[]; brk: Set<number>; fmt: Map<number, number> }

/* 서식 비트 — fmt: 글자가 시작하는 raw 위치 → 서식 비트. 텍스트 노드 단위로 같은 값이 이어진다. */
export const F_BOLD = 1, F_UNDER = 2, F_COLOR = 4, F_LIGHT = 8, F_SKIP = 128;
export const FMT_NAME: [number, string][] = [[F_BOLD, '굵게'], [F_UNDER, '밑줄'], [F_COLOR, '색 글자'], [F_LIGHT, '연한 글자']];

/** 글자색 분류: 채도가 있으면 '색 글자', 무채색인데 밝으면 '연한 글자'(회색), 그 외 검정 계열 */
function colorFlags(c: string) {
  const m = c.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
  if (!m) return 0;
  const r = +m[1], g = +m[2], b = +m[3], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (mx - mn > 60) return F_COLOR;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.55 ? F_LIGHT : 0;
}
function styleFlags(cs: CSSStyleDeclaration, under: boolean) {
  return (+cs.fontWeight >= 600 || cs.fontWeight === 'bold' ? F_BOLD : 0) | (under ? F_UNDER : 0) | colorFlags(cs.color);
}
/** 밑줄은 상속 속성이 아니라 조상에서 내려오므로 따로 전달. 인라인 요소의 아래 테두리도 밑줄로 본다. */
function ownUnder(cs: CSSStyleDeclaration) {
  if (cs.textDecorationLine.includes('underline')) return true;
  return cs.display.startsWith('inline') && cs.borderBottomStyle !== 'none' && parseFloat(cs.borderBottomWidth) > 0;
}
export interface Normalized {
  cp: string[];
  ri: number[];
  rl: number[];
  ign: [number, number][];
  tok: number[];
  tokens: string[];
}
export type Side = Collected & Normalized;

export interface NormOpts {
  ignoreSpace: boolean;  // 띄어쓰기 차이 무시 (모든 공백 제거)
  ignoreBreak: boolean;  // 줄바꿈·탭 차이 무시 (줄바꿈·탭이 낀 공백 묶음은 없는 것으로)
  unify: boolean;
  ign: Set<string>;
}

const NO_TEXT = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'HEAD', 'TITLE']);

export function collect(root: Node, win: Window, skipHidden: boolean): Collected {
  const segs: Seg[] = [], brk = new Set<number>(), fmt = new Map<number, number>();
  let raw = '', pend = false;
  const preWs = (ws: string) => ws.startsWith('pre') || ws === 'break-spaces'; // pre, pre-wrap, pre-line
  const rootEl = (root.nodeType === 1 ? root : root.parentElement) as Element;
  const rootCs = win.getComputedStyle(rootEl);
  let rootUnder = false;
  for (let a: Element | null = rootEl; a && !rootUnder; a = a.parentElement) rootUnder = ownUnder(win.getComputedStyle(a));
  (function rec(n: Node, pre: boolean, cs: CSSStyleDeclaration, under: boolean, skip: boolean) {
    let f = -1; // 이 요소 바로 아래 글자의 서식 (필요할 때 한 번만 계산)
    for (let c = n.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) {
        const t = c.nodeValue;
        if (!t) continue;
        if (pend && raw.length) { brk.add(raw.length); raw += '\n'; }
        pend = false;
        if (f < 0) f = skip ? F_SKIP : styleFlags(cs, under);
        fmt.set(raw.length, f);
        segs.push({ node: c as Text, start: raw.length, len: t.length });
        if (pre) for (let i = t.indexOf('\n'); i >= 0; i = t.indexOf('\n', i + 1)) brk.add(raw.length + i);
        raw += t;
      } else if (c.nodeType === 1) {
        const el = c as Element, tag = el.tagName.toUpperCase();
        if (NO_TEXT.has(tag) || el.hasAttribute('data-tv-skip') || el.classList.contains('tvruler')) continue;
        if (tag === 'BR') { pend = true; continue; }
        const ecs = win.getComputedStyle(el);
        if (skipHidden && (ecs.display === 'none' || ecs.visibility === 'hidden' || ecs.visibility === 'collapse')) continue;
        const blk = !(ecs.display === 'contents' || ecs.display.startsWith('inline'));
        if (blk) pend = true;
        // Word 자동번호는 재현값(파란 글자)이라 서식 비교에서 뺀다
        rec(el, preWs(ecs.whiteSpace), ecs, under || ownUnder(ecs), skip || el.classList.contains('autonum'));
        if (blk) pend = true;
      }
    }
  })(root, preWs(rootCs.whiteSpace), rootCs, rootUnder, false);
  return { raw, segs, brk, fmt };
}

const ZW = new Set([0x200B, 0x200C, 0x200D, 0x2060, 0xFEFF, 0x00AD]);

export const isWs = (c: number) =>
  c <= 0x20 || c === 0xA0 || c === 0x85 || c === 0x1680 || (c >= 0x2000 && c <= 0x200A) ||
  c === 0x2028 || c === 0x2029 || c === 0x202F || c === 0x205F || c === 0x3000;

const EQV: Record<string, string> = {};
([['"', '“”„‟〝〞'], ["'", '‘’‚‛′'], ['·', 'ㆍ・･‧∙⋅'], ['-', '–—―‐‑−'], ['~', '∼〜']] as const)
  .forEach(([to, from]) => { for (const ch of from) EQV[ch] = to; });

function mapCh(code: number, ch: string) {
  if (code >= 0xFF01 && code <= 0xFF5E) ch = String.fromCharCode(code - 0xFEE0);
  return EQV[ch] || ch;
}

/** 공백 묶음 처리: 띄어쓰기는 한 칸(' ')으로 비교하고, 줄바꿈·탭이 낀 묶음은 ignoreBreak면 없는 것으로 본다. */
export function normalize(raw: string, o: NormOpts, brk: Set<number> = new Set()): Normalized {
  const cp: string[] = [], ri: number[] = [], rl: number[] = [], ign: [number, number][] = [], tok: number[] = [];
  let boundary = true;
  for (let i = 0; i < raw.length;) {
    const code = raw.codePointAt(i)!, len = code > 0xFFFF ? 2 : 1, at = i, ch = String.fromCodePoint(code);
    i += len;
    if (isWs(code)) {
      let br = code === 9 || brk.has(at); // 탭은 Word에서 칸 맞춤용이므로 줄바꿈과 같이 본다
      while (i < raw.length) { // 이어지는 공백을 한 묶음으로
        const c2 = raw.codePointAt(i)!;
        if (!isWs(c2)) break;
        if (c2 === 9 || brk.has(i)) br = true;
        i += c2 > 0xFFFF ? 2 : 1;
      }
      const keep = !o.ignoreSpace && !(o.ignoreBreak && br);
      // 띄어쓰기는 앞 단어 토큰에 붙인다 — 공백이 따로 토큰이면 단어 비교에서 엉뚱한 공백끼리 맞춰져 불일치 한 건이 여러 조각으로 쪼개진다
      if (keep && cp.length && cp[cp.length - 1] !== ' ') { cp.push(' '); ri.push(at); rl.push(len); }
      boundary = true;
      continue;
    }
    if (o.unify && ZW.has(code)) continue;
    const mapped = o.unify ? mapCh(code, ch) : ch;
    if (o.ign.has(ch) || o.ign.has(mapped)) { ign.push([at, len]); continue; }
    if (boundary) { tok.push(cp.length); boundary = false; }
    cp.push(mapped); ri.push(at); rl.push(len);
  }
  if (cp.length && cp[cp.length - 1] === ' ') { cp.pop(); ri.pop(); rl.pop(); }
  const tokens = tok.map((s, k) => cp.slice(s, k + 1 < tok.length ? tok[k + 1] : cp.length).join(''));
  return { cp, ri, rl, ign, tok, tokens };
}

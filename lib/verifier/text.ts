/* 화면/원문에서 텍스트 수집 + 정규화 */

export interface Seg { node: Text; start: number; len: number }
/** brk: raw 안에서 '실제 줄바꿈'인 위치 — 블록 경계·<br>로 넣은 \n, white-space가 pre 계열인 글자 안의 \n.
 *  일반 글자 속 \n(HTML 소스의 줄바꿈)은 화면에서 띄어쓰기 한 칸으로 보이므로 여기 넣지 않는다. */
export interface Collected { raw: string; segs: Seg[]; brk: Set<number> }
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
  const segs: Seg[] = [], brk = new Set<number>();
  let raw = '', pend = false;
  const preWs = (ws: string) => ws.startsWith('pre') || ws === 'break-spaces'; // pre, pre-wrap, pre-line
  const rootPre = root.nodeType === 1 && preWs(win.getComputedStyle(root as Element).whiteSpace);
  (function rec(n: Node, pre: boolean) {
    for (let c = n.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) {
        const t = c.nodeValue;
        if (!t) continue;
        if (pend && raw.length) { brk.add(raw.length); raw += '\n'; }
        pend = false;
        segs.push({ node: c as Text, start: raw.length, len: t.length });
        if (pre) for (let i = t.indexOf('\n'); i >= 0; i = t.indexOf('\n', i + 1)) brk.add(raw.length + i);
        raw += t;
      } else if (c.nodeType === 1) {
        const el = c as Element, tag = el.tagName.toUpperCase();
        if (NO_TEXT.has(tag) || el.hasAttribute('data-tv-skip') || el.classList.contains('tvruler')) continue;
        if (tag === 'BR') { pend = true; continue; }
        const cs = win.getComputedStyle(el);
        if (skipHidden && (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse')) continue;
        const blk = !(cs.display === 'contents' || cs.display.startsWith('inline'));
        if (blk) pend = true;
        rec(el, preWs(cs.whiteSpace));
        if (blk) pend = true;
      }
    }
  })(root, rootPre);
  return { raw, segs, brk };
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

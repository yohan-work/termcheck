/* 화면/원문에서 텍스트 수집 + 정규화 */

export interface Seg { node: Text; start: number; len: number }
export interface Collected { raw: string; segs: Seg[] }
export interface Normalized {
  cp: string[];
  ri: number[];
  rl: number[];
  ign: [number, number][];
  tok: number[];
  tokens: string[];
}
export type Side = Collected & Normalized;

export interface NormOpts { ignoreWs: boolean; unify: boolean; ign: Set<string> }

const NO_TEXT = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'HEAD', 'TITLE']);

export function collect(root: Node, win: Window, skipHidden: boolean): Collected {
  const segs: Seg[] = [];
  let raw = '', pend = false;
  (function rec(n: Node) {
    for (let c = n.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) {
        const t = c.nodeValue;
        if (!t) continue;
        if (pend && raw.length) raw += '\n';
        pend = false;
        segs.push({ node: c as Text, start: raw.length, len: t.length });
        raw += t;
      } else if (c.nodeType === 1) {
        const el = c as Element, tag = el.tagName.toUpperCase();
        if (NO_TEXT.has(tag) || el.hasAttribute('data-tv-skip') || el.classList.contains('tvruler')) continue;
        if (tag === 'BR') { pend = true; continue; }
        const cs = win.getComputedStyle(el);
        if (skipHidden && (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse')) continue;
        const blk = !(cs.display === 'contents' || cs.display.startsWith('inline'));
        if (blk) pend = true;
        rec(el);
        if (blk) pend = true;
      }
    }
  })(root);
  return { raw, segs };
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

export function normalize(raw: string, o: NormOpts): Normalized {
  const cp: string[] = [], ri: number[] = [], rl: number[] = [], ign: [number, number][] = [], tok: number[] = [];
  let boundary = true;
  for (let i = 0; i < raw.length;) {
    const code = raw.codePointAt(i)!, len = code > 0xFFFF ? 2 : 1, at = i, ch = String.fromCodePoint(code);
    i += len;
    if (isWs(code)) {
      if (!o.ignoreWs && cp.length && cp[cp.length - 1] !== ' ') { tok.push(cp.length); cp.push(' '); ri.push(at); rl.push(len); }
      boundary = true;
      continue;
    }
    if (o.unify && ZW.has(code)) continue;
    const mapped = o.unify ? mapCh(code, ch) : ch;
    if (o.ign.has(ch) || o.ign.has(mapped)) { ign.push([at, len]); continue; }
    if (boundary) { tok.push(cp.length); boundary = false; }
    cp.push(mapped); ri.push(at); rl.push(len);
  }
  if (!o.ignoreWs && cp.length && cp[cp.length - 1] === ' ') { cp.pop(); ri.pop(); rl.pop(); tok.pop(); }
  const tokens = tok.map((s, k) => cp.slice(s, k + 1 < tok.length ? tok[k + 1] : cp.length).join(''));
  return { cp, ri, rl, ign, tok, tokens };
}

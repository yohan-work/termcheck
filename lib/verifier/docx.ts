/* DOCX 읽기 (의존성 없음): zip 해제 → document.xml을 용지 모양 HTML로 재현 */

export interface DocxInfo {
  paras: number;
  tables: number;
  autonum: number;
  footnotes: number;
  syms: number;
  tbx: number;
  pages: number;
  unsupported: Set<string>;
  hf: boolean;
}

type Maybe<T> = T | null | undefined;
const kids = (el: Maybe<Element>, n: string): Element[] => el ? [...el.children].filter(c => c.localName === n) : [];
const kid = (el: Maybe<Element>, n: string): Element | null => kids(el, n)[0] ?? null;
const wv = (el: Maybe<Element>) => el ? el.getAttribute('w:val') : null;

async function unzip(buf: ArrayBuffer) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf), td = new TextDecoder();
  let e = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('docx(zip) 형식이 아닙니다. 구형 .doc 파일은 Word에서 .docx로 다시 저장해 주세요.');
  const cnt = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  const files: Record<string, { method: number; csz: number; lo: number }> = {};
  for (let n = 0; n < cnt && dv.getUint32(p, true) === 0x02014b50; n++) {
    const method = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true),
      xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    files[td.decode(u8.subarray(p + 46, p + 46 + nl))] = { method, csz, lo };
    p += 46 + nl + xl + cl;
  }
  return async (name: string): Promise<string | null> => {
    const f = files[name];
    if (!f) return null;
    const nl = dv.getUint16(f.lo + 26, true), xl = dv.getUint16(f.lo + 28, true), s = f.lo + 30 + nl + xl;
    const data = u8.subarray(s, s + f.csz);
    if (f.method === 0) return td.decode(data);
    if (f.method !== 8) throw new Error('지원하지 않는 압축 방식입니다.');
    return await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
}

const KO_GANADA = '가나다라마바사아자차카타파하', KO_CHO = 'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ', KO_DIG = '영일이삼사오육칠팔구';
const KO_CNT = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
const ROMAN: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
function roman(n: number) { let s = ''; for (const [v, r] of ROMAN) while (n >= v) { s += r; n -= v; } return s; }
function alpha(n: number) { const c = String.fromCharCode(65 + (n - 1) % 26); return c.repeat(Math.floor((n - 1) / 26) + 1); }
function koLegal(n: number) { if (n <= 0 || n > 99) return String(n); const t = Math.floor(n / 10), o = n % 10; return (t ? (t > 1 ? KO_DIG[t] : '') + '십' : '') + (o ? KO_DIG[o] : ''); }
function numFmt(n: number, f: string, unsupported: Set<string>) {
  switch (f) {
    case 'decimal': return String(n);
    case 'decimalZero': return String(n).padStart(2, '0');
    case 'upperLetter': return alpha(n);
    case 'lowerLetter': return alpha(n).toLowerCase();
    case 'upperRoman': return roman(n);
    case 'lowerRoman': return roman(n).toLowerCase();
    case 'decimalEnclosedCircle': return n >= 1 && n <= 20 ? String.fromCharCode(0x2460 + n - 1) : String(n);
    case 'decimalEnclosedParen': return n >= 1 && n <= 20 ? String.fromCharCode(0x2474 + n - 1) : '(' + n + ')';
    case 'decimalFullWidth': return String(n).replace(/\d/g, d => String.fromCharCode(0xFF10 + +d));
    case 'ganada': return KO_GANADA[(n - 1) % 14];
    case 'chosung': return KO_CHO[(n - 1) % 14];
    case 'koreanDigital': return String(n).replace(/\d/g, d => KO_DIG[+d]);
    case 'koreanLegal': case 'koreanDigital2': return koLegal(n);
    case 'koreanCounting': return KO_CNT[n] || String(n);
    case 'none': return '';
    default: unsupported.add(f); return String(n);
  }
}

const TW = 15; // twips → px (1440 twips = 1 inch = 96px)
const HL: Record<string, string> = { yellow: '#ffff00', green: '#00ff00', cyan: '#00ffff', magenta: '#ff00ff', blue: '#0000ff', red: '#ff0000', darkBlue: '#000080', darkCyan: '#008080', darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000', darkYellow: '#808000', darkGray: '#808080', lightGray: '#c0c0c0', black: '#000000', white: '#ffffff' };
function fontStack(f: string) {
  if (/맑은|malgun/i.test(f)) return "'Malgun Gothic','Apple SD Gothic Neo',sans-serif";
  if (/바탕|batang|명조|myeongjo|궁서|gungsuh|serif/i.test(f)) return `'${f}','Batang','AppleMyungjo','Nanum Myeongjo',serif`;
  if (/굴림|gulim|돋움|dotum|고딕|gothic/i.test(f)) return `'${f}','Apple SD Gothic Neo','Malgun Gothic',sans-serif`;
  return `'${f}','Apple SD Gothic Neo','Malgun Gothic',sans-serif`;
}

interface RunProps {
  b?: boolean; i?: boolean; u?: boolean; s?: boolean; sz: number; color?: string | null; font: string | null;
  hl?: string | null; bg?: string; va?: string | null; hidden?: boolean; caps?: boolean; ls?: number;
}
interface ParaProps {
  jc: string | null; left: number; right: number; first: number; before: number; after: number;
  line: number; rule: string; bg?: string; pbb?: boolean;
}
interface StyleDef {
  type: string | null; based: string | null; pPr: Element | null; rPr: Element | null; tblPr: Element | null;
  numId: string | null; ilvl: number | null;
  /** 표 스타일의 조건부 서식 (firstRow·lastRow·firstCol·lastCol·wholeTable) 글자 속성 */
  cond: Record<string, Element | null>;
}
interface Lvl { start: number; fmt: string; text: string; lgl: boolean; pPr: Element | null; rPr: Element | null; suff: string }

const on = (el: Maybe<Element>) => !!el && !['0', 'false', 'none', 'off'].includes(wv(el) ?? '');
const tw = (v: string) => +v / TW;

function runCss(o: RunProps) {
  const s: string[] = [];
  if (o.font) s.push(`font-family:${fontStack(o.font)}`);
  if (o.sz) s.push(`font-size:${o.sz}pt`);
  s.push(o.b ? 'font-weight:700' : 'font-weight:400'); // 굵은 문단 안의 '굵게 해제' 글자가 굵게를 물려받지 않도록 항상 명시
  s.push(o.i ? 'font-style:italic' : 'font-style:normal');
  const deco = [o.u && 'underline', o.s && 'line-through'].filter(Boolean);
  if (deco.length) s.push('text-decoration:' + deco.join(' '));
  if (o.color) s.push('color:' + o.color);
  if (o.hl || o.bg) s.push('background:' + (o.hl || o.bg));
  if (o.va === 'superscript') s.push('vertical-align:super;font-size:' + (o.sz * .65) + 'pt');
  if (o.va === 'subscript') s.push('vertical-align:sub;font-size:' + (o.sz * .65) + 'pt');
  if (o.caps) s.push('text-transform:uppercase');
  if (o.ls) s.push(`letter-spacing:${o.ls}px`);
  return s.join(';');
}

function applyR(o: RunProps, rPr: Maybe<Element>) {
  if (!rPr) return o;
  for (const c of rPr.children) switch (c.localName) {
    case 'b': o.b = on(c); break;
    case 'i': o.i = on(c); break;
    case 'u': o.u = wv(c) !== 'none'; break;
    case 'strike': case 'dstrike': o.s = on(c); break;
    case 'sz': o.sz = +(wv(c) ?? 20) / 2; break;
    case 'color': { const v = wv(c); o.color = v && v !== 'auto' ? '#' + v : null; break; }
    case 'rFonts': { const f = c.getAttribute('w:eastAsia') || c.getAttribute('w:ascii') || c.getAttribute('w:hAnsi'); if (f) o.font = f; break; }
    case 'highlight': o.hl = HL[wv(c) ?? ''] || null; break;
    case 'shd': { const f = c.getAttribute('w:fill'); if (f && f !== 'auto') o.bg = '#' + f; break; }
    case 'vertAlign': o.va = wv(c); break;
    case 'vanish': o.hidden = on(c); break;
    case 'caps': o.caps = on(c); break;
    case 'spacing': o.ls = +(wv(c) ?? 0) / TW; break;
  }
  return o;
}

function applyP(o: ParaProps, pPr: Maybe<Element>) {
  if (!pPr) return o;
  for (const c of pPr.children) {
    const g = (a: string) => c.getAttribute('w:' + a);
    switch (c.localName) {
      case 'jc': o.jc = wv(c); break;
      case 'ind': {
        const l = g('left') ?? g('start'), r = g('right') ?? g('end'), f = g('firstLine'), h = g('hanging');
        if (l != null) o.left = tw(l);
        if (r != null) o.right = tw(r);
        if (f != null) o.first = tw(f);
        if (h != null) o.first = -tw(h);
        break;
      }
      case 'spacing': {
        const b = g('before'), a = g('after'), l = g('line');
        if (b != null) o.before = tw(b);
        if (a != null) o.after = tw(a);
        if (l != null) { o.line = +l; o.rule = g('lineRule') || 'auto'; }
        break;
      }
      case 'shd': { const f = g('fill'); if (f && f !== 'auto') o.bg = '#' + f; break; }
      case 'pageBreakBefore': o.pbb = on(c); break;
    }
  }
  return o;
}

const bcss = (b: Maybe<Element>) => {
  if (!b) return null;
  const v = wv(b);
  if (!v || v === 'nil' || v === 'none') return 'none';
  const w = Math.max(1, (+(b.getAttribute('w:sz') || 4)) / 8 * 1.333), col = b.getAttribute('w:color'), c = col && col !== 'auto' ? '#' + col : '#000';
  const st = v === 'double' ? 'double' : /dot/.test(v) ? 'dotted' : /dash/.test(v) ? 'dashed' : 'solid';
  return `${st === 'double' ? Math.max(3, w) : w.toFixed(2)}px ${st} ${c}`;
};

const SKIP = new Set(['pPr', 'rPr', 'del', 'moveFrom', 'Fallback', 'instrText', 'delText', 'endnoteReference', 'annotationRef', 'commentReference', 'tblPr', 'tblGrid', 'trPr', 'tcPr', 'sectPr', 'lastRenderedPageBreak']);
const PASS_THROUGH = new Set(['sdt', 'sdtContent', 'customXml', 'ins', 'moveTo', 'smartTag']);
const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

export async function parseDocx(buf: ArrayBuffer): Promise<{ root: HTMLDivElement; info: DocxInfo }> {
  const read = await unzip(buf);
  const docXml = await read('word/document.xml');
  if (!docXml) throw new Error('word/document.xml 이 없습니다. Word 문서가 맞는지 확인해 주세요.');
  const parser = new DOMParser();
  const px = (s: string) => parser.parseFromString(s, 'application/xml');
  const doc = px(docXml);
  const info: DocxInfo = { paras: 0, tables: 0, autonum: 0, footnotes: 0, syms: 0, tbx: 0, pages: 1, unsupported: new Set(), hf: false };

  /* 스타일 */
  const styles: Record<string, StyleDef> = {};
  let defP: Element | null = null, defR: Element | null = null, defPara: string | null = null, defTbl: string | null = null;
  const styXml = await read('word/styles.xml');
  if (styXml) {
    const sd = px(styXml).documentElement, dd = kid(sd, 'docDefaults');
    defR = kid(kid(dd, 'rPrDefault'), 'rPr');
    defP = kid(kid(dd, 'pPrDefault'), 'pPr');
    for (const s of kids(sd, 'style')) {
      const id = s.getAttribute('w:styleId'), type = s.getAttribute('w:type'), pPr = kid(s, 'pPr'), np = kid(pPr, 'numPr');
      if (!id) continue;
      styles[id] = {
        type, based: wv(kid(s, 'basedOn')), pPr, rPr: kid(s, 'rPr'), tblPr: kid(s, 'tblPr'),
        numId: np ? wv(kid(np, 'numId')) : null, ilvl: np && kid(np, 'ilvl') ? +(wv(kid(np, 'ilvl')) ?? 0) : null,
        cond: Object.fromEntries(kids(s, 'tblStylePr').map(t => [t.getAttribute('w:type') ?? '', kid(t, 'rPr')])),
      };
      if (s.getAttribute('w:default') === '1') { if (type === 'paragraph') defPara = id; if (type === 'table') defTbl = id; }
    }
  }
  const chain = (id: string | null) => {
    const out: StyleDef[] = [];
    for (let i = 0; id && styles[id] && i < 12; i++) { out.unshift(styles[id]); id = styles[id].based; }
    return out;
  };
  const styleNum = (id: string | null) => {
    let numId: string | null = null, ilvl: number | null = null;
    for (const s of chain(id).reverse()) { if (numId == null && s.numId != null) numId = s.numId; if (ilvl == null && s.ilvl != null) ilvl = s.ilvl; }
    return { numId, ilvl };
  };
  const baseR = applyR({ sz: 10, font: null }, defR);
  /** 지금 그리는 표 칸에 적용할 표 스타일 글자 속성 (중첩 표를 위해 스택) */
  const cellR: Element[][] = [];
  const baseP = applyP({ jc: 'left', left: 0, right: 0, first: 0, before: 0, after: 0, line: 240, rule: 'auto' }, defP);

  /* 번호 */
  const abstracts: Record<string, Record<number, Lvl>> = {};
  const nums: Record<string, { abs: string; ov: Record<number, { start: number | null; lvl: Lvl | null }> }> = {};
  const parseLvl = (l: Element): Lvl => ({
    start: +(wv(kid(l, 'start')) ?? 1), fmt: wv(kid(l, 'numFmt')) || 'decimal', text: wv(kid(l, 'lvlText')) ?? '',
    lgl: !!kid(l, 'isLgl'), pPr: kid(l, 'pPr'), rPr: kid(l, 'rPr'), suff: wv(kid(l, 'suff')) || 'tab',
  });
  const numXml = await read('word/numbering.xml');
  if (numXml) {
    const nd = px(numXml).documentElement;
    for (const a of kids(nd, 'abstractNum')) {
      const o: Record<number, Lvl> = {};
      for (const l of kids(a, 'lvl')) o[+(l.getAttribute('w:ilvl') ?? 0)] = parseLvl(l);
      abstracts[a.getAttribute('w:abstractNumId') ?? ''] = o;
    }
    for (const n of kids(nd, 'num')) {
      const ov: Record<number, { start: number | null; lvl: Lvl | null }> = {};
      for (const o of kids(n, 'lvlOverride')) {
        const so = kid(o, 'startOverride'), l = kid(o, 'lvl');
        ov[+(o.getAttribute('w:ilvl') ?? 0)] = { start: so ? +(wv(so) ?? 0) : null, lvl: l ? parseLvl(l) : null };
      }
      nums[n.getAttribute('w:numId') ?? ''] = { abs: wv(kid(n, 'abstractNumId')) ?? '', ov };
    }
  }
  const cstate: Record<string, { c: (number | null)[]; ap: Record<string, 1> }> = {};
  function lvlDef(numId: string, ilvl: number) {
    const num = nums[numId]; if (!num) return null;
    const abs = abstracts[num.abs]; if (!abs) return null;
    return num.ov[ilvl]?.lvl || abs[ilvl] || null;
  }
  function label(numId: string, ilvl: number) {
    const num = nums[numId]; if (!num) return null;
    const abs = abstracts[num.abs]; if (!abs) return null;
    const lvlOf = (i: number) => num.ov[i]?.lvl || abs[i];
    const L = lvlOf(ilvl); if (!L) return null;
    const st = cstate[num.abs] || (cstate[num.abs] = { c: [], ap: {} }), key = numId + ':' + ilvl;
    const ovStart = num.ov[ilvl]?.start;
    if (ovStart != null && !st.ap[key]) { st.c[ilvl] = ovStart - 1; st.ap[key] = 1; }
    if (st.c[ilvl] == null) st.c[ilvl] = L.start - 1;
    st.c[ilvl] = st.c[ilvl]! + 1;
    for (let j = ilvl + 1; j < 9; j++) st.c[j] = null;
    for (let j = 0; j < ilvl; j++) if (st.c[j] == null) { const l = lvlOf(j); st.c[j] = l ? l.start : 1; }
    if (L.fmt === 'bullet') { const c = L.text.codePointAt(0) ?? 0; return (!L.text || (c >= 0xE000 && c <= 0xF8FF)) ? '•' : L.text; }
    return L.text.replace(/%(\d)/g, (_m, d: string) => {
      const j = +d - 1, l = lvlOf(j) || L;
      return numFmt(st.c[j] ?? 1, (L.lgl && j !== ilvl) ? 'decimal' : l.fmt, info.unsupported);
    });
  }

  /* 본문 렌더링 — 최상위 흐름에서만 페이지를 나눈다 */
  const pageBodies = new WeakSet<Element>();
  let pageBody: HTMLElement | null = null;
  let pageBreakPending = false;
  const takeBreak = (out: HTMLElement) => {
    if (pageBreakPending && pageBodies.has(out)) { pageBreakPending = false; return newPage(); }
    return out;
  };

  function inline(node: Element, out: HTMLElement, rs: RunProps) {
    for (const c of node.children) {
      const n = c.localName;
      if (SKIP.has(n)) continue;
      if (n === 't') out.append(c.textContent ?? '');
      else if (n === 'tab' || n === 'ptab') out.append('\t');
      else if (n === 'br' || n === 'cr') { if (c.getAttribute('w:type') === 'page') pageBreakPending = true; else out.append(document.createElement('br')); }
      else if (n === 'noBreakHyphen') out.append('-');
      else if (n === 'softHyphen') { /* 표시 안 함 */ }
      else if (n === 'sym') { info.syms++; out.append('�'); }
      else if (n === 'footnoteReference') info.footnotes++;
      else if (n === 'drawing' && !c.querySelector('*|txbxContent')) { const im = document.createElement('span'); im.className = 'wimg'; out.append(im); }
      else if (n === 'txbxContent') { info.tbx++; const d = document.createElement('div'); d.className = 'tbx'; block(c, d, false); out.append(d); }
      else if (n === 'r') {
        const rp = kid(c, 'rPr'), o = { ...rs };
        for (const s of chain(wv(kid(rp, 'rStyle')))) applyR(o, s.rPr);
        applyR(o, rp);
        if (o.hidden) continue;
        const sp = document.createElement('span'), css = runCss(o);
        if (css) sp.style.cssText = css;
        inline(c, sp, o);
        if (sp.childNodes.length) out.append(sp);
      }
      else inline(c, out, rs);
    }
  }

  function para(p: Element, out: HTMLElement) {
    info.paras++;
    const pPr = kid(p, 'pPr'), sid = wv(kid(pPr, 'pStyle')) || defPara, sch = chain(sid);
    const po = { ...baseP }, ro = { ...baseR };
    for (const r of cellR[cellR.length - 1] ?? []) applyR(ro, r); // 표 스타일 → 문단 스타일 → 글자 순으로 덮어씀
    for (const s of sch) { applyP(po, s.pPr); applyR(ro, s.rPr); }
    const np = kid(pPr, 'numPr'), sn = styleNum(sid);
    const numId = np && kid(np, 'numId') ? wv(kid(np, 'numId')) : sn.numId;
    const ilvl = np && kid(np, 'ilvl') ? +(wv(kid(np, 'ilvl')) ?? 0) : (sn.ilvl ?? 0);
    const L = numId != null && numId !== '0' ? lvlDef(numId, ilvl) : null;
    if (L) applyP(po, L.pPr);
    applyP(po, pPr);
    if (po.pbb) pageBreakPending = true;
    out = takeBreak(out);
    const el = document.createElement('p');
    const align = ({ both: 'justify', distribute: 'justify', center: 'center', right: 'right', end: 'right' } as Record<string, string>)[po.jc ?? ''] || 'left';
    const css = [`text-align:${align}`, `margin:${po.before}px ${po.right}px ${po.after}px ${po.left}px`, `text-indent:${po.first}px`];
    css.push(po.rule === 'auto' ? `line-height:${(po.line / 240 * 1.2).toFixed(3)}` : `line-height:${po.line / TW}px`);
    if (po.bg) css.push('background:' + po.bg);
    const pcss = runCss({ ...ro, u: false, s: false }); // 밑줄·취소선은 자식이 끌 수 없으므로 문단에는 걸지 않고 글자마다 건다
    el.style.cssText = css.join(';') + (pcss ? ';' + pcss : '');
    if (L && numId != null) {
      const lb = label(numId, ilvl);
      if (lb) {
        info.autonum++;
        const lo = applyR({ ...ro }, L.rPr);
        const s = document.createElement('span');
        // 번호 뒤 구분 문자는 번호 서식(w:suff)을 따른다: tab(기본)·nothing → 글자 없음(간격은 CSS로만), space → 띄어쓰기.
        // 탭은 칸 맞춤용이라 비교하지 않으므로, 여기에 띄어쓰기를 넣으면 화면의 "1.판매원"이 띄어쓰기 누락으로 잘못 잡힌다.
        s.className = 'autonum'; s.title = 'Word 자동번호(재현값)'; s.textContent = lb + (L.suff === 'space' ? ' ' : '');
        s.style.cssText = runCss(lo) + (po.first < 0 ? `;display:inline-block;text-indent:0;min-width:${-po.first}px` : L.suff === 'nothing' ? '' : ';margin-right:.4em');
        el.append(s);
        if (L.suff !== 'space' && L.suff !== 'nothing') {
          // 번호 뒤 탭 자리. 화면이 "①항목"이든 "① 항목"이든 맞도록, 대조할 때 화면에 띄어쓰기가 있으면 이 자리를 띄어쓰기로 바꾼다
          const g = document.createElement('span');
          g.className = 'autogap'; g.textContent = '\t'; g.style.cssText = 'font-size:0';
          el.append(g);
        }
      }
    }
    inline(p, el, ro);
    out.append(el);
    return el;
  }

  function table(t: Element, out: HTMLElement) {
    info.tables++;
    const tblPr = kid(t, 'tblPr'), tsc = chain(wv(kid(tblPr, 'tblStyle')) || defTbl);
    const bd: Record<string, Element> = {};
    const readB = (el: Element | null) => { if (el) for (const c of el.children) bd[c.localName] = c; };
    for (const s of tsc) readB(kid(s.tblPr, 'tblBorders'));
    readB(kid(tblPr, 'tblBorders'));
    const B = (k: string) => bcss(bd[k] || (k === 'left' ? bd.start : k === 'right' ? bd.end : null));
    const tb = document.createElement('table');
    tb.className = 'wtbl';
    const grid = kids(kid(t, 'tblGrid'), 'gridCol').map(g => +(g.getAttribute('w:w') || 0) / TW);
    if (grid.length) {
      const cg = document.createElement('colgroup');
      for (const w of grid) { const c = document.createElement('col'); c.style.width = w + 'px'; cg.append(c); }
      tb.append(cg);
      tb.style.width = grid.reduce((a, b) => a + b, 0) + 'px';
    }
    const jc = wv(kid(tblPr, 'jc'));
    if (jc === 'center') tb.style.margin = '0 auto'; else if (jc === 'right' || jc === 'end') tb.style.marginLeft = 'auto';
    const ti = kid(tblPr, 'tblInd');
    if (ti && jc !== 'center') tb.style.marginLeft = tw(ti.getAttribute('w:w') ?? '0') + 'px';
    const rows = kids(t, 'tr'), open: Record<number, HTMLTableCellElement> = {};
    // 표 스타일 글자 속성: 기본 + 조건부(첫 행 굵게 등). tblLook이 없으면 Word 기본값(04A0: 첫 행·첫 열)
    const look = kid(tblPr, 'tblLook'), lv = parseInt(look?.getAttribute('w:val') ?? '04A0', 16) || 0;
    const lk = (a: string, bit: number) => { const v = look?.getAttribute('w:' + a); return v != null ? v === '1' || v === 'true' : !!(lv & bit); };
    const L = { fr: lk('firstRow', 0x20), lr: lk('lastRow', 0x40), fc: lk('firstColumn', 0x80), lc: lk('lastColumn', 0x100) };
    const condR = (type: string) => tsc.map(st => st.cond[type]).filter((x): x is Element => !!x);
    const baseTR = [...tsc.map(st => st.rPr).filter((x): x is Element => !!x), ...condR('wholeTable')];
    const cellRuns = (ri: number, col: number, last: boolean) => [
      ...baseTR,
      ...(L.fc && col === 0 ? condR('firstCol') : []), ...(L.lc && last ? condR('lastCol') : []),
      ...(L.fr && ri === 0 ? condR('firstRow') : []), ...(L.lr && ri === rows.length - 1 ? condR('lastRow') : []),
    ];
    rows.forEach((r, ri) => {
      const tr = document.createElement('tr'), trh = kid(kid(r, 'trPr'), 'trHeight');
      if (trh) tr.style.height = tw(wv(trh) ?? '0') + 'px';
      let col = +(wv(kid(kid(r, 'trPr'), 'gridBefore')) || 0);
      const cells = kids(r, 'tc');
      cells.forEach(c => {
        const pr = kid(c, 'tcPr'), span = +(wv(kid(pr, 'gridSpan')) || 1), vm = kid(pr, 'vMerge');
        if (vm && wv(vm) !== 'restart' && open[col]) {
          const host = open[col];
          host.rowSpan++;
          if (c.textContent?.trim()) { cellR.push(cellRuns(ri, col, col + span >= (grid.length || cells.length))); block(c, host, false); cellR.pop(); } // 병합된 칸에 글자가 있으면 잃지 않도록 위 칸에 붙임
          if (ri === rows.length - 1) host.style.borderBottom = B('bottom') || '';
          col += span;
          return;
        }
        const td = document.createElement('td');
        if (span > 1) td.colSpan = span;
        const lastCol = col + span >= (grid.length || cells.length), css: string[] = [];
        css.push('border-top:' + (B(ri === 0 ? 'top' : 'insideH') || 'none'));
        css.push('border-bottom:' + (B(ri === rows.length - 1 ? 'bottom' : 'insideH') || 'none'));
        css.push('border-left:' + (B(col === 0 ? 'left' : 'insideV') || 'none'));
        css.push('border-right:' + (B(lastCol ? 'right' : 'insideV') || 'none'));
        const tcb = kid(pr, 'tcBorders');
        if (tcb) for (const b of tcb.children) {
          const side = ({ start: 'left', end: 'right' } as Record<string, string>)[b.localName] || b.localName;
          if (['top', 'bottom', 'left', 'right'].includes(side)) css.push(`border-${side}:${bcss(b)}`);
        }
        const shd = kid(pr, 'shd'), fill = shd && shd.getAttribute('w:fill');
        if (fill && fill !== 'auto') css.push('background:#' + fill);
        const va = wv(kid(pr, 'vAlign'));
        css.push('vertical-align:' + (va === 'center' ? 'middle' : va === 'bottom' ? 'bottom' : 'top'));
        td.style.cssText = css.join(';');
        if (vm) open[col] = td; else delete open[col];
        cellR.push(cellRuns(ri, col, lastCol));
        block(c, td, false);
        cellR.pop();
        tr.append(td);
        col += span;
      });
      tb.append(tr);
    });
    out.append(tb);
  }

  function block(node: Element, out: HTMLElement, top: boolean) {
    for (const c of node.children) {
      const n = c.localName;
      if (n === 'p') {
        if (top && pageBodies.has(out) && c.querySelector('*|lastRenderedPageBreak')) {
          // 단락 첫 글자보다 앞에 있으면 Word가 그 단락에서 새 페이지를 시작한 것
          const all = [...c.getElementsByTagName('*')];
          const lr = all.findIndex(e => e.localName === 'lastRenderedPageBreak'), ft = all.findIndex(e => e.localName === 't' && e.textContent);
          if (lr >= 0 && (ft < 0 || lr < ft)) pageBreakPending = true;
        }
        para(c, out);
        if (top && kid(kid(c, 'pPr'), 'sectPr')) pageBreakPending = true;
      }
      else if (n === 'tbl') { out = takeBreak(out); table(c, out); }
      else if (n === 'AlternateContent') { const ch = kid(c, 'Choice') || c.children[0]; if (ch) block(ch, out, top); }
      else if (PASS_THROUGH.has(n)) block(c, out, top);
      if (top && pageBodies.has(out) && pageBody) out = pageBody;
    }
  }

  /* 용지·머리글·바닥글 */
  const body = kid(doc.documentElement, 'body');
  if (!body) throw new Error('문서 본문을 찾지 못했습니다.');
  const sect = kid(body, 'sectPr'), pgSz = kid(sect, 'pgSz'), pgMar = kid(sect, 'pgMar');
  const attrPx = (el: Element | null, k: string) => { const v = el?.getAttribute('w:' + k); return v == null ? null : tw(v); };
  const pg = { w: attrPx(pgSz, 'w') || 794, h: attrPx(pgSz, 'h') || 1123 };
  const mar = {
    t: attrPx(pgMar, 'top') ?? 96, r: attrPx(pgMar, 'right') ?? 96, b: attrPx(pgMar, 'bottom') ?? 96,
    l: attrPx(pgMar, 'left') ?? 96, h: attrPx(pgMar, 'header') ?? 48, f: attrPx(pgMar, 'footer') ?? 48,
  };
  const rels: Record<string, string> = {};
  const relXml = await read('word/_rels/document.xml.rels');
  if (relXml) for (const r of px(relXml).documentElement.children) rels[r.getAttribute('Id') ?? ''] = r.getAttribute('Target') ?? '';
  async function hf(kind: 'header' | 'footer') {
    const refs = sect ? kids(sect, kind + 'Reference') : [];
    const ref = refs.find(r => r.getAttribute('w:type') === 'default') || refs[0];
    if (!ref) return null;
    const target = rels[ref.getAttributeNS(R_NS, 'id') || ref.getAttribute('r:id') || ''];
    if (!target) return null;
    const x = await read('word/' + target.replace(/^\/?word\//, ''));
    if (!x) return null;
    const d = document.createElement('div');
    block(px(x).documentElement, d, false);
    return d.textContent?.trim() ? d : null;
  }
  const hdr = await hf('header'), ftr = await hf('footer');
  const root = document.createElement('div');
  root.className = 'wdoc';
  root.dataset.pw = String(pg.w);

  function newPage() {
    const pgEl = document.createElement('div');
    pgEl.className = 'wpage';
    pgEl.style.cssText = `width:${pg.w}px;min-height:${pg.h}px;padding:${mar.t}px ${mar.r}px ${mar.b}px ${mar.l}px`;
    const addHf = (src: HTMLElement | null, pos: string, title: string) => {
      if (!src) return;
      const h = src.cloneNode(true) as HTMLElement;
      h.className = 'whf'; h.dataset.tvSkip = '1'; h.title = title;
      h.style.cssText = `${pos};left:${mar.l}px;right:${mar.r}px`;
      pgEl.append(h);
    };
    addHf(hdr, `top:${mar.h}px`, '머리글 (비교 대상 아님)');
    addHf(ftr, `bottom:${mar.f}px`, '바닥글 (비교 대상 아님)');
    const b = document.createElement('div');
    b.className = 'wbody';
    pgEl.append(b);
    root.append(pgEl);
    if (pageBody) info.pages++;
    pageBody = b;
    pageBodies.add(b);
    return b;
  }
  block(body, newPage(), true);
  // 내용 없는 마지막 빈 페이지 제거
  const pages = root.querySelectorAll('.wpage');
  const lastPage = pages[pages.length - 1];
  if (pages.length > 1 && !lastPage.querySelector('.wbody')?.textContent?.trim()) { lastPage.remove(); info.pages--; }
  info.hf = !!(hdr || ftr);
  return { root, info };
}

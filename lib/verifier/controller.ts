/* 검증기 화면 동작. 대조 결과는 수천 개의 span·기록을 직접 칠하고 지우므로 React 상태 대신 DOM을 직접 다룬다. */
import { parseDocx, type DocxInfo } from './docx';
import { collect, normalize, isWs, F_BOLD, F_UNDER, F_COLOR, F_LIGHT, F_SKIP, FMT_NAME, type Side, type NormOpts } from './text';
import { computeDiff } from './diffClient';
import type { DiffResult, Group, GroupType } from './diff';
import { TV_STYLE_TAG } from './frameStyles';
import { saveInputs, loadInputs } from './persist';
import { createFinder } from './find';
import { buildLocator, buildRows, rowLine, toTsv, toCsv, type ReportRow } from './report';

/* ───────────── 타입 ───────────── */
interface Span { s: number; e: number; el: HTMLElement }
interface Painted { spans: Span[]; marks: Map<number, HTMLElement[]> }
interface RunState {
  A: Side; B: Side; D: DiffResult; spA: Span[]; spB: Span[];
  mkA: Map<number, HTMLElement[]>; mkB: Map<number, HTMLElement[]>; items: HTMLElement[]; idoc: Document;
  fg: FmtGroup[]; fItems: HTMLElement[]; rep: ReportRow[];
}
/** 서식 불일치: 글자는 같은데 굵게·밑줄·글자색이 다른 구간 (cp 인덱스, fa/fb는 서식 비트) */
interface FmtGroup { a0: number; a1: number; b0: number; b1: number; fa: number; fb: number }
interface Ev { a: number; b: number; g: number }
interface UnitCheck { gs: Group[]; same: boolean; na: number; nb: number; a: string; b: string }
interface Unit { k0: number; k1: number; a0: number; a1: number; b0: number; b1: number; elsA?: HTMLElement[]; elsB?: HTMLElement[]; c?: UnitCheck }
interface Badge { target: HTMLElement; slot: number; el: HTMLElement }
interface BadgeJob { n: number; ok: boolean; elsA: HTMLElement[]; elsB: HTMLElement[] }
interface Play {
  ev: Ev[]; units: Unit[]; ui: number; k: number; ia: number; ib: number; pa: number; pb: number; eq: number; df: number;
  now: HTMLElement[]; badges: Badge[]; slots: Record<string, number>; inconsistent: boolean; playing: boolean; done: boolean;
  timer: number; rulerB: HTMLElement[] | null;
}

const NM: Record<GroupType, string> = { miss: '누락', add: '추가', chg: '변경' };

/* ───────────── DOM 도우미 ───────────── */
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const input = (id: string) => $<HTMLInputElement>(id);
const area = (id: string) => $<HTMLTextAreaElement>(id);
const btn = (id: string) => $<HTMLButtonElement>(id);
const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
const squash = (s: string) => s.replace(/\s+/g, ' ');
const closestIn = (t: EventTarget | null, sel: string) => (t as Element | null)?.closest?.(sel) as HTMLElement | null ?? null;
const visible = (e: Element) => e.getClientRects().length > 0;

function setStat(id: string, msg: string, cls = '') { const e = $(id); e.textContent = msg; e.className = 'stat ' + cls; }

/* ───────────── 로딩 표시 ─────────────
 * 결과 화면을 덮는 스피너 + 단계 문구 + 경과 시간. 스피너는 transform 애니메이션이라 무거운 계산 중에도 돈다(멈춘 건지 구분). */
let busyT0 = 0, busyTimer = 0;
function busy(msg: string | null) {
  const el = $('busy');
  if (msg == null) { el.classList.add('hidden'); clearInterval(busyTimer); busyTimer = 0; return; }
  $('busyMsg').textContent = msg;
  if (el.classList.contains('hidden')) {
    el.classList.remove('hidden'); busyT0 = performance.now(); $('busySub').textContent = '';
    clearInterval(busyTimer);
    busyTimer = window.setInterval(() => { const s = Math.floor((performance.now() - busyT0) / 1000); $('busySub').textContent = s >= 2 ? `${s}초째 진행 중` : ''; }, 500);
  }
}
const nextPaint = () => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))); // 문구가 그려진 뒤 무거운 작업 시작

/* ───────────── 상태 ───────────── */
const src: { word: HTMLElement | null; wordInfo: DocxInfo | null; wordName: string; htmlName: string; docx: ArrayBuffer | null } = { word: null, wordInfo: null, wordName: '', htmlName: '', docx: null };
/** 새로고침 후 복원할 비교 규칙 */
const OPT_IDS = ['oBr', 'oSp', 'oUni', 'oFmt', 'oNum', 'oHid', 'oIgn', 'oSel', 'oJs'];
function persist() {
  const opts: Record<string, boolean | string> = {};
  for (const id of OPT_IDS) { const el = input(id); opts[id] = el.type === 'checkbox' ? el.checked : el.value; }
  void saveInputs({ docx: src.word ? src.docx : null, wordName: src.wordName, textW: area('textW').value, html: area('textH').value, htmlName: src.htmlName, opts });
}
/** 저장해 둔 입력값을 되살린다. 결과 화면에서 새로고침했다면 같은 대조를 다시 실행해 결과 화면에 머문다. */
async function restore(toResult: boolean) {
  if (toResult) { showView('result', false); setLive('', '', '이전 결과 불러오는 중…', ''); busy('이전 결과 불러오는 중…'); }
  const v = await loadInputs();
  if (v) {
    for (const id of OPT_IDS) { const el = input(id), x = v.opts[id]; if (x == null) continue; if (el.type === 'checkbox') el.checked = !!x; else el.value = String(x); }
    if (v.docx) await loadDocx(v.docx, v.wordName);
    else if (v.textW) { area('textW').value = v.textW; src.word = null; src.wordInfo = null; setStat('statW', '✓ 붙여넣은 텍스트를 원문으로 사용합니다.', 'good'); }
    if (v.html) { area('textH').value = v.html; src.htmlName = v.htmlName; setStat('statH', `✓ ${v.htmlName || '화면'} 불러옴`, 'good'); }
    updateReady();
  }
  if (!toResult) return;
  if (v && (v.docx || v.textW.trim()) && v.html.trim() && await run()) { await skipWithSpinner(); return; } // 다시 보여 줄 때는 재생 없이 바로 결과
  busy(null);
  history.replaceState(null, '', location.pathname + location.search); // 복원할 입력이 없으면 입력 화면으로
  showView('setup', false);
}

/* ───────────── 화면 전환: 입력 ↔ 결과 (브라우저 뒤로 가기 지원) ───────────── */
type View = 'setup' | 'result';
const RESULT_HASH = '#result';
function showView(v: View, push = true) {
  $('viewSetup').classList.toggle('hidden', v !== 'setup');
  $('viewResult').classList.toggle('hidden', v !== 'result');
  document.body.dataset.view = v;
  if (v === 'result' && push && location.hash !== RESULT_HASH) history.pushState({ tv: 'result' }, '', RESULT_HASH);
  if (v === 'setup') { stopPick(); if (P && P.playing) { stopPlayback(); updatePlayBtn(); } }
  window.scrollTo(0, 0);
}
function backToSetup() {
  if (location.hash === RESULT_HASH && history.state?.tv === 'result') history.back(); // popstate에서 전환
  else { if (location.hash === RESULT_HASH) history.replaceState(null, '', location.pathname + location.search); showView('setup'); }
}

function updateReady() { // 두 입력이 모두 채워졌는지 카드와 실행 버튼에 표시
  const w = !!src.word || !!area('textW').value.trim(), h = !!area('textH').value.trim();
  $('cardW').classList.toggle('ready', w);
  $('cardH').classList.toggle('ready', h);
  const b = btn('btnRun');
  b.classList.toggle('dim', !(w && h));
  b.title = w && h ? '' : !w && !h ? 'Word 원문과 약관 화면을 넣어 주세요' : !w ? 'Word 원문을 넣어 주세요' : '약관 화면을 넣어 주세요';
  if (w && h) $('setupErr').textContent = '';
}
let R: RunState | null = null;
let P: Play | null = null;
let curG = -1;
let forceReload = false;
let finders: { refresh(): void }[] = [];
let runSeq = 0;
const frame = { src: '', js: false, loaded: new WeakSet<Document>() };
let picker: { doc: Document; over: (e: Event) => void; click: (e: Event) => void } | null = null;

/* ───────────── 칠하기 ───────────── */
function findSpan(spans: Span[], c: number) {
  let lo = 0, hi = spans.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (spans[m].s <= c) lo = m; else hi = m - 1; }
  return spans[lo];
}

function paint(S: Side, grp: Int32Array, groups: Group[], side: 'A' | 'B', root: HTMLElement, doc: Document, cuts: number[] = []): Painted {
  const { raw, segs, cp, ri, rl } = S, n = cp.length;
  const mark = new Int32Array(raw.length), rawCp = new Int32Array(raw.length).fill(-1), cut = new Uint8Array(raw.length + 1);
  for (let k = 0; k < n; k++) { const v = grp[k] >= 0 ? 3 + grp[k] : 1; for (let q = 0; q < rl[k]; q++) mark[ri[k] + q] = v; rawCp[ri[k]] = k; }
  for (const [at, len] of S.ign) for (let q = 0; q < len; q++) mark[at + q] = 2;
  const empties: [number, number][] = [];
  groups.forEach((g, gi) => {
    const s = side === 'A' ? g.a0 : g.b0, e = side === 'A' ? g.a1 : g.b1;
    if (s === e) { empties.push([gi, s]); if (s < n) cut[ri[s]] = 1; }
  });
  for (const t of S.tok) if (t < n) cut[ri[t]] = 1; // 단어 단위로 쪼개 실시간 표시
  for (const c of cuts) if (c < n) cut[ri[c]] = 1; // 서식 불일치 구간 경계
  const spans: Span[] = [], marks = new Map<number, HTMLElement[]>();
  for (const seg of segs) {
    const t = seg.node.nodeValue ?? '', frag = doc.createDocumentFragment();
    let i = 0;
    while (i < seg.len) {
      const m = mark[seg.start + i];
      let j = i + 1;
      while (j < seg.len && mark[seg.start + j] === m && !cut[seg.start + j]) j++;
      const txt = t.slice(i, j);
      if (m === 0) frag.append(doc.createTextNode(txt));
      else {
        const sp = doc.createElement('span');
        sp.className = m === 1 ? '__tv-ok __tv-p' : m === 2 ? '__tv-ig' : '__tv-df __tv-p';
        sp.textContent = txt;
        if (m !== 2) {
          let f = -1, l = -1;
          for (let q = i; q < j; q++) { const c = rawCp[seg.start + q]; if (c >= 0) { if (f < 0) f = c; l = c; } }
          sp.dataset.n = String(f);
          spans.push({ s: f, e: l + 1, el: sp });
          if (m >= 3) sp.dataset.g = String(m - 3);
        }
        frag.append(sp);
      }
      i = j;
    }
    seg.node.replaceWith(frag);
  }
  for (const [gi, c] of empties) {
    const g = groups[gi], mk = doc.createElement('span');
    mk.className = '__tv-mk __tv-p'; mk.dataset.g = String(gi);
    const label = (t = '') => t.trim() ? t : '띄어쓰기'; // 공백만 빠지거나 더해진 경우 빈 표시 대신 이름으로
    mk.dataset.label = side === 'B' ? '누락: ' + label(g.textA) : '화면에만 있음: ' + label(g.textB); // 글자로 넣지 않아 문장 모양이 그대로
    mk.title = side === 'B' ? 'Word 원문에는 있으나 화면에 없는 내용:\n' + g.textA : '화면에는 있으나 Word 원문에 없는 내용:\n' + g.textB;
    if (c > 0 && spans.length) findSpan(spans, c - 1).el.after(mk); else if (spans.length) spans[0].el.before(mk); else root.prepend(mk);
    const arr = marks.get(gi);
    if (arr) arr.push(mk); else marks.set(gi, [mk]);
  }
  return { spans, marks };
}

/* ───────────── 서식 비교 ───────────── */
const F_MASK = F_BOLD | F_UNDER | F_COLOR | F_LIGHT;
function fmtArr(S: Side) { // raw 위치별 서식 비트
  const a = new Uint8Array(S.raw.length);
  for (const sg of S.segs) a.fill(S.fmt.get(sg.start) ?? 0, sg.start, sg.start + sg.len);
  return a;
}
/** 글자가 일치한 자리끼리 서식을 비교해, 같은 차이가 이어지는 구간을 한 건으로 묶는다. 띄어쓰기는 비교하지 않는다. */
function fmtGroups(A: Side, B: Side, D: DiffResult): FmtGroup[] {
  const fa = fmtArr(A), fb = fmtArr(B), out: FmtGroup[] = [];
  let cur: FmtGroup | null = null;
  for (let k = 0; k < A.cp.length; k++) {
    const j = D.a2b[k];
    if (j < 0) { cur = null; continue; }
    if (A.cp[k] === ' ') continue;
    const x = fa[A.ri[k]], y = fb[B.ri[j]];
    if ((x | y) & F_SKIP) { cur = null; continue; }
    const a = x & F_MASK, b = y & F_MASK;
    if (a === b) { cur = null; continue; }
    if (cur && cur.fa === a && cur.fb === b) { cur.a1 = k + 1; cur.b1 = j + 1; }
    else { cur = { a0: k, a1: k + 1, b0: j, b1: j + 1, fa: a, fb: b }; out.push(cur); }
  }
  return out;
}
/** 예: "굵게·밑줄이 화면에 없음", "화면에만 색 글자" */
function fmtLabel(g: FmtGroup) {
  const miss = FMT_NAME.filter(([b]) => g.fa & b && !(g.fb & b)).map(([, n]) => n);
  const add = FMT_NAME.filter(([b]) => g.fb & b && !(g.fa & b)).map(([, n]) => n);
  return [miss.length ? `화면에 ${miss.join('·')} 빠짐` : '', add.length ? `화면에만 ${add.join('·')}` : ''].filter(Boolean).join(' · ');
}
function markFmt(spans: Span[], gs: FmtGroup[], side: 'a' | 'b') {
  gs.forEach((g, fi) => {
    const s0 = side === 'a' ? g.a0 : g.b0, s1 = side === 'a' ? g.a1 : g.b1;
    if (!spans.length) return;
    let i = spans.indexOf(findSpan(spans, s0));
    for (; i < spans.length && spans[i].s < s1; i++) if (spans[i].e > s0) { spans[i].el.classList.add('__tv-fmt'); spans[i].el.dataset.f = String(fi); }
  });
}
function goFmt(fi: number) {
  if (!R || !R.fg[fi]) return;
  if (P && P.playing) { P.playing = false; clearTimeout(P.timer); updatePlayBtn(); }
  for (const root of [$('paneA'), R.idoc.body]) {
    root.querySelectorAll('.__tv-cur').forEach(e => e.classList.remove('__tv-cur'));
    const els = root.querySelectorAll('[data-f="' + fi + '"]');
    els.forEach(e => e.classList.add('__tv-cur'));
    els[0]?.scrollIntoView({ block: 'center' });
  }
  holdSync();
  R.fItems.forEach((e, i) => e.classList.toggle('cur', i === fi));
  R.fItems[fi]?.scrollIntoView({ block: 'nearest' });
}

/* ───────────── 입력 ───────────── */
async function loadDocx(buf: ArrayBuffer, name?: string) {
  setStat('statW', `${name || 'docx'} 읽는 중…`, 'busy');
  try {
    const { root, info } = await parseDocx(buf);
    src.word = root; src.wordInfo = info; src.wordName = name || 'docx'; src.docx = buf; area('textW').value = '';
    setStat('statW', `✓ ${name || 'docx'} — 문단 ${info.paras}개, 표 ${info.tables}개 추출`, 'good');
  } catch (e) {
    src.word = null; src.wordInfo = null;
    setStat('statW', '✗ ' + (e as Error).message, 'err');
  }
  updateReady();
}

function bindDrop(dropId: string, fileId: string, onFile: (f: File) => void) {
  const d = $(dropId), f = input(fileId);
  d.onclick = () => f.click();
  f.onchange = () => { if (f.files?.[0]) onFile(f.files[0]); f.value = ''; };
  d.ondragover = e => { e.preventDefault(); d.classList.add('on'); };
  d.ondragleave = () => d.classList.remove('on');
  d.ondrop = e => { e.preventDefault(); d.classList.remove('on'); const file = e.dataTransfer?.files[0]; if (file) onFile(file); };
}

function buildWord(container: HTMLElement) {
  container.textContent = '';
  if (src.word) {
    container.append(src.word.cloneNode(true));
    if (!input('oNum').checked) container.querySelectorAll('.autonum,.autogap').forEach(e => e.remove());
    return true;
  }
  const t = area('textW').value;
  if (!t.trim()) return false;
  const d = document.createElement('div'); d.className = 'wdoc'; d.dataset.pw = '794';
  const pg = document.createElement('div'); pg.className = 'wpage'; pg.style.cssText = 'width:794px;min-height:1123px;padding:96px';
  const b = document.createElement('div'); b.className = 'wbody';
  for (const line of t.split(/\r?\n/)) { const p = document.createElement('p'); p.textContent = line; b.append(p); }
  pg.append(b); d.append(pg); container.append(d);
  return true;
}

function wrapHtml(h: string) {
  if (/<html[\s>]/i.test(h)) return /<\/head>/i.test(h) ? h.replace(/<\/head>/i, TV_STYLE_TAG + '</head>') : TV_STYLE_TAG + h;
  return '<!doctype html><html><head><meta charset="utf-8"><style>body{font:14px/1.6 -apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;padding:16px;color:#222}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:6px 8px}</style>' + TV_STYLE_TAG + '</head><body>' + h + '</body></html>';
}

/* ───────────── 화면의 CSS 글자(목록 번호·::before/::after)를 비교 대상으로 ─────────────
 * <ol>의 "1." "①", ::before로 붙인 "※" 같은 글자는 DOM 글자가 아니라 비교에서 빠진다.
 * 대조 직전에 같은 글자를 실제 span(.__tv-pseudo)으로 넣고 원래 CSS 표시는 꺼서, 화면 모양은 거의 그대로 두고 비교에 포함한다. */
const KO_GA = '가나다라마바사아자차카타파하', KO_CH = 'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ';
const alphaN = (n: number) => { let s = ''; while (n > 0) { n--; s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26); } return s; };
const romanN = (n: number) => { let s = ''; for (const [v, r] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']] as [number, string][]) while (n >= v) { s += r; n -= v; } return s; };
const unesc = (s: string) => s.replace(/\\([0-9a-fA-F]{1,6})\s?|\\(.)/g, (_x, h: string, ch: string) => h ? String.fromCodePoint(parseInt(h, 16)) : ch);
/** 번호 모양 → 글자. 모르는 모양(@counter-style 등)은 null */
function fmtCounter(n: number, style: string): string | null {
  switch (style) {
    case 'decimal': return String(n);
    case 'decimal-leading-zero': return String(n).padStart(2, '0');
    case 'lower-alpha': case 'lower-latin': return alphaN(n).toLowerCase();
    case 'upper-alpha': case 'upper-latin': return alphaN(n);
    case 'lower-roman': return romanN(n).toLowerCase();
    case 'upper-roman': return romanN(n);
    case 'hangul': case 'korean-hangul-formal': return style === 'hangul' ? KO_GA[(n - 1) % 14] : null;
    case 'hangul-consonant': return KO_CH[(n - 1) % 14];
    case 'disc': return '•'; case 'circle': return '◦'; case 'square': return '▪';
    case 'none': return '';
    default: return null;
  }
}
type Counters = Map<string, { scope: Element | null; v: number }[]>;
/** CSS content 값을 글자로: 문자열, counter(), counters()만 해석. attr()·이미지 등이 섞이면 null */
function cssContent(c: string, ctr?: Counters): string | null {
  if (!c || c === 'none' || c === 'normal') return null;
  let out = '', rest = c.trim();
  while (rest) {
    let m = rest.match(/^("((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)')\s*/);
    if (m) { out += unesc(m[2] ?? m[3] ?? ''); rest = rest.slice(m[0].length); continue; }
    m = rest.match(/^counter\(\s*([-\w]+)\s*(?:,\s*([-\w]+)\s*)?\)\s*/);
    if (m && ctr) {
      const st = ctr.get(m[1]), t = fmtCounter(st?.length ? st[st.length - 1].v : 0, m[2] || 'decimal');
      if (t == null) return null;
      out += t; rest = rest.slice(m[0].length); continue;
    }
    m = rest.match(/^counters\(\s*([-\w]+)\s*,\s*"((?:[^"\\]|\\.)*)"\s*(?:,\s*([-\w]+)\s*)?\)\s*/);
    if (m && ctr) {
      const parts = (ctr.get(m[1]) ?? [{ scope: null, v: 0 }]).map(x => fmtCounter(x.v, m![3] || 'decimal'));
      if (parts.some(x => x == null)) return null;
      out += parts.join(unesc(m[2])); rest = rest.slice(m[0].length); continue;
    }
    return null;
  }
  return out;
}
const cssStr = (c: string) => cssContent(c);
/** "c 1 d" 같은 counter-* 값 → [이름, 값][] */
function counterList(v: string, def: number): [string, number][] {
  if (!v || v === 'none') return [];
  const out: [string, number][] = [], tk = v.trim().split(/\s+/);
  for (let i = 0; i < tk.length; i++) {
    if (/^-?\d+$/.test(tk[i])) continue;
    const nx = tk[i + 1];
    out.push([tk[i], nx != null && /^-?\d+$/.test(nx) ? +nx : def]);
  }
  return out;
}
function applyCounters(ctr: Counters, cs: CSSStyleDeclaration, scope: Element | null) {
  for (const [n, v] of counterList(cs.counterReset, 0)) { if (n === 'list-item') continue; const st = ctr.get(n) ?? []; st.push({ scope, v }); ctr.set(n, st); }
  const top = (n: string) => { let st = ctr.get(n); if (!st?.length) { st = [{ scope: null, v: 0 }]; ctr.set(n, st); } return st[st.length - 1]; };
  for (const [n, v] of counterList(cs.counterSet, 0)) if (n !== 'list-item') top(n).v = v;
  for (const [n, v] of counterList(cs.counterIncrement, 1)) if (n !== 'list-item') top(n).v += v;
}
function listOrdinal(li: Element) {
  const par = li.parentElement, ol = par?.tagName === 'OL', rev = ol && par!.hasAttribute('reversed');
  const items = par ? [...par.children].filter(c => c.tagName === 'LI') : [li];
  const step = rev ? -1 : 1, start = ol && par!.hasAttribute('start') ? parseInt(par!.getAttribute('start')!) : rev ? items.length : 1;
  let cur = start - step;
  for (const it of items) { const v = it.getAttribute('value'); cur = v != null && !isNaN(parseInt(v)) ? parseInt(v) : cur + step; if (it === li) return cur; }
  return start;
}
function markerText(li: Element, type: string) {
  const s = cssStr(type); if (s != null) return s; // list-style-type: "※ "
  const t = fmtCounter(listOrdinal(li), type);
  return t == null || t === '' ? null : /^(disc|circle|square)$/.test(type) ? t : t + '.';
}
function pseudoSpan(doc: Document, text: string, pcs: CSSStyleDeclaration) {
  const sp = doc.createElement('span');
  sp.className = '__tv-pseudo'; sp.textContent = text;
  sp.style.cssText = `font-weight:${pcs.fontWeight};color:${pcs.color};text-decoration:${pcs.textDecoration};font-style:${pcs.fontStyle}` + (/^(block|flex|grid|list-item|table)/.test(pcs.display) ? ';display:block' : '');
  return sp;
}
/** 반환: [포함한 개수, 해석 못 한 개수] */
function materializePseudo(root: HTMLElement, win: Window): [number, number] {
  const doc = root.ownerDocument, ctr: Counters = new Map();
  let added = 0, skipped = 0;
  // 카운터는 문서 처음부터 세어야 맞으므로 전체를 훑고, 글자는 비교 범위 안에만 넣는다
  for (const el of doc.body.querySelectorAll<HTMLElement>('*')) {
    if (el.closest('script,style,template,noscript,head') || !el.getClientRects().length) continue;
    const cs = win.getComputedStyle(el), inRoot = root.contains(el), adds: [HTMLElement, 'pre' | 'app'][] = [];
    for (const st of ctr.values()) while (st.length && st[st.length - 1].scope && !st[st.length - 1].scope!.contains(el)) st.pop();
    applyCounters(ctr, cs, el.parentElement);
    { // 목록의 기본 카운터 list-item
      let st = ctr.get('list-item');
      if (/^(OL|UL|MENU)$/.test(el.tagName)) { if (!st) ctr.set('list-item', st = []); st.push({ scope: el, v: 0 }); }
      else if (cs.display === 'list-item') { if (!st?.length) ctr.set('list-item', st = [{ scope: null, v: 0 }]); st[st.length - 1].v = listOrdinal(el); }
    }
    if (inRoot && cs.display === 'list-item' && cs.listStyleType !== 'none' && !cs.listStyleType.startsWith('disclosure') && cs.listStyleImage === 'none') {
      const mcs = win.getComputedStyle(el, '::marker'), custom = cssContent(mcs.content, ctr);
      const t = custom ?? (mcs.content === 'none' ? null : markerText(el, cs.listStyleType));
      if (t) { adds.push([pseudoSpan(doc, t.trim(), mcs), 'pre']); el.classList.add('__tv-nolst'); } else if (mcs.content !== 'none') skipped++;
    }
    for (const [pe, cls, pos] of [['::before', '__tv-nob', 'pre'], ['::after', '__tv-noa', 'app']] as const) {
      const pcs = win.getComputedStyle(el, pe), c = pcs.content;
      if (!c || c === 'none' || c === 'normal' || pcs.display === 'none') continue;
      applyCounters(ctr, pcs, el);
      if (!inRoot) continue;
      const t = cssContent(c, ctr);
      if (t == null) { if (!/^url\(/.test(c)) skipped++; continue; }
      if (!t.trim()) continue; // 빈 문자열(아이콘·장식용)은 무시
      adds.push([pseudoSpan(doc, t, pcs), pos]); el.classList.add(cls);
    }
    // 앞쪽: 목록 번호 → ::before 순서
    const pre = adds.filter(a => a[1] === 'pre').map(a => a[0]);
    if (pre.length) el.prepend(...pre);
    for (const [sp, pos] of adds) if (pos === 'app') el.append(sp);
    added += adds.length;
  }
  return [added, skipped];
}

function unpaint(doc: Document) { // 이전 대조 표시를 걷어내 원래 화면 DOM으로 되돌림
  doc.querySelectorAll('.__tv-mk,.tvruler,.tvbadge,.__tv-pseudo').forEach(e => e.remove());
  doc.querySelectorAll('.__tv-nob,.__tv-noa,.__tv-nolst').forEach(e => e.classList.remove('__tv-nob', '__tv-noa', '__tv-nolst'));
  doc.querySelectorAll('.__tv-ok,.__tv-df,.__tv-ig').forEach(e => e.replaceWith(...e.childNodes));
  doc.querySelectorAll('.__tv-root,.__tv-hov,.__tv-cur,.__tv-fl,.__tv-now').forEach(e => e.classList.remove('__tv-root', '__tv-hov', '__tv-cur', '__tv-fl', '__tv-now'));
  doc.body?.normalize();
}

function settle(doc: Document, quiet = 700, max = 6000) { // 스크립트가 화면을 다 그릴 때까지 대기
  return new Promise<void>(res => {
    let t = window.setTimeout(done, quiet);
    const hard = window.setTimeout(done, max);
    const mo = new MutationObserver(() => { clearTimeout(t); t = window.setTimeout(done, quiet); });
    try { mo.observe(doc.documentElement, { subtree: true, childList: true, characterData: true }); } catch { /* 문서가 이미 사라짐 */ }
    function done() { mo.disconnect(); clearTimeout(t); clearTimeout(hard); res(); }
  });
}

function stopPlayback() { if (P) { clearTimeout(P.timer); P.playing = false; } }

/* iframe 문서마다 한 번만 거는 이벤트 */
function hookFrame(idoc: Document) {
  idoc.addEventListener('click', e => { if (closestIn(e.target, 'a,button,input,select,label,form')) e.preventDefault(); }, true); // 링크·폼으로 화면이 다른 페이지로 넘어가지 않도록
  idoc.addEventListener('submit', e => e.preventDefault(), true);
  idoc.addEventListener('scroll', () => { requestAnimationFrame(placeRulerB); onPaneScroll('B'); }, true);
  idoc.defaultView?.addEventListener('resize', () => requestAnimationFrame(placeRulerB));
  idoc.addEventListener('click', e => { // 화면 글자를 누르면 Word 쪽 같은 위치로
    if (!R || R.idoc !== idoc || picker) return;
    const sp = closestIn(e.target, '[data-g],[data-n]');
    if (!sp) return;
    if (sp.dataset.g != null) return go(+sp.dataset.g);
    if (sp.dataset.f != null) return goFmt(+sp.dataset.f);
    const t = R.D.b2a[+sp.dataset.n!];
    if (t >= 0 && R.spA.length) flash(findSpan(R.spA, t).el);
  });
}

/* ───────────── 실행 ───────────── */
/** 대조 실행. 끝나거나 중단되면(더 새 실행이 없을 때) 로딩 표시를 걷는다. */
async function run(): Promise<RunState | null> {
  const p = runCore(), mine = runSeq;
  try { return await p; } finally { if (mine === runSeq) busy(null); }
}
async function runCore(): Promise<RunState | null> {
  const seq = ++runSeq;
  stopPick();
  stopPlayback();
  const warn = $('warn');
  warn.textContent = '';
  $('warnCnt').textContent = '';
  const html = area('textH').value;
  const paneA = $('paneA');
  const noW = !src.word && !area('textW').value.trim(), noH = !html.trim();
  if (noW || noH) {
    if (noW) setStat('statW', '✗ Word 원문을 넣어 주세요.', 'err');
    if (noH) setStat('statH', '✗ 약관 화면(URL·HTML)을 넣어 주세요.', 'err');
    $('setupErr').textContent = noW && noH ? 'Word 원문과 약관 화면을 먼저 넣어 주세요.' : noW ? 'Word 원문을 먼저 넣어 주세요.' : '약관 화면을 먼저 넣어 주세요.';
    showView('setup', false);
    return null;
  }
  buildWord(paneA);
  persist();
  $('setupErr').textContent = '';
  R = null;
  showView('result');
  $('resSrc').innerHTML = `<span><em>원문</em>${esc(src.word ? src.wordName : '붙여넣은 텍스트')}</span><span><em>화면</em>${esc(src.htmlName || '붙여넣은 HTML')}</span>`;
  fitWord();
  const fr = $<HTMLIFrameElement>('paneB'), js = input('oJs').checked;
  let idoc = fr.contentDocument;
  const reuse = !forceReload && frame.src === html && frame.js === js && !!idoc?.body && frame.loaded.has(idoc);
  forceReload = false;
  if (reuse && idoc) unpaint(idoc); // 화면은 그대로 두고 (팝업을 열어둔 상태 등 유지) 다시 대조
  else {
    P = null;
    fr.setAttribute('sandbox', js ? 'allow-same-origin allow-scripts allow-forms allow-modals allow-popups' : 'allow-same-origin');
    setLive('', '', js ? '화면 불러오는 중… (스크립트 실행 대기)' : '화면 불러오는 중…', '');
    busy('화면 불러오는 중…');
    await new Promise(res => { fr.onload = res; fr.srcdoc = wrapHtml(html); });
    idoc = fr.contentDocument;
    if (!idoc || seq !== runSeq) return null;
    frame.src = html; frame.js = js;
    if (js) { busy('화면 스크립트가 그리기를 마칠 때까지 기다리는 중…'); await settle(idoc); }
    if (seq !== runSeq) return null;
    frame.loaded.add(idoc);
    if (!idoc.getElementById('tvcss')) idoc.head.insertAdjacentHTML('beforeend', TV_STYLE_TAG);
    hookFrame(idoc);
  }
  applyMarks();
  const iwin = fr.contentWindow!;
  const o: NormOpts = { ignoreSpace: input('oSp').checked, ignoreBreak: input('oBr').checked, unify: input('oUni').checked, ign: new Set([...input('oIgn').value].filter(c => !isWs(c.codePointAt(0)!))) };
  const sel = input('oSel').value.trim();
  $('rangeLbl').textContent = sel || '화면 전체';
  $('rangeLbl').title = sel;
  btn('btnClearSel').classList.toggle('hidden', !sel);
  let broot: HTMLElement = idoc.body, selMissing = false;
  if (sel) {
    let found: HTMLElement | null = null;
    try { found = idoc.querySelector<HTMLElement>(sel); } catch { found = null; }
    if (found) { broot = found; broot.classList.add('__tv-root'); }
    else { // 팝업 안 약관처럼 스크립트로 그려지는 영역은 다시 불러오면 없을 수 있다 → 화면 전체로 대조하고 알린다
      selMissing = true;
      $('rangeLbl').textContent = '화면 전체 (지정 범위 없음)';
    }
  }
  const [pseudoN, pseudoSkip] = materializePseudo(broot, iwin);
  const B = collect(broot, iwin, input('oHid').checked), SB: Side = { ...B, ...normalize(B.raw, o, B.brk) };
  let A = collect(paneA, window, false), SA: Side = { ...A, ...normalize(A.raw, o, A.brk) };
  setLive('', '', `비교 중… (Word ${SA.cp.length.toLocaleString()}자 · 화면 ${SB.cp.length.toLocaleString()}자)`, '');
  busy(`비교하는 중… (Word ${SA.cp.length.toLocaleString()}자 · 화면 ${SB.cp.length.toLocaleString()}자)`);
  let D = await computeDiff(SA, SB); // Web Worker — 긴 문서에서도 화면이 멈추지 않음
  if (seq !== runSeq) return null;
  // Word 자동번호 뒤는 탭(칸 맞춤)이라 띄어쓰기 유무가 정해져 있지 않다 → 화면이 번호 뒤를 띄어 썼으면 Word 쪽도 띄어쓰기로 보고 다시 대조
  const gapAt = new Map<number, Text>(); // 번호 바로 뒤 글자의 cp 번호 → 탭 자리 글자 노드
  for (const sg of SA.segs) if (sg.node.parentElement?.classList.contains('autogap')) {
    let lo = 0, hi = SA.cp.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (SA.ri[m] > sg.start) hi = m; else lo = m + 1; }
    gapAt.set(lo, sg.node);
  }
  let gapFix = 0;
  for (const g of D.groups) {
    const nd = g.a0 === g.a1 && g.b1 > g.b0 ? gapAt.get(g.a0) : undefined;
    if (nd && SB.cp.slice(g.b0, g.b1).every(c => c === ' ')) { nd.nodeValue = ' '; gapFix++; }
  }
  if (gapFix) {
    A = collect(paneA, window, false); SA = { ...A, ...normalize(A.raw, o, A.brk) };
    D = await computeDiff(SA, SB);
    if (seq !== runSeq) return null;
  }

  const txt = (S: Side, s: number, e: number) => s === e ? '' : squash(S.raw.slice(S.ri[s], S.ri[e - 1] + S.rl[e - 1]));
  const ctx = (S: Side, s: number, e: number) => {
    const rs = s < e ? S.ri[s] : (s > 0 ? S.ri[s - 1] + S.rl[s - 1] : 0), re = s < e ? S.ri[e - 1] + S.rl[e - 1] : rs;
    return esc(squash(S.raw.slice(Math.max(0, rs - 14), rs))) + (s < e ? '<mark>' + esc(squash(S.raw.slice(rs, re))) + '</mark>' : '<mark>∅</mark>') + esc(squash(S.raw.slice(re, re + 14)));
  };
  D.groups.forEach(g => { g.textA = txt(SA, g.a0, g.a1); g.textB = txt(SB, g.b0, g.b1); g.type = g.a1 > g.a0 && g.b1 > g.b0 ? 'chg' : g.a1 > g.a0 ? 'miss' : 'add'; });
  busy('결과 표시하는 중…'); await nextPaint();
  if (seq !== runSeq) return null;
  const fmtOn = input('oFmt').checked && !!src.word; // 붙여넣은 텍스트에는 서식 정보가 없음
  const fg = fmtOn ? fmtGroups(SA, SB, D) : [];
  const rep = buildRows(SA, SB, D.groups, fg, buildLocator(paneA, SA)); // 칠하기 전에 (Word 글자 노드가 그대로일 때)
  const pA = paint(SA, D.ga, D.groups, 'A', paneA, document, fg.flatMap(g => [g.a0, g.a1])),
    pB = paint(SB, D.gb, D.groups, 'B', broot, idoc, fg.flatMap(g => [g.b0, g.b1]));
  markFmt(pA.spans, fg, 'a'); markFmt(pB.spans, fg, 'b');
  for (const f of finders) f.refresh(); // 글자 노드가 새로 만들어졌으니 검색도 다시
  if (sel) broot.scrollIntoView({ block: 'start' });

  // 요약 (최종 판정은 재생이 끝난 뒤 finish()에서)
  $('sA').textContent = SA.cp.length.toLocaleString();
  $('sB').textContent = SB.cp.length.toLocaleString();
  setCheck(D.selfCheck);

  // 불일치 목록 (발견되는 순간 하나씩 나타남)
  const list = $('list');
  list.textContent = ''; $('listCnt').textContent = '';
  const frag = document.createDocumentFragment(), items: HTMLElement[] = [];
  D.groups.forEach((g, gi) => {
    const it = document.createElement('div');
    it.className = 'it hidden'; it.dataset.g = String(gi);
    it.innerHTML = `<div class="hd">#${gi + 1} <span class="bd ${g.type}">${NM[g.type!]}</span></div><div class="row"><em>Word</em>${ctx(SA, g.a0, g.a1)}</div><div class="row"><em>화면</em>${ctx(SB, g.b0, g.b1)}</div>`;
    it.onclick = () => go(gi);
    frag.append(it); items.push(it);
  });
  list.append(frag);

  // 서식 불일치 목록
  const fl = $('fmtList'), fItems: HTMLElement[] = [], ffrag = document.createDocumentFragment();
  fl.textContent = '';
  const fctx = (S: Side, s: number, e: number) => esc(squash(S.raw.slice(Math.max(0, S.ri[s] - 10), S.ri[s]))) + '<mark>' + esc(txt(S, s, e)) + '</mark>' + esc(squash(S.raw.slice(S.ri[e - 1] + S.rl[e - 1], S.ri[e - 1] + S.rl[e - 1] + 10)));
  fg.forEach((g, fi) => {
    const it = document.createElement('div');
    it.className = 'it';
    it.innerHTML = `<div class="hd">#${fi + 1} <span class="bd chg">${esc(fmtLabel(g))}</span></div><div class="row"><em>Word</em>${fctx(SA, g.a0, g.a1)}</div><div class="row"><em>화면</em>${fctx(SB, g.b0, g.b1)}</div>`;
    it.onclick = () => goFmt(fi);
    ffrag.append(it); fItems.push(it);
  });
  fl.append(ffrag);
  if (!fg.length) fl.innerHTML = `<div class="none">${fmtOn ? '서식 차이 없음' : !src.word ? 'Word 원문을 텍스트로 붙여넣어 서식을 비교할 수 없어요 (.docx 파일로 넣어 주세요)' : '서식 비교가 꺼져 있어요'}<br><span style="font-weight:400;color:var(--sub)">굵게 · 밑줄 · 글자색(색 글자 / 연한 회색)을 비교합니다.</span></div>`;
  $('fmtCnt').textContent = fg.length ? String(fg.length) : '';
  $('sFmt').textContent = fg.length.toLocaleString();
  $('sFmt').parentElement!.classList.toggle('on', fg.length > 0);
  R = { A: SA, B: SB, D, spA: pA.spans, spB: pB.spans, mkA: pA.marks, mkB: pB.marks, items, idoc, fg, fItems, rep };
  curG = -1;

  // 경고
  const W: string[] = [], inf = src.wordInfo, ig = SA.ign.length + SB.ign.length;
  if (!SA.cp.length) W.push('Word 원문에서 비교할 글자를 찾지 못했습니다.');
  if (!SB.cp.length) W.push('화면(HTML)에서 비교할 글자를 찾지 못했습니다. 숨김 요소 제외 옵션을 확인해 보세요.');
  if (inf && src.word) {
    if (inf.autonum && input('oNum').checked) W.push(`자동번호 ${inf.autonum}개(파란 글자)는 docx에 글자로 저장돼 있지 않아 번호 정의로 재현한 값입니다. 번호 부분의 불일치는 Word 화면과 직접 대조해 주세요.`);
    if (inf.unsupported.size) W.push(`재현하지 못한 번호 서식이 있습니다: ${[...inf.unsupported].join(', ')} — 해당 번호는 숫자로 대체되었습니다.`);
    if (inf.syms) W.push(`기호 글꼴 문자(삽입 > 기호) ${inf.syms}개는 글자를 확정할 수 없어 � 로 표시했습니다.`);
    if (inf.footnotes) W.push(`각주 ${inf.footnotes}개는 비교 대상에 포함되지 않습니다.`);
    W.push('머리글·바닥글은 비교하지 않습니다. 변경 내용 추적으로 삭제된 글자는 제외하고 삽입된 글자는 포함합니다.');
  }
  if (selMissing) W.push(`비교 범위 "${sel}"에 해당하는 요소를 화면에서 찾지 못해 화면 전체로 대조했습니다. 팝업 안의 약관이라면 팝업을 연 뒤 🎯 범위 클릭으로 다시 지정해 주세요.`);
  if (pseudoN) W.push(`화면의 목록 번호·CSS로 붙인 글자 ${pseudoN}개(예: <ol>의 "1.", ::before의 "※")를 글자로 포함해 비교했습니다.`);
  if (pseudoSkip) W.push(`화면의 CSS 글자 ${pseudoSkip}개는 글자를 확정할 수 없어(사용자 정의 번호 모양 등) 비교에서 빠졌습니다. 번호가 다르게 보이면 직접 확인해 주세요.`);
  if (ig) W.push(`"무시할 문자" 규칙으로 ${ig}자를 비교에서 제외했습니다(회색 표시).`);
  warn.innerHTML = W.map(w => '<div>• ' + esc(w) + '</div>').join('');
  $('warnCnt').textContent = W.length ? String(W.length) : '';

  paneA.scrollTop = 0;
  startPlay();
  return R;
}

function setCheck(ok: boolean) { const e = $('sChk'); e.textContent = ok ? '자체 검증 통과' : '자체 검증 실패'; e.className = ok ? '' : 'chk-bad'; }

/* ───────────── 실시간 재생: 문장 단위, 양쪽 동기 스크롤 + ✓/✗ 표시 ───────────── */
const rp = (S: Side, k: number) => k < S.cp.length ? S.ri[k] : S.raw.length;
const rawSl = (S: Side, s: number, e: number) => s >= e ? '' : S.raw.slice(rp(S, s), e < S.cp.length ? S.ri[e] : S.raw.length);

function fitWord() {
  const pa = $('paneA'), d = pa.querySelector<HTMLElement>('.wdoc');
  if (!d) return;
  const z = $<HTMLSelectElement>('wzoom').value, w = pa.clientWidth;
  if (z !== 'fit') d.style.setProperty('zoom', z);
  else if (w > 100) d.style.setProperty('zoom', Math.min(1, (w - 28) / (+(d.dataset.pw ?? 0) || 794)).toFixed(4));
}

function buildEvents(A: Side, D: DiffResult): Ev[] { // Word 순서: 일치 구간은 단어 단위, 불일치는 건 단위
  const ev: Ev[] = [], ts = new Uint8Array(A.cp.length + 1);
  for (const t of A.tok) ts[t] = 1;
  let i = 0, j = 0;
  const eqRun = (end: number) => { while (i < end) { let k = i + 1; while (k < end && !ts[k]) k++; j += k - i; i = k; ev.push({ a: i, b: j, g: -1 }); } };
  D.groups.forEach((g, gi) => { eqRun(g.a0); i = g.a1; j = g.b1; ev.push({ a: i, b: j, g: gi }); });
  eqRun(A.cp.length);
  return ev;
}

// 문장 경계: Word에서 단락·표 칸이 바뀌는 곳, 또는 . ? ! 뒤에 공백이 오는 곳 (숫자 뒤 '.'은 번호이므로 제외)
const WS_RE = /\s/;
function sentenceEnds(A: Side) {
  const n = A.cp.length, E = new Uint8Array(n + 1), raw = A.raw;
  E[n] = 1;
  for (let k = 0; k < n; k++) {
    const g0 = A.ri[k] + A.rl[k], g1 = k + 1 < n ? A.ri[k + 1] : raw.length;
    let nl = false, ws = false;
    for (let q = g0; q < g1; q++) { const ch = raw[q]; if (ch === '\n') { nl = true; break; } if (WS_RE.test(ch)) ws = true; }
    if (nl) { E[k + 1] = 1; continue; }
    const c = A.cp[k];
    if (ws && '.?!。'.includes(c) && !(c === '.' && /\d/.test(A.cp[k - 1] || ''))) E[k + 1] = 1;
  }
  return E;
}

function buildUnits(ev: Ev[], A: Side): Unit[] {
  const E = sentenceEnds(A), units: Unit[] = [];
  let cur: Unit | null = null, a0 = 0, b0 = 0;
  for (let k = 0; k < ev.length; k++) {
    const e = ev[k];
    if (!cur) cur = { k0: k, k1: k + 1, a0, b0, a1: a0, b1: b0 };
    cur.k1 = k + 1; cur.a1 = e.a; cur.b1 = e.b; a0 = e.a; b0 = e.b;
    if (E[e.a] && e.a > cur.a0) { units.push(cur); cur = null; }
  }
  if (cur) units.push(cur);
  return units;
}

function clearNow() { if (!P) return; for (const el of P.now) el.classList.remove('__tv-now'); P.now = []; }

function reveal(p: Play, spans: Span[], key: 'ia' | 'ib', pos: number, live: boolean, bag: HTMLElement[]) {
  while (p[key] < spans.length && spans[p[key]].s < pos) {
    const el = spans[p[key]++].el;
    el.classList.remove('__tv-p'); bag.push(el);
    if (live) { el.classList.add('__tv-now'); p.now.push(el); }
  }
}

function applyEv(e: Ev, live: boolean, bagA: HTMLElement[], bagB: HTMLElement[]) {
  const p = P!, r = R!;
  if (e.g < 0) p.eq += e.a - p.pa; else p.df++;
  p.pa = e.a; p.pb = e.b;
  reveal(p, r.spA, 'ia', e.a, live, bagA);
  reveal(p, r.spB, 'ib', e.b, live, bagB);
  if (e.g >= 0) {
    for (const [marks, bag] of [[r.mkA.get(e.g), bagA], [r.mkB.get(e.g), bagB]] as const) {
      if (marks) for (const m of marks) { m.classList.remove('__tv-p'); bag.push(m); if (live) { m.classList.add('__tv-now'); p.now.push(m); } }
    }
    r.items[e.g]?.classList.remove('hidden');
    if (live) $('listCnt').textContent = String(p.df);
  }
}

function setLive(a: string, b: string, st: string, cls: string) {
  $('lvA').innerHTML = a; $('lvB').innerHTML = b;
  const s = $('lvS'); s.textContent = st; s.className = cls || '';
  $('lvHint').textContent = '';
}

function unitHtml(S: Side, s: number, e: number, ranges: [number, number][]) { // 문장 텍스트, 불일치 부분은 빨간 표시
  let out = '', pos = s;
  for (const [r0, r1] of ranges) { out += esc(squash(rawSl(S, pos, r0))) + '<mark>' + (r0 < r1 ? esc(squash(rawSl(S, r0, r1))) : '∅') + '</mark>'; pos = r1; }
  return (out + esc(squash(rawSl(S, pos, e)))).trim();
}

// 문장 하나를 실제로 대조: 비교 엔진 결과(불일치 건) + 두 문장 글자열을 직접 비교한 결과가 서로 맞는지까지 확인
function checkUnit(U: Unit): UnitCheck {
  const p = P!, r = R!, gs: Group[] = [];
  for (let k = U.k0; k < U.k1; k++) if (p.ev[k].g >= 0) gs.push(r.D.groups[p.ev[k].g]);
  const aStr = r.A.cp.slice(U.a0, U.a1).join(''), bStr = r.B.cp.slice(U.b0, U.b1).join(''), same = aStr === bStr;
  if (same !== (gs.length === 0)) p.inconsistent = true;
  return {
    gs, same, na: U.a1 - U.a0, nb: U.b1 - U.b0,
    a: unitHtml(r.A, U.a0, U.a1, gs.map(g => [g.a0, g.a1])), b: unitHtml(r.B, U.b0, U.b1, gs.map(g => [g.b0, g.b1])),
  };
}

/* ✓/✗ 표시 (양쪽 패널의 문장 옆) — 위치를 모두 읽은 뒤 한꺼번에 써서 레이아웃 재계산을 한 번으로 줄인다 */
function badgeEl(doc: Document, ok: boolean, n: number) {
  const b = doc.createElement('span');
  b.className = 'tvbadge ' + (ok ? 'ok' : 'bad'); b.textContent = ok ? '✓' : '✗';
  b.title = `문장 #${n} ${ok ? '일치' : '불일치'}`; b.dataset.u = String(n - 1);
  b.onclick = ev => { ev.stopPropagation(); showUnitAt(n - 1); };
  return b;
}
function measureBadge(B: Badge, pa: HTMLElement, pr: DOMRect) {
  const el = B.target;
  if (!el.isConnected) return null;
  const r = el.getClientRects()[0];
  if (!r) return null;
  const page = el.closest('.wpage'), gr = page ? page.getBoundingClientRect() : pr;
  return { top: r.top - pr.top + pa.scrollTop + r.height / 2 - 8, left: gr.left - pr.left + pa.scrollLeft + 4 + B.slot * 17 };
}
function writeBadge(B: Badge, pos: { top: number; left: number } | null) {
  if (!pos) { B.el.style.display = 'none'; return; }
  B.el.style.display = ''; B.el.style.top = pos.top + 'px'; B.el.style.left = pos.left + 'px';
}
function placeBadges() {
  if (!P || !R || !P.badges.length) return;
  const pa = $('paneA'), pr = pa.getBoundingClientRect();
  const pos = P.badges.map(B => measureBadge(B, pa, pr));
  P.badges.forEach((B, i) => writeBadge(B, pos[i]));
}
function addBadges(jobs: BadgeJob[]) {
  const p = P!, r = R!, pa = $('paneA'), pr = pa.getBoundingClientRect(), st = pa.scrollTop;
  // 1) 읽기
  const plans = jobs.map(j => {
    const tA = j.elsA.find(visible), tB = j.elsB.find(visible);
    let a: { B: Badge; pos: ReturnType<typeof measureBadge> } | null = null;
    if (tA) {
      const rc = tA.getClientRects()[0], key = 'A' + Math.round((rc.top + st) / 6);
      const slot = p.slots[key] = (p.slots[key] ?? -1) + 1;
      const B: Badge = { target: tA, slot, el: null as unknown as HTMLElement };
      a = { B, pos: measureBadge(B, pa, pr) };
    }
    return { j, tB, a };
  });
  // 2) 쓰기
  const fragA = document.createDocumentFragment();
  for (const { j, tB, a } of plans) {
    if (tB) { const b = badgeEl(r.idoc, j.ok, j.n); b.classList.add('inl'); tB.before(b); }
    if (a) { a.B.el = badgeEl(document, j.ok, j.n); writeBadge(a.B, a.pos); fragA.append(a.B.el); p.badges.push(a.B); }
  }
  pa.append(fragA);
}

/* 문장별 대조 기록 */
function logEl(n: number, c: UnitCheck, hideOk: boolean) {
  const d = document.createElement('div');
  d.className = 'lg ' + (c.gs.length ? 'bad' : 'ok') + (hideOk && !c.gs.length ? ' hidden' : '');
  d.dataset.u = String(n - 1);
  d.innerHTML = `<div class="lh"><b>${c.gs.length ? '✗' : '✓'} 문장 ${n}</b><small>${c.same ? `Word ${c.na}자 = 화면 ${c.nb}자` : `Word ${c.na}자 ≠ 화면 ${c.nb}자 · ${c.gs.map(g => NM[g.type!]).join('·')}`}</small></div>
    <div class="row"><em>Word</em>${c.a || '<i>(없음)</i>'}</div><div class="row"><em>화면</em>${c.b || '<i>(없음)</i>'}</div>`;
  d.onclick = () => showUnitAt(n - 1);
  return d;
}

function showUnitAt(u: number) { // 기록이나 ✓ 표시를 누르면 그 문장으로 양쪽 이동
  if (!P) return;
  if (P.playing) { P.playing = false; clearTimeout(P.timer); updatePlayBtn(); }
  const U = P.units[u];
  if (!U?.elsA || !U.elsB || !U.c) return;
  clearNow();
  for (const el of [...U.elsA, ...U.elsB]) { el.classList.add('__tv-now'); P.now.push(el); }
  follow(true);
  const log = $('log');
  log.querySelectorAll('.lg.cur').forEach(e => e.classList.remove('cur'));
  const lg = log.querySelector(`.lg[data-u="${u}"]`);
  if (lg) { lg.classList.add('cur'); lg.scrollIntoView({ block: 'nearest' }); }
  setLive(U.c.a, U.c.b, (U.c.gs.length ? '✗' : '✓') + ` 문장 ${u + 1}`, U.c.gs.length ? 'bad' : 'ok');
}

/* 형광펜 띠 + 동기 스크롤 */
function ruler(doc: Document, holder: HTMLElement) {
  let r = holder.querySelector<HTMLElement>(':scope > .tvruler');
  if (!r) { r = doc.createElement('div'); r.className = 'tvruler'; holder.append(r); }
  return r;
}
function unionRect(els: HTMLElement[]) {
  let t = Infinity, b = -Infinity;
  for (const el of els) for (const r of el.getClientRects()) { if (!r.height) continue; t = Math.min(t, r.top); b = Math.max(b, r.bottom); }
  return t === Infinity ? null : { top: t, bottom: b };
}
function follow(smooth: boolean) {
  if (!P) return;
  holdSync(smooth ? 900 : 300);
  const beh: ScrollBehavior = smooth ? 'smooth' : 'auto';
  const elsA = P.now.filter(x => x.ownerDocument === document), elsB = P.now.filter(x => x.ownerDocument !== document);
  const pa = $('paneA'), uA = unionRect(elsA);
  if (uA) {
    const pr = pa.getBoundingClientRect(), y = uA.top - pr.top + pa.scrollTop - 3, h = uA.bottom - uA.top + 6, r = ruler(document, pa);
    r.style.top = y + 'px'; r.style.height = h + 'px'; r.style.width = pa.scrollWidth + 'px'; r.style.display = '';
    pa.scrollTo({ top: Math.max(0, y - pa.clientHeight * .35), behavior: beh });
  }
  const uB = unionRect(elsB);
  if (uB) {
    const t = elsB.find(visible);
    P.rulerB = elsB;
    if (t) bringTo(t, uB.top, .35, smooth);
    placeRulerB();
  }
}
// 화면 쪽은 창 전체가 아니라 팝업·안쪽 상자 안에서 스크롤되는 경우가 많아서, 문장을 감싼 스크롤 상자를 모두 찾아 함께 내림
function scrollChain(el: HTMLElement) {
  const doc = el.ownerDocument, win = doc.defaultView!, out: Element[] = [];
  for (let n = el.parentElement; n && n !== doc.documentElement; n = n.parentElement) {
    const cs = win.getComputedStyle(n);
    if (/(auto|scroll|overlay)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1) out.push(n);
  }
  out.push(doc.scrollingElement || doc.documentElement);
  return out;
}
/* ───────────── 스크롤 같이 내리기 ─────────────
 * 한쪽 패널 맨 위에 보이는 글자를 찾아, 비교 결과로 짝지어진 다른 쪽 글자를 같은 높이에 맞춘다. */
let syncBy: '' | 'A' | 'B' | '*' = '', syncUntil = 0, syncRaf = 0;
/** 프로그램이 양쪽을 함께 옮길 때(불일치 이동·재생)는 잠시 동기화를 멈춘다 */
function holdSync(ms = 500) { syncBy = '*'; syncUntil = performance.now() + ms; }
function firstShown(spans: Span[], top: number) { // 화면 위쪽 경계 아래에 처음 걸리는 글자 (문서 순서 ≒ 위→아래)
  let lo = 0, hi = spans.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (spans[m].el.getBoundingClientRect().bottom <= top) lo = m + 1; else hi = m; }
  for (let i = lo; i < spans.length && i < lo + 50; i++) if (spans[i].el.getClientRects().length) return spans[i];
  return spans[lo];
}
function syncFrom(side: 'A' | 'B') {
  if (!R || !input('oSync').checked || (P && P.playing) || !R.spA.length || !R.spB.length) return;
  const now = performance.now();
  if (now < syncUntil && syncBy !== side) return; // 방금 반대쪽이 옮긴 스크롤에 다시 반응하지 않음
  const pa = $('paneA'), iw = $<HTMLIFrameElement>('paneB').contentWindow;
  if (!iw) return;
  const aTop = pa.getBoundingClientRect().top;
  const [from, fromTop, fromH] = side === 'A' ? [R.spA, aTop, pa.clientHeight] : [R.spB, 0, iw.innerHeight];
  const s = firstShown(from, fromTop);
  if (!s) return;
  const frac = (s.el.getBoundingClientRect().top - fromTop) / fromH;
  const map = side === 'A' ? R.D.a2b : R.D.b2a, n = side === 'A' ? R.A.cp.length : R.B.cp.length;
  let k = s.s;
  while (k < n && map[k] < 0) k++; // 불일치 글자는 짝이 없으니 다음 일치 글자로
  if (k >= n) return;
  const t = findSpan(side === 'A' ? R.spB : R.spA, map[k]).el;
  syncBy = side; syncUntil = now + 150;
  if (side === 'A') bringTo(t, t.getBoundingClientRect().top, frac, false);
  else pa.scrollTop += t.getBoundingClientRect().top - aTop - frac * pa.clientHeight;
}
function onPaneScroll(side: 'A' | 'B') { cancelAnimationFrame(syncRaf); syncRaf = requestAnimationFrame(() => syncFrom(side)); }

function bringTo(el: HTMLElement, top: number, frac: number, smooth: boolean) {
  let point = top;
  for (const s of scrollChain(el)) {
    const isRoot = s === s.ownerDocument.scrollingElement, win = s.ownerDocument.defaultView!;
    const sTop = isRoot ? 0 : s.getBoundingClientRect().top + s.clientTop, sH = isRoot ? win.innerHeight : s.clientHeight;
    let d = point - (sTop + sH * frac);
    d = Math.max(-s.scrollTop, Math.min(s.scrollHeight - s.clientHeight - s.scrollTop, d));
    if (Math.abs(d) > 1) s.scrollBy({ top: d, behavior: smooth ? 'smooth' : 'auto' });
    point -= d;
  }
}
function placeRulerB() { // 화면 쪽 형광펜 띠는 화면에 고정해 두고, 어느 상자가 스크롤되든 문장 위치를 다시 따라감
  if (!P || !R || !P.rulerB) return;
  const u = unionRect(P.rulerB), r = ruler(R.idoc, R.idoc.documentElement);
  r.style.position = 'fixed'; r.style.transition = 'none';
  if (!u) { r.style.display = 'none'; return; }
  r.style.top = (u.top - 3) + 'px'; r.style.height = (u.bottom - u.top + 6) + 'px'; r.style.display = '';
}
function hideRulers() {
  if (P) P.rulerB = null;
  const all = [...document.querySelectorAll<HTMLElement>('.tvruler'), ...(R ? R.idoc.querySelectorAll<HTMLElement>('.tvruler') : [])];
  for (const r of all) r.style.display = 'none';
}

function updateProgress() {
  const p = P!, n = R!.A.cp.length, pct = n ? Math.floor(p.pa / n * 100) : 100;
  ($('prog').firstChild as HTMLElement).style.width = pct + '%';
  const v = $('verdict'); v.className = 'run'; v.textContent = `대조 중 ${pct}%`;
  $('sEq').textContent = p.eq.toLocaleString(); $('sDf').textContent = p.df.toLocaleString();
  $('sDf').parentElement!.classList.toggle('on', p.df > 0);
  $('lineNo').textContent = `문장 ${p.ui.toLocaleString()} / ${p.units.length.toLocaleString()}`;
}
function updatePlayBtn() { btn('btnPlay').textContent = P && P.playing ? '⏸ 일시정지' : '▶ 계속'; }

function startPlay() {
  const r = R!;
  if (P) clearTimeout(P.timer);
  const ev = buildEvents(r.A, r.D);
  P = { ev, units: buildUnits(ev, r.A), ui: 0, k: 0, ia: 0, ib: 0, pa: 0, pb: 0, eq: 0, df: 0, now: [], badges: [], slots: {}, inconsistent: false, playing: true, done: false, timer: 0, rulerB: null };
  $('log').textContent = ''; $('logCnt').textContent = '';
  btn('btnPlay').disabled = btn('btnSkip').disabled = false;
  btn('btnReport').disabled = true; btn('btnReport').classList.remove('hot');
  btn('btnPrev').disabled = btn('btnNext').disabled = true;
  $('paneA').scrollTop = 0;
  r.idoc.defaultView?.scrollTo(0, 0);
  $('summary').classList.remove('done');
  updatePlayBtn(); updateProgress(); setLive('', '', '준비', '');
  P.timer = window.setTimeout(tick, 700);
}

function stepUnit(live: boolean): { U: Unit; job: BadgeJob } {
  const p = P!, U = p.units[p.ui++], elsA: HTMLElement[] = [], elsB: HTMLElement[] = [];
  if (live) clearNow();
  while (p.k < U.k1) applyEv(p.ev[p.k++], live, elsA, elsB);
  U.elsA = elsA; U.elsB = elsB; U.c = checkUnit(U);
  return { U, job: { n: p.ui, ok: !U.c.gs.length, elsA, elsB } };
}

function tick() { // 한 번에 한 문장
  const p = P;
  if (!p || !p.playing || p.done) return;
  if (p.ui >= p.units.length) return finish();
  const { U, job } = stepUnit(true), c = U.c!, base = +$<HTMLSelectElement>('speed').value, bad = c.gs.length;
  addBadges([job]);
  const log = $('log'), d = logEl(job.n, c, input('logBad').checked);
  log.append(d);
  if (!log.matches(':hover')) d.scrollIntoView({ block: 'nearest' });
  $('logCnt').textContent = String(p.ui);
  setLive(c.a, c.b, bad ? `문장 ${p.ui} · 불일치 ${bad}건 (${c.gs.map(g => NM[g.type!]).join('·')})` : `문장 ${p.ui} · 일치`, bad ? 'bad' : 'ok');
  follow(base >= 300); updateProgress();
  if (bad && input('oStop').checked) { p.playing = false; updatePlayBtn(); $('lvHint').textContent = '확인했으면 “▶ 계속”을 눌러 주세요.'; return; }
  const ms = base < 150 ? base : base * Math.min(3, Math.max(.6, c.na / 35)); // 긴 문장은 더 오래 보여줌
  p.timer = window.setTimeout(tick, bad ? Math.max(ms, 1500) : ms);
}

/** 즉시 완료는 긴 문서에서 수 초 걸릴 수 있어 스피너를 먼저 그린 뒤 처리 */
async function skipWithSpinner() {
  if (!P || P.done) return;
  busy('결과 정리하는 중…'); await nextPaint();
  try { skipToEnd(); } finally { busy(null); }
}
function skipToEnd() { // 남은 문장을 한꺼번에 처리 — 기록·표시를 모아서 한 번에 붙인다
  const p = P;
  if (!p || p.done) return;
  clearTimeout(p.timer);
  clearNow();
  const jobs: BadgeJob[] = [], frag = document.createDocumentFragment(), hideOk = input('logBad').checked;
  // 글자 조각 수만 개가 한꺼번에 페이드 효과를 시작하면 브라우저가 수십 초 멈춘다 → 한꺼번에 처리할 때는 효과를 끈다
  const roots = [document.documentElement, R!.idoc.documentElement];
  for (const r of roots) r.classList.add('__tv-bulk');
  setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => { for (const r of roots) r.classList.remove('__tv-bulk'); })), 0);
  while (p.ui < p.units.length) { const { U, job } = stepUnit(false); jobs.push(job); frag.append(logEl(job.n, U.c!, hideOk)); }
  while (p.k < p.ev.length) applyEv(p.ev[p.k++], false, [], []);
  $('log').append(frag);
  addBadges(jobs);
  $('logCnt').textContent = String(p.ui);
  finish();
}

function finish() {
  const p = P!, { A, D } = R!;
  clearTimeout(p.timer); clearNow(); hideRulers(); p.done = true; p.playing = false;
  $('summary').classList.add('done');
  // 재생 중 센 글자 수·문장별 직접 비교가 모두 비교 엔진 결과와 맞아야 통과
  const ok = D.selfCheck && !p.inconsistent && p.eq === D.eq && p.df === D.groups.length && p.ia === R!.spA.length && p.ib === R!.spB.length;
  const pass = ok && D.identical, v = $('verdict'), cntT = (t: GroupType) => D.groups.filter(g => g.type === t).length;
  const badU = p.units.filter(u => u.c && u.c.gs.length).length;
  const nf = R!.fg.length;
  v.className = pass && !nf ? 'pass' : 'fail';
  v.textContent = !ok ? '내부 검증 실패' : pass ? (nf ? `글자 일치 · 서식 ${nf}건` : '✓ 모두 일치') : `불일치 ${D.groups.length}건`;
  setCheck(ok);
  ($('prog').firstChild as HTMLElement).style.width = '100%';
  $('lineNo').textContent = `문장 ${p.units.length.toLocaleString()}개 완료`;
  $('sEq').textContent = p.eq.toLocaleString();
  $('sDf').textContent = D.groups.length.toLocaleString();
  $('sDf').parentElement!.classList.toggle('on', D.groups.length > 0);
  btn('btnPrev').disabled = btn('btnNext').disabled = !D.groups.length;
  btn('btnPlay').disabled = btn('btnSkip').disabled = true;
  btn('btnPlay').textContent = '✔ 완료';
  btn('btnReport').disabled = !ok || !R!.rep.length; btn('btnReport').classList.toggle('hot', ok && R!.rep.length > 0);
  btn('btnReport').textContent = R!.rep.length ? `수정 요청 정리 보기 (${R!.rep.length}건)` : '수정할 내용 없음';
  for (const it of R!.items) it.classList.remove('hidden');
  $('listCnt').textContent = D.groups.length ? String(D.groups.length) : '';
  if (!D.groups.length) $('list').innerHTML = '<div class="none">불일치 없음<br><span style="font-weight:400;color:var(--sub)">비교 대상 ' + A.cp.length.toLocaleString() + '자가 모두 일치합니다.</span></div>';
  setLive('', '', pass ? (nf ? `대조 완료 · 글자는 모두 일치, 서식 차이 ${nf}건` : `대조 완료 · 문장 ${p.units.length}개 모두 일치`) : ok ? `대조 완료 · 문장 ${badU}개에서 불일치` : '내부 검증 실패 — 결과를 신뢰하지 마세요', pass && !nf ? 'ok' : 'bad');
  if (ok && !pass) $('lvHint').textContent = `누락 ${cntT('miss')} · 추가 ${cntT('add')} · 변경 ${cntT('chg')}${nf ? ` · 서식 ${nf}` : ''} — ‹ › 로 하나씩 볼 수 있어요.`;
  else if (ok && nf) $('lvHint').textContent = '"서식" 탭에서 굵게·밑줄·글자색 차이를 확인하세요.';
}

/* ───────────── 수정 요청 정리 ───────────── */
function reportHeader() {
  const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const nT = R!.rep.filter(r => r.kind !== '서식').length, nF = R!.rep.length - nT;
  return { day, sub: `원문 ${src.word ? src.wordName : '붙여넣은 텍스트'} · 화면 ${src.htmlName || '붙여넣은 HTML'} · ${day}`, cnt: `글자 ${nT}건 · 서식 ${nF}건` };
}
function openReport() {
  if (!R) return;
  const h = reportHeader(), piece = (p: { l: string; m: string; r: string }) =>
    p.l + p.m + p.r ? esc(p.l) + (p.m ? `<mark>${esc(p.m).replace(/ /g, '<i class="sp"> </i>')}</mark>` : '<mark class="ins"></mark>') + esc(p.r) : '<span class="nil">(없음)</span>';
  $('rdSub').textContent = `${h.sub} · ${h.cnt}`;
  $('rdRows').innerHTML = R.rep.map((r, i) => `<tr data-i="${i}"><td class="n">${i + 1}</td><td class="loc">${esc(r.loc)}</td><td><span class="kd${r.kind === '서식' ? ' f' : ''}">${r.kind}</span></td>` +
    (r.kind === '서식'
      ? `<td>${esc(r.cur.m)} <small>${esc(r.curNote!)}</small></td><td><b>${esc(r.fix.m)}</b> <small class="act">${esc(r.fixNote!)}</small></td>`
      : `<td>${piece(r.cur)}</td><td class="fx">${piece(r.fix)}</td>`) + '</tr>').join('');
  $<HTMLDialogElement>('reportDlg').showModal();
}
function reportGo(i: number) {
  const r = R?.rep[i]; if (!r) return;
  $<HTMLDialogElement>('reportDlg').close();
  if (r.fi != null) { document.querySelector<HTMLButtonElement>('.rtab[data-t="fmt"]')?.click(); goFmt(r.fi); }
  else if (r.gi != null) { document.querySelector<HTMLButtonElement>('.rtab[data-t="list"]')?.click(); go(r.gi); }
}
async function reportCopy(kind: 'text' | 'tsv', b: HTMLButtonElement) {
  if (!R) return;
  const h = reportHeader();
  const s = kind === 'tsv' ? toTsv(R.rep) : [`[수정 요청] ${h.sub}`, h.cnt, '', ...R.rep.map(rowLine)].join('\n');
  const old = b.textContent;
  try { await navigator.clipboard.writeText(s); b.textContent = '복사됨 ✓'; } catch { b.textContent = '복사 실패'; }
  setTimeout(() => (b.textContent = old), 1500);
}
function reportCsv() {
  if (!R) return;
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([toCsv(R.rep)], { type: 'text/csv;charset=utf-8' }));
  a.href = url; a.download = `수정요청_${reportHeader().day}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "표시" 체크 해제 → Word·화면 양쪽의 대조 표시를 숨겨 원래 문서 모양 그대로 보기 */
function applyMarks() {
  const off = !input('oMarks').checked;
  $('result').classList.toggle('__tv-off', off);
  $<HTMLIFrameElement>('paneB').contentDocument?.documentElement.classList.toggle('__tv-off', off);
}

function flash(el: HTMLElement) {
  holdSync(); el.scrollIntoView({ block: 'center' }); el.classList.add('__tv-fl'); setTimeout(() => el.classList.remove('__tv-fl'), 1300); }

function go(g: number) {
  if (!R || !R.D.groups.length) return;
  if (P && P.playing) { P.playing = false; clearTimeout(P.timer); updatePlayBtn(); }
  curG = (g + R.D.groups.length) % R.D.groups.length;
  holdSync();
  for (const root of [$('paneA'), R.idoc.body]) {
    root.querySelectorAll('.__tv-cur').forEach(e => e.classList.remove('__tv-cur'));
    const els = root.querySelectorAll('[data-g="' + curG + '"]');
    els.forEach(e => e.classList.add('__tv-cur'));
    els[0]?.scrollIntoView({ block: 'center' });
  }
  R.items.forEach((e, i) => e.classList.toggle('cur', i === curG));
  R.items[curG]?.scrollIntoView({ block: 'nearest' });
}

/* ───────────── URL 불러오기 / 범위 클릭 선택 ───────────── */
function decodeHtml(buf: ArrayBuffer, cs: string | null) {
  if (!cs) {
    const head = new TextDecoder('latin1').decode(buf.slice(0, 4096)), m = head.match(/<meta[^>]+charset\s*=\s*["']?([\w-]+)/i);
    cs = m ? m[1] : 'utf-8';
  }
  try { return new TextDecoder(cs.toLowerCase()).decode(buf); } catch { return new TextDecoder('utf-8').decode(buf); }
}

/* ───────────── 로컬·사내 페이지 가져오기 (북마크) ─────────────
 * 배포된 서버는 사용자의 localhost·사내망에 접속할 수 없으므로, 사용자의 브라우저에서 연 페이지의 DOM을
 * 북마크 스크립트로 직렬화해 postMessage로 이 탭에 보낸다. 받는 쪽은 이 탭이 연 창(또는 이 탭을 연 창)만 믿는다. */
const appIsLocal = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const MSG = 'termcheck-import', ACK = 'termcheck-ack';
let srcWin: Window | null = null;

function isPrivateUrl(u: string) {
  let h: string;
  try { h = new URL(u).hostname.toLowerCase().replace(/^\[|\]$/g, ''); } catch { return false; }
  if (h === 'localhost' || h.endsWith('.localhost') || h === '0.0.0.0' || h === '::1') return true;
  if (/\.(local|internal|lan|intranet|corp|home)$/.test(h) || !h.includes('.') && !h.includes(':')) return true; // 사내 단일 이름 (예: devserver)
  const m = h.match(/^(\d+)\.(\d+)\.\d+\.\d+$/);
  if (m) { const a = +m[1], b = +m[2]; return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254); }
  return /^f[cd]|^fe80/.test(h);
}


function bookmarklet(origin: string) {
  const code = `(function(){var O=${JSON.stringify(origin)},done=false;
var d=document.documentElement.cloneNode(true);d.querySelectorAll('script,noscript').forEach(function(e){e.remove()});
var m={tv:'${MSG}',html:'<!doctype html>'+d.outerHTML,url:location.href,title:document.title};
function toast(t){var x=document.createElement('div');x.textContent=t;x.style.cssText='position:fixed;top:16px;right:16px;z-index:2147483647;background:#191f28;color:#fff;font:600 14px/1.5 -apple-system,sans-serif;padding:12px 16px;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.3)';document.body.appendChild(x);setTimeout(function(){x.remove()},4000)}
function ok(e){if(e.origin===O&&e.data==='${ACK}'&&!done){done=true;removeEventListener('message',ok);toast('✓ termcheck로 보냈어요. termcheck 탭으로 돌아가세요.');try{e.source.focus()}catch(_){}}}
addEventListener('message',ok);
if(window.opener){try{window.opener.postMessage(m,O)}catch(_){}}
setTimeout(function(){if(done)return;var w=window.open(O+'/','_blank');if(!w){toast('팝업이 차단되어 termcheck를 열 수 없어요.');return}
var n=0,t=setInterval(function(){if(done||++n>40){clearInterval(t);return}try{w.postMessage(m,O)}catch(_){}},500)},window.opener?1500:0)})()`;
  return 'javascript:' + encodeURIComponent(code.replace(/\n/g, ''));
}

function openLocal() {
  const el = input('urlL');
  let url = el.value.trim();
  if (!url) { setStat('statH', '✗ 열 주소를 입력해 주세요.', 'err'); return; }
  if (!/^https?:\/\//i.test(url)) { url = (isPrivateUrl('http://' + url) ? 'http://' : 'https://') + url; el.value = url; }
  srcWin = window.open(url, 'termcheck-src'); // noopener 없이 열어야 열린 페이지가 이 탭으로 보낼 수 있음
  if (!srcWin) { setStat('statH', '✗ 팝업이 차단되었어요. 브라우저 주소창의 팝업 차단을 풀어 주세요.', 'err'); return; }
  setStat('statH', '새 탭에서 약관이 보이면 북마크 "📥 termcheck로 보내기"를 눌러 주세요. 기다리는 중…', 'busy');
}

function onImport(e: MessageEvent) {
  const d = e.data as { tv?: string; html?: unknown; url?: unknown } | null;
  if (!d || d.tv !== MSG || typeof d.html !== 'string' || typeof d.url !== 'string') return;
  if (!e.source || (e.source !== srcWin && e.source !== window.opener)) return; // 이 탭이 연 창, 또는 이 탭을 연 창만
  if (d.html.length > 30 * 1024 * 1024) { setStat('statH', '✗ 페이지가 너무 큽니다.', 'err'); return; }
  (e.source as Window).postMessage(ACK, e.origin);
  input('urlL').value = d.url;
  setScreenHtml(d.html, d.url, '', true);
  try { window.focus(); } catch { /* 무시 */ }
}

/* URL 읽기 경로 — 배포 환경에서는 서버가 사용자 PC·사내망에 접속할 수 없으므로 여러 길을 차례로 시도한다.
 *  direct: 브라우저가 직접 (대상 서버가 CORS를 허용할 때만)
 *  server: 이 사이트의 /api/proxy (localhost에서 실행 중일 때만 켜져 있음)
 *  helper: 사용자 PC에서 실행 중인 termcheck(http://127.0.0.1:8765)의 /api/proxy */
type Route = 'direct' | 'server' | 'helper';
const HELPER = 'http://127.0.0.1:8765';
const ROUTE_NAME: Record<Route, string> = { direct: '브라우저에서 직접', server: '서버를 통해', helper: '내 PC의 termcheck 도우미로' };
interface Got { buf: ArrayBuffer; cs: string | null; final: string }

/** Chrome '로컬 네트워크 접근' 권한 상태 (공개 사이트 → 내 PC·사내망 요청 전에 사용자 허용이 필요) */
async function lnaState(): Promise<PermissionState | 'unknown'> {
  for (const name of ['local-network-access', 'loopback-network']) {
    try { return (await navigator.permissions.query({ name } as unknown as PermissionDescriptor)).state; } catch { /* 지원 안 함 */ }
  }
  return 'unknown';
}
const LNA_ASK = '주소창 아래에 "로컬 네트워크의 기기에 액세스" 허용 창이 뜨면 「허용」을 눌러 주세요. (처음 한 번만)';
const LNA_DENIED = '이 사이트의 "로컬 네트워크 접근"이 차단돼 있어요. 주소창 왼쪽 아이콘 → 사이트 설정에서 「허용」으로 바꾼 뒤 다시 불러오기를 눌러 주세요.';

async function fetchRoute(route: Route, url: string, insecure: boolean): Promise<Got> {
  if (route === 'direct') {
    const r = await fetch(url, { mode: 'cors', cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(90000), // 허용 창을 누를 시간
      ...({ targetAddressSpace: isPrivateUrl(url) ? 'local' : undefined } as object) }); // Chrome 로컬 네트워크 접근 허용 요청
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const m = /charset\s*=\s*["']?([^;"'\s]+)/i.exec(r.headers.get('content-type') ?? '');
    return { buf: await r.arrayBuffer(), cs: m ? m[1] : null, final: r.url || url };
  }
  const base = route === 'helper' ? HELPER : '';
  const r = await fetch(base + '/api/proxy?url=' + encodeURIComponent(url) + (insecure ? '&insecure=1' : ''),
    { cache: 'no-store', signal: AbortSignal.timeout(route === 'helper' ? 90000 : 30000), ...(route === 'helper' ? { targetAddressSpace: 'loopback' } as object : {}) });
  if (!r.ok) { const e = new Error(await r.text()) as Error & { status?: number }; e.status = r.status; throw e; }
  return { buf: await r.arrayBuffer(), cs: r.headers.get('X-Charset'), final: decodeURIComponent(r.headers.get('X-Final-Url') || encodeURIComponent(url)) };
}

async function loadUrl() {
  const urlInput = input('urlH');
  let url = urlInput.value.trim();
  if (!url) { setStat('statH', '✗ URL을 입력해 주세요.', 'err'); return; }
  if (!/^https?:\/\//i.test(url)) { url = (isPrivateUrl('http://' + url) ? 'http://' : 'https://') + url; urlInput.value = url; }
  const priv = isPrivateUrl(url);
  // 로컬에서 실행 중이면 자기 서버가 다 읽을 수 있음. 배포 환경의 사내·로컬 주소는 서버를 건너뜀(접속 불가).
  // 직접 읽기는 대상 서버가 CORS를 허용해야 해서 대부분 실패 → 도우미를 먼저
  const routes: Route[] = appIsLocal ? ['server'] : priv ? ['helper', 'direct'] : ['server', 'helper', 'direct'];
  btn('btnUrl').disabled = true; btn('btnUrl').classList.add('busy');
  let got: Got | null = null, used: Route = routes[0], lna: PermissionState | 'unknown' = 'unknown';
  try {
    for (const rt of routes) {
      const toLocal = rt === 'helper' || (rt === 'direct' && priv); // 공개 사이트 → 내 PC·사내망: 권한 필요
      if (toLocal && !appIsLocal) {
        lna = await lnaState();
        if (lna === 'denied') break;
      }
      setStat('statH', `불러오는 중… (${ROUTE_NAME[rt]}) ${url}` + (toLocal && lna === 'prompt' ? '\n' + LNA_ASK : ''), 'busy');
      try { got = await fetchRoute(rt, url, input('oInsecure').checked); used = rt; break; }
      catch (e) {
        const er = e as Error & { status?: number };
        // 서버·도우미가 사이트 오류(HTTP 4xx/5xx 등)를 돌려줬다면 길은 열린 것 → 그 메시지를 그대로 보여 줌
        if (rt !== 'direct' && er.status && er.status !== 403) { setStat('statH', '✗ ' + er.message, 'err'); return; }
      }
    }
  } finally {
    btn('btnUrl').disabled = false; btn('btnUrl').classList.remove('busy');
  }
  if (!got) {
    input('urlL').value = url;
    if (!appIsLocal && (lna === 'denied' || await lnaState() === 'denied')) { setStat('statH', '✗ ' + LNA_DENIED, 'err'); return; }
    setStat('statH', appIsLocal ? '✗ 불러오지 못했습니다.' :
      `✗ 이 주소를 읽지 못했어요. ${priv ? '배포된 서버는 내 PC·사내망에 접속할 수 없어요. ' : ''}` +
      `내 PC에서 termcheck 도우미를 켜 두면(프로젝트 폴더에서 npm run dev) URL만 넣어도 바로 불러와요. ` +
      `지금 바로 하려면 "로컬·사내" 탭의 북마크 방법을 쓰세요.`, 'err');
    return;
  }
  setScreenHtml(decodeHtml(got.buf, got.cs), got.final, used === 'server' ? '' : ` (${ROUTE_NAME[used]} 불러옴)`);
}

/** 받아 온 HTML을 화면 입력으로 넣는다 (URL 불러오기·북마크 가져오기 공통). */
function setScreenHtml(html: string, final: string, note = '', captured = false) {
  src.htmlName = final;
  // 원래 사이트의 CSS·이미지가 보이도록 base 지정, 자동 이동 태그 제거
  html = html.replace(/<meta[^>]+http-equiv\s*=\s*["']?refresh[^>]*>/gi, '').replace(/<base\b[^>]*>/gi, '');
  const base = '<base href="' + final.replace(/"/g, '&quot;') + '">';
  html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + base) : base + html;
  area('textH').value = html;
  updateReady();
  const tmp = new DOMParser().parseFromString(html, 'text/html');
  tmp.querySelectorAll('script,style,noscript,template').forEach(e => e.remove());
  const textLen = (tmp.body?.textContent ?? '').replace(/\s+/g, '').length, scripts = (html.match(/<script\b/gi) || []).length;
  setStat('statH', `✓ ${captured ? '페이지에서 가져옴' : '불러옴'} — 본문 글자 약 ${textLen.toLocaleString()}자 · ${final}${note}`, 'good');
  if (!captured && textLen < 300 && scripts) setStat('statH', `⚠ 불러왔지만 본문 글자가 약 ${textLen}자뿐입니다. 약관이 안 보인다면 자바스크립트로 내용을 그리거나 로그인이 필요한 페이지입니다. 그때는 실제 브라우저에서 약관을 띄운 뒤 개발자도구 → 약관 영역 → Copy outerHTML 해서 아래에 붙여넣어 주세요.`, 'err');
}

const TV_CLASSES = ['__tv-ok', '__tv-df', '__tv-ig', '__tv-mk', '__tv-pseudo']; // 대조 표시용으로 끼워 넣은 요소
const climb = (el: Element | null) => { while (el && el.classList && TV_CLASSES.some(c => el!.classList.contains(c))) el = el.parentElement; return el; };
/**
 * 요소를 가리키는 CSS 선택자. 대조 표시를 걷어 낸(unpaint) 원래 DOM에서 불러야 한다:
 * 표시 중에는 끼워 넣은 요소와 상태 클래스(__tv-root 등)가 섞여 nth-of-type 순번이 어긋난다.
 */
function cssPath(target: Element) {
  const doc = target.ownerDocument;
  let el: Element | null = target;
  const parts: string[] = [];
  while (el && el.nodeType === 1 && el.localName !== 'body' && el.localName !== 'html') {
    if (el.id) {
      const idSel = '#' + CSS.escape(el.id);
      if (doc.querySelectorAll(idSel).length === 1) { parts.unshift(idSel); break; }
    }
    let s = CSS.escape(el.localName);
    const me = el, sib = [...(el.parentElement?.children ?? [])].filter(c => c.localName === me.localName);
    if (sib.length > 1) s += `:nth-of-type(${sib.indexOf(el) + 1})`;
    parts.unshift(s);
    el = el.parentElement;
  }
  const sel = parts.join(' > ') || 'body';
  try { if (doc.querySelector(sel) === target) return sel; } catch { /* 아래 대체 경로 */ }
  // id를 쓴 경로가 다른 요소를 가리키면(예: 같은 id가 스크립트로 바뀜) 순번만으로 다시 만든다
  const full: string[] = [];
  for (let e: Element | null = target; e && e.localName !== 'body' && e.localName !== 'html'; e = e.parentElement) {
    const idx = [...(e.parentElement?.children ?? [])].filter(c => c.localName === e!.localName).indexOf(e) + 1;
    full.unshift(`${CSS.escape(e.localName)}:nth-of-type(${idx})`);
  }
  return full.length ? 'body > ' + full.join(' > ') : 'body';
}
function stopPick() {
  if (!picker) return;
  const d = picker.doc;
  d.removeEventListener('mouseover', picker.over, true);
  d.removeEventListener('click', picker.click, true);
  d.querySelectorAll('.__tv-hov').forEach(e => e.classList.remove('__tv-hov'));
  picker = null;
  const b = btn('btnPick'); b.classList.remove('picking'); b.textContent = '🎯 범위 클릭';
}
function startPick() {
  if (picker) return stopPick();
  if (!R) return;
  if (P && P.playing) { P.playing = false; clearTimeout(P.timer); updatePlayBtn(); }
  const d = R.idoc;
  let cur: Element | null = null;
  const over = (e: Event) => {
    if (cur) cur.classList.remove('__tv-hov');
    const t = e.target as Node;
    cur = climb(t.nodeType === 1 ? t as Element : t.parentElement);
    if (cur === d.body || cur === d.documentElement) cur = null;
    if (cur) cur.classList.add('__tv-hov');
  };
  const click = (e: Event) => {
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    const target = cur;
    stopPick();
    if (!target) return;
    unpaint(d); // 대조 표시를 걷어 낸 원래 DOM 기준으로 선택자를 만든다
    input('oSel').value = cssPath(target);
    run();
  };
  d.addEventListener('mouseover', over, true);
  d.addEventListener('click', click, true);
  picker = { doc: d, over, click };
  const b = btn('btnPick'); b.classList.add('picking'); b.textContent = '취소 — 화면에서 약관 영역을 클릭';
}

function loadSample() {
  src.word = null; src.wordInfo = null; src.htmlName = '예시 HTML';
  area('textW').value = ['모아마켓 판매자 입점 계약서', '(온라인 스토어)', '3. 계약기간\t2027년 1월 1일 부터 2027년 6월 30일 까지',
    '② 상품배송\t• 배송방법: 택배 발송 등\t판매자가 구매자에게 직배송', '[붙임7]\t개인정보 수집·이용 등 동의서',
    '[붙임8-2]\t개인정보 처리업무위탁 합의서 (위탁자: 판매자, 수탁자: ㈜모아마켓)', '[붙임9]\t공정거래 서약서',
    '계약 당사자는 위와 같이 “이 계약”을 체결하고, 계약서 2부를 작성하여 각각 기(서)명 날인(전자서명 포함)한 후 1부씩 보관합니다.'].join('\n');
  area('textH').value = `<h3 style="text-align:center">모아마켓 판매자 입점 계약서<br><small>(온라인 스토어)</small></h3>
<table>
 <tr><th>3. 계약기간</th><td colspan="2">2027년 1월 1일부터 2027년 6월 31일까지</td></tr>
 <tr><th>② 상품배송</th><td>* 배송방법: 택배 발송 등</td><td>판매자가 구매자에게 직배송</td></tr>
</table>
<ul style="list-style:none;padding:0">
 <li>[붙임7]개인정보 수집ㆍ이용 등 동의서</li>
 <li>[붙임8-2]개인정보 처리업무위탁 합의서 (위탁자: 판매자, 수탁자: 대표)</li>
 <li>[붙임9]공정거래 서약서 (필수)</li>
</ul>
<p>계약 당사자는 위와 같이 "이 계약"을 체결하고, 계약서 2부를 작성하여 각각 기(서)명 날인(전자서명 포함)한 후 보관합니다.</p>`;
  setStat('statW', '예시 원문을 불러왔습니다.'); setStat('statH', '예시 HTML을 불러왔습니다.');
  updateReady();
  run();
}

const rerun = () => { if (R) run(); };

/* ───────────── 연결 ───────────── */
declare global {
  interface Window { __tv?: { loadDocx: typeof loadDocx; run: typeof run; src: typeof src; readonly R: RunState | null } }
}

/** 화면 요소에 동작을 연결한다. 반환된 함수로 해제(React effect cleanup). */
export function mountVerifier(): () => void {
  const ac = new AbortController(), signal = ac.signal;

  bindDrop('dropW', 'fileW', async f => {
    if (!/\.docx$/i.test(f.name)) { setStat('statW', '✗ .docx 파일만 지원합니다. (.doc/.hwp는 Word에서 .docx로 저장하거나 본문을 붙여넣어 주세요)', 'err'); return; }
    await loadDocx(await f.arrayBuffer(), f.name);
  });
  bindDrop('dropH', 'fileH', async f => { area('textH').value = await f.text(); src.htmlName = f.name; setStat('statH', `✓ ${f.name} 불러옴`, 'good'); updateReady(); });
  area('textW').addEventListener('input', () => {
    if (area('textW').value.trim()) { src.word = null; src.wordInfo = null; setStat('statW', '✓ 붙여넣은 텍스트를 원문으로 사용합니다.', 'good'); }
    updateReady();
  }, { signal });
  area('textH').addEventListener('input', () => {
    src.htmlName = '붙여넣은 HTML';
    setStat('statH', area('textH').value.trim() ? '✓ 붙여넣은 HTML을 화면으로 사용합니다.' : '', 'good');
    updateReady();
  }, { signal });

  // 결과 화면은 히스토리 한 칸 — 브라우저 뒤로 가기로 입력 화면 복귀
  void restore(location.hash === RESULT_HASH); // 새로고침: 입력값 복원, 결과 화면이었다면 결과까지 다시
  window.addEventListener('popstate', () => {
    if (location.hash === RESULT_HASH && R) showView('result', false);
    else showView('setup', false);
  }, { signal });
  btn('btnBack').onclick = backToSetup;
  const foldWord = (fold: boolean) => { // Word 원문 접기/펼치기 — 화면 패널이 그만큼 넓어짐
    $('result').classList.toggle('wfold', fold);
    requestAnimationFrame(() => { fitWord(); placeBadges(); placeRulerB(); if (P && !P.done && P.now.length) follow(false); });
  };
  btn('btnWFold').onclick = () => foldWord(true);
  btn('btnWOpen').onclick = () => foldWord(false);
  btn('btnClearSel').onclick = () => { input('oSel').value = ''; run(); };
  updateReady();

  let raf = 0;
  window.addEventListener('resize', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { fitWord(); placeBadges(); }); }, { signal });
  $<HTMLSelectElement>('wzoom').onchange = () => { fitWord(); placeBadges(); if (P && !P.done && P.now.length) follow(false); };

  $('paneA').addEventListener('click', e => { // Word 글자를 누르면 화면 쪽 같은 위치로
    if (!R) return;
    const sp = closestIn(e.target, '[data-g],[data-n]');
    if (!sp) return;
    if (sp.dataset.g != null) return go(+sp.dataset.g);
    if (sp.dataset.f != null) return goFmt(+sp.dataset.f);
    const t = R.D.a2b[+sp.dataset.n!];
    if (t >= 0 && R.spB.length) flash(findSpan(R.spB, t).el);
  }, { signal });

  btn('btnPlay').onclick = () => { if (!P || P.done) return; P.playing = !P.playing; updatePlayBtn(); clearTimeout(P.timer); if (P.playing) tick(); };
  btn('btnSkip').onclick = () => { void skipWithSpinner(); };
  btn('btnReport').onclick = openReport;
  btn('rdClose').onclick = () => $<HTMLDialogElement>('reportDlg').close();
  btn('rdCopy').onclick = () => reportCopy('text', btn('rdCopy'));
  btn('rdTsv').onclick = () => reportCopy('tsv', btn('rdTsv'));
  btn('rdCsv').onclick = reportCsv;
  $('rdRows').onclick = e => { const tr = closestIn(e.target, 'tr[data-i]'); if (tr) reportGo(+tr.dataset.i!); };
  $('reportDlg').onclick = e => { if (e.target === $('reportDlg')) $<HTMLDialogElement>('reportDlg').close(); };
  btn('btnReplay').onclick = rerun;
  input('logBad').onchange = () => { const only = input('logBad').checked; $('log').querySelectorAll('.lg').forEach(d => d.classList.toggle('hidden', only && d.classList.contains('ok'))); };
  const tabs = document.querySelectorAll<HTMLButtonElement>('.rtab');
  for (const t of tabs) t.onclick = () => {
    tabs.forEach(x => x.classList.toggle('on', x === t));
    $('logWrap').classList.toggle('hidden', t.dataset.t !== 'log');
    $('list').classList.toggle('hidden', t.dataset.t !== 'list');
    $('fmtList').classList.toggle('hidden', t.dataset.t !== 'fmt');
  };
  btn('btnRun').onclick = () => { run(); };
  btn('btnPrev').onclick = () => go(curG - 1);
  btn('btnNext').onclick = () => go(curG + 1);
  input('oJs').onchange = rerun; // 나머지 비교 규칙은 입력 화면에 있으므로 다음 "검증 실행" 때 적용
  btn('btnUrl').onclick = loadUrl;
  const bm = $<HTMLAnchorElement>('bmLink');
  bm.setAttribute('href', bookmarklet(location.origin)); // React는 javascript: 주소를 막으므로 직접 설정
  bm.onclick = e => { e.preventDefault(); setStat('statH', '이 버튼은 누르는 게 아니라 북마크바로 끌어다 놓는 거예요. (북마크바가 안 보이면 ⌘/Ctrl+Shift+B)'); };
  btn('btnOpenL').onclick = openLocal;
  input('urlL').addEventListener('keydown', e => { if (e.key === 'Enter') openLocal(); }, { signal });
  window.addEventListener('message', onImport, { signal });
  input('urlH').addEventListener('keydown', e => { if (e.key === 'Enter') loadUrl(); }, { signal });
  btn('btnReload').onclick = () => { forceReload = true; if (area('textH').value.trim()) run(); };
  btn('btnPick').onclick = startPick;
  input('oMarks').onchange = applyMarks;
  $('paneA').addEventListener('scroll', () => onPaneScroll('A'), { passive: true, signal });
  finders = [
    createFinder(() => $('paneA'), { input: input('findA'), count: $('findAc'), prev: btn('findAp'), next: btn('findAn') }),
    createFinder(() => $<HTMLIFrameElement>('paneB').contentDocument?.body, { input: input('findB'), count: $('findBc'), prev: btn('findBp'), next: btn('findBn') }),
  ];
  btn('btnSample').onclick = loadSample;

  window.__tv = { loadDocx, run, src, get R() { return R; } };

  return () => {
    ac.abort();
    cancelAnimationFrame(raf);
    stopPlayback();
    stopPick();
    runSeq++;
    delete window.__tv;
  };
}

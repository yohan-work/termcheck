/* 패널별 단어 검색 — DOM을 바꾸지 않고 CSS Highlight API로 칠한다(대조 표시 span과 겹쳐도 안전).
 * 대조 표시로 글자가 여러 span에 나뉘어 있어도 이어 붙여 찾는다. 띄어쓰기는 공백 종류·개수와 상관없이 맞춘다. */

type HL = { highlights: Map<string, unknown> };
type Win = Window & { CSS?: typeof CSS & Partial<HL>; Highlight?: new (...r: Range[]) => unknown };

export interface FinderUI { input: HTMLInputElement; count: HTMLElement; prev: HTMLButtonElement; next: HTMLButtonElement }

const SKIP = 'script,style,noscript,template,.tvbadge,.__tv-mk,.tvruler';

export function createFinder(getRoot: () => Element | null | undefined, ui: FinderUI, onJump?: () => void) {
  let ranges: Range[] = [], cur = -1, timer = 0;

  const winOf = (root: Element) => root.ownerDocument.defaultView as Win | null;
  function paint(root: Element | null | undefined) {
    const w = root && winOf(root);
    const reg = w?.CSS?.highlights;
    if (!w || !reg || !w.Highlight) return;
    if (!ranges.length) { reg.delete('tvfind'); reg.delete('tvfindcur'); return; }
    reg.set('tvfind', new w.Highlight(...ranges));
    if (cur >= 0) reg.set('tvfindcur', new w.Highlight(ranges[cur])); else reg.delete('tvfindcur');
  }
  function label() {
    const q = ui.input.value.trim();
    ui.count.textContent = !q ? '' : ranges.length ? `${cur + 1}/${ranges.length}` : '없음';
    ui.count.classList.toggle('none', !!q && !ranges.length);
    ui.prev.disabled = ui.next.disabled = ranges.length < 1;
  }
  function search(keepPos = false) {
    const root = getRoot(), q = ui.input.value.trim();
    const before = keepPos && cur >= 0 ? ranges[cur] : null;
    ranges = []; cur = -1;
    if (root && q) {
      const nodes: Text[] = [], starts: number[] = [];
      let text = '';
      const tw = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: n => (n.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
      });
      for (let n = tw.nextNode() as Text | null; n; n = tw.nextNode() as Text | null) { nodes.push(n); starts.push(text.length); text += n.data; }
      const re = new RegExp(q.split(/\s+/).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'gi');
      const at = (pos: number, end: boolean): [Text, number] => { // 글자 위치 → (텍스트 노드, 오프셋)
        let lo = 0, hi = nodes.length - 1;
        while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] < pos || (!end && starts[m] === pos)) lo = m; else hi = m - 1; }
        return [nodes[lo], pos - starts[lo]];
      };
      for (let m = re.exec(text); m && ranges.length < 2000; m = re.exec(text)) {
        if (!m[0]) { re.lastIndex++; continue; }
        const [sn, so] = at(m.index, false), [en, eo] = at(m.index + m[0].length, true);
        const el = sn.parentElement;
        if (!el || !el.getClientRects().length) continue; // 숨겨진 글자(닫힌 팝업 등)는 건너뜀
        const r = root.ownerDocument.createRange();
        r.setStart(sn, so); r.setEnd(en, eo);
        ranges.push(r);
      }
      if (before) cur = ranges.findIndex(r => r.startContainer === before.startContainer && r.startOffset === before.startOffset);
    }
    paint(root); label();
  }
  function go(d: number) {
    if (!ranges.length) return search();
    cur = (cur + d + ranges.length) % ranges.length;
    const root = getRoot();
    paint(root); label();
    ranges[cur].startContainer.parentElement?.scrollIntoView({ block: 'center' });
    onJump?.();
  }

  ui.input.addEventListener('input', () => { clearTimeout(timer); timer = window.setTimeout(() => { search(); if (ranges.length) go(1); }, 150); });
  ui.input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); if (!ranges.length) search(); go(e.shiftKey ? -1 : 1); }
    else if (e.key === 'Escape') { ui.input.value = ''; search(); ui.input.blur(); }
  });
  ui.prev.onclick = () => go(-1);
  ui.next.onclick = () => go(1);
  label();

  /** 대조를 다시 해 글자 노드가 바뀌었을 때 같은 검색어로 다시 찾는다 */
  return { refresh: () => { if (ui.input.value.trim()) search(true); else { ranges = []; cur = -1; paint(getRoot()); label(); } } };
}

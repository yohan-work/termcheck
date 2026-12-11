/* 비교 엔진을 Web Worker에서 실행해 긴 약관에서도 화면이 멈추지 않게 한다. Worker를 쓸 수 없으면 메인 스레드에서 실행. */
import { diffAll, type DiffInput, type DiffResult } from './diff';

interface Pending { a: DiffInput; b: DiffInput; resolve: (r: DiffResult) => void }

let worker: Worker | null = null;
let broken = false;
let seq = 0;
const pending = new Map<number, Pending>();

function getWorker(): Worker | null {
  if (broken || typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./diff.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    broken = true;
    return null;
  }
  worker.onmessage = (e: MessageEvent<{ id: number; r: DiffResult }>) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    p.resolve(e.data.r);
  };
  worker.onerror = () => {
    // Worker가 죽으면 남은 작업은 메인 스레드에서 끝낸다
    broken = true;
    worker?.terminate();
    worker = null;
    for (const p of pending.values()) p.resolve(diffAll(p.a, p.b));
    pending.clear();
  };
  return worker;
}

const pick = (S: DiffInput): DiffInput => ({ cp: S.cp, tok: S.tok, tokens: S.tokens });

export function computeDiff(A: DiffInput, B: DiffInput): Promise<DiffResult> {
  const a = pick(A), b = pick(B), w = getWorker();
  if (!w) return Promise.resolve(diffAll(a, b));
  return new Promise(resolve => {
    const id = ++seq;
    pending.set(id, { a, b, resolve });
    w.postMessage({ id, a, b });
  });
}

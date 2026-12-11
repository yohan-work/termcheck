import { diffAll, type DiffInput } from './diff';

interface Req { id: number; a: DiffInput; b: DiffInput }

const ctx = self as unknown as { onmessage: ((e: MessageEvent<Req>) => void) | null; postMessage(m: unknown, t: Transferable[]): void };

ctx.onmessage = e => {
  const { id, a, b } = e.data;
  const r = diffAll(a, b);
  ctx.postMessage({ id, r }, [r.a2b.buffer, r.b2a.buffer, r.ga.buffer, r.gb.buffer]);
};

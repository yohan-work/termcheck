/* 마지막 입력값을 이 브라우저(IndexedDB)에만 보관 — 결과 화면에서 새로고침해도 같은 결과를 다시 띄우기 위함. 서버로 보내지 않는다. */

export interface Saved {
  docx: ArrayBuffer | null; wordName: string; textW: string;
  html: string; htmlName: string;
  opts: Record<string, boolean | string>;
}

const DB = 'termcheck', STORE = 'last', KEY = 'inputs';

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((res, rej) => {
      const q = fn(db.transaction(STORE, mode).objectStore(STORE));
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
    });
  } finally { db.close(); }
}

/** 실패해도(사생활 보호 모드 등) 조용히 넘어간다 */
export async function saveInputs(v: Saved) {
  try { await tx('readwrite', s => s.put(v, KEY)); } catch { /* 저장 불가 — 새로고침 시 입력 화면부터 */ }
}
export async function loadInputs(): Promise<Saved | null> {
  try { return (await tx<Saved | undefined>('readonly', s => s.get(KEY))) ?? null; } catch { return null; }
}

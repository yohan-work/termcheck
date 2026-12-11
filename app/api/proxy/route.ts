/*
 * 다른 사이트의 HTML을 대신 받아 온다 (브라우저 보안(CORS) 때문에 웹페이지가 다른 사이트를 직접 읽을 수 없어서 필요).
 * 사내 테스트 서버도 읽어야 하므로 사설 주소를 막지 않는다 → 이 컴퓨터(127.0.0.1)에서만 열어 둘 것.
 * 외부에 배포하려면 TERMCHECK_ALLOW_REMOTE=1 을 명시해야 동작한다.
 *
 * 내 PC 도우미 모드: 배포된 화면(예: https://termcheck-chi.vercel.app)이 사용자 PC에서 돌고 있는 이 서버
 * (http://127.0.0.1:8765)에 URL을 대신 읽어 달라고 요청할 수 있다. 사내망 주소를 다른 사이트가 읽어 가지
 * 못하도록, TERMCHECK_ALLOWED_ORIGINS(쉼표 구분)에 적힌 주소에서 온 요청만 받는다.
 */
import http from 'node:http';
import https from 'node:https';
import type { NextRequest } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX = 30 * 1024 * 1024;
const TIMEOUT = 20_000;
const MAX_REDIRECTS = 10;
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8',
  'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8',
};
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const ALLOWED_ORIGINS = new Set(
  (process.env.TERMCHECK_ALLOWED_ORIGINS ?? 'https://termcheck-chi.vercel.app').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean),
);

/** 요청한 화면의 주소(Origin) 확인: 없음(같은 주소의 GET) 또는 자기 자신 → 허용, 허용 목록 → CORS 헤더 부여, 그 외 → 거부 */
function originCheck(req: NextRequest): { ok: boolean; headers: Record<string, string> } {
  const origin = req.headers.get('origin');
  if (!origin || origin === req.nextUrl.origin) return { ok: true, headers: {} };
  if (!ALLOWED_ORIGINS.has(origin)) return { ok: false, headers: {} };
  return { ok: true, headers: { 'Access-Control-Allow-Origin': origin, 'Access-Control-Expose-Headers': 'X-Final-Url, X-Charset', 'Vary': 'Origin' } };
}

class FetchError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

interface Fetched { body: Buffer; charset: string; final: string }

function get(url: URL, insecure: boolean, hops = 0): Promise<Fetched> {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === 'https:' ? https : http;
    const req = mod.get(url, { headers: HEADERS, rejectUnauthorized: !insecure }, res => {
      const code = res.statusCode ?? 0, loc = res.headers.location;
      if (code >= 300 && code < 400 && loc) {
        res.resume();
        if (hops >= MAX_REDIRECTS) return reject(new FetchError(502, '리다이렉트가 너무 많습니다.'));
        const next = new URL(loc, url);
        if (next.protocol !== 'http:' && next.protocol !== 'https:') return reject(new FetchError(400, 'http:// 또는 https:// 주소만 가능합니다.'));
        return resolve(get(next, insecure, hops + 1));
      }
      if (code < 200 || code >= 300) {
        res.resume();
        return reject(new FetchError(502, `사이트가 오류를 돌려줬습니다: HTTP ${code}`));
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (c: Buffer) => {
        size += c.length;
        if (size > MAX) { req.destroy(); reject(new FetchError(413, '페이지가 너무 큽니다.')); return; }
        chunks.push(c);
      });
      res.on('end', () => {
        const m = /charset\s*=\s*["']?([^;"'\s]+)/i.exec(res.headers['content-type'] ?? '');
        resolve({ body: Buffer.concat(chunks), charset: m ? m[1] : '', final: url.href });
      });
      res.on('error', reject);
    });
    req.setTimeout(TIMEOUT, () => req.destroy(new FetchError(504, '응답 시간이 초과되었습니다.')));
    req.on('error', reject);
  });
}

function err(status: number, msg: string, extra: Record<string, string> = {}) {
  return new Response(msg, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });
}

/** 배포된 화면 → 내 PC(127.0.0.1) 요청 전에 브라우저가 보내는 사전 확인 (CORS·로컬 네트워크 접근) */
export function OPTIONS(req: NextRequest) {
  const o = originCheck(req);
  if (!o.ok || !o.headers['Access-Control-Allow-Origin']) return new Response(null, { status: 403 });
  return new Response(null, {
    status: 204,
    headers: { ...o.headers, 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Max-Age': '600' },
  });
}

export async function GET(req: NextRequest) {
  const o = originCheck(req);
  if (!o.ok) return err(403, '허용되지 않은 화면에서 온 요청입니다.');
  const cors = o.headers;
  const host = (req.headers.get('host') ?? '').replace(/:\d+$/, '');
  if (!LOCAL_HOSTS.has(host) && process.env.TERMCHECK_ALLOW_REMOTE !== '1') {
    return err(403, '이 기능은 로컬(localhost)에서만 사용할 수 있습니다.', cors);
  }
  const raw = req.nextUrl.searchParams.get('url') ?? '';
  let target: URL;
  try { target = new URL(raw); } catch { return err(400, 'http:// 또는 https:// 주소만 가능합니다.', cors); }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') return err(400, 'http:// 또는 https:// 주소만 가능합니다.', cors);
  const insecure = req.nextUrl.searchParams.get('insecure') === '1';

  try {
    const r = await get(target, insecure);
    return new Response(new Uint8Array(r.body), {
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Final-Url': encodeURIComponent(r.final),
        'X-Charset': r.charset,
        'Cache-Control': 'no-store',
        ...cors,
      },
    });
  } catch (e) {
    if (e instanceof FetchError) return err(e.status, e.message, cors);
    const code = (e as NodeJS.ErrnoException).code ?? '';
    if (/CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO_VERIFY/.test(code)) {
      return err(502, `인증서 오류: ${(e as Error).message}. 사내 테스트 서버라면 "인증서 무시"를 켜고 다시 시도하세요.`, cors);
    }
    return err(502, `불러오지 못했습니다: ${(e as Error).message}`, cors);
  }
}

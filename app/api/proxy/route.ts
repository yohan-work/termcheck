/*
 * 다른 사이트의 HTML을 대신 받아 온다 (브라우저 보안(CORS) 때문에 웹페이지가 다른 사이트를 직접 읽을 수 없어서 필요).
 * 사내 테스트 서버도 읽어야 하므로 사설 주소를 막지 않는다 → 이 컴퓨터(127.0.0.1)에서만 열어 둘 것.
 * 외부에 배포하려면 TERMCHECK_ALLOW_REMOTE=1 을 명시해야 동작한다.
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

function err(status: number, msg: string) {
  return new Response(msg, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
}

export async function GET(req: NextRequest) {
  const host = (req.headers.get('host') ?? '').replace(/:\d+$/, '');
  if (!LOCAL_HOSTS.has(host) && process.env.TERMCHECK_ALLOW_REMOTE !== '1') {
    return err(403, '이 기능은 로컬(localhost)에서만 사용할 수 있습니다.');
  }
  const raw = req.nextUrl.searchParams.get('url') ?? '';
  let target: URL;
  try { target = new URL(raw); } catch { return err(400, 'http:// 또는 https:// 주소만 가능합니다.'); }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') return err(400, 'http:// 또는 https:// 주소만 가능합니다.');
  const insecure = req.nextUrl.searchParams.get('insecure') === '1';

  try {
    const r = await get(target, insecure);
    return new Response(new Uint8Array(r.body), {
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Final-Url': encodeURIComponent(r.final),
        'X-Charset': r.charset,
        'Cache-Control': 'no-store',
      },
    });
  } catch (e) {
    if (e instanceof FetchError) return err(e.status, e.message);
    const code = (e as NodeJS.ErrnoException).code ?? '';
    if (/CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO_VERIFY/.test(code)) {
      return err(502, `인증서 오류: ${(e as Error).message}. 사내 테스트 서버라면 "인증서 무시"를 켜고 다시 시도하세요.`);
    }
    return err(502, `불러오지 못했습니다: ${(e as Error).message}`);
  }
}

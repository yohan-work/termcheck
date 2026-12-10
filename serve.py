#!/usr/bin/env python3
"""약관 검증기 로컬 서버.

  python3 serve.py         → http://localhost:8765 을 브라우저로 엽니다.

- terms-verifier.html 을 제공하고,
- /proxy?url=... 로 다른 사이트의 HTML을 대신 받아 옵니다
  (브라우저 보안(CORS) 때문에 웹페이지가 다른 사이트를 직접 읽을 수 없어서 필요).
- 이 컴퓨터(127.0.0.1)에서만 접속됩니다. 표준 라이브러리만 사용합니다.
"""
import http.server, os, sys, ssl, urllib.parse, urllib.request, urllib.error

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
ROOT = os.path.dirname(os.path.abspath(__file__))
MAX = 30 * 1024 * 1024


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        if u.path == '/':
            self.send_response(302); self.send_header('Location', '/terms-verifier.html'); self.end_headers(); return
        if u.path != '/proxy':
            return super().do_GET()
        target = (urllib.parse.parse_qs(u.query).get('url') or [''])[0]
        if urllib.parse.urlparse(target).scheme not in ('http', 'https'):
            return self.err(400, 'http:// 또는 https:// 주소만 가능합니다.')
        insecure = 'insecure=1' in u.query
        ctx = ssl._create_unverified_context() if insecure else None
        req = urllib.request.Request(target, headers={
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8',
            'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8'})
        try:
            with urllib.request.urlopen(req, timeout=20, context=ctx) as r:
                body = r.read(MAX + 1)
                if len(body) > MAX:
                    return self.err(413, '페이지가 너무 큽니다.')
                cs = r.headers.get_content_charset() or ''
                final = r.geturl()
        except urllib.error.HTTPError as e:
            return self.err(502, f'사이트가 오류를 돌려줬습니다: HTTP {e.code}')
        except ssl.SSLError as e:
            return self.err(502, f'인증서 오류: {e}. 사내 테스트 서버라면 "인증서 무시"를 켜고 다시 시도하세요.')
        except Exception as e:
            return self.err(502, f'불러오지 못했습니다: {e}')
        self.send_response(200)
        self.send_header('Content-Type', 'text/plain; charset=binary')
        self.send_header('X-Final-Url', urllib.parse.quote(final, safe=':/?&=#%'))
        self.send_header('X-Charset', cs)
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        if not self.path.startswith('/proxy'):
            self.send_header('Cache-Control', 'no-store')  # 도구를 고친 뒤 예전 파일이 뜨지 않도록
        super().end_headers()

    def err(self, code, msg):
        b = msg.encode('utf-8')
        self.send_response(code); self.send_header('Content-Type', 'text/plain; charset=utf-8'); self.end_headers(); self.wfile.write(b)

    def log_message(self, fmt, *a):
        sys.stderr.write('  ' + (fmt % a) + '\n')


if __name__ == '__main__':
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), H)
    print(f'약관 검증기: http://localhost:{PORT}  (종료: Ctrl+C)')
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass

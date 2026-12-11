# 약관 검증기 (termcheck)

Word(.docx) 원문과 실제 화면(URL/HTML)의 글자를 문장 단위로 대조하는 도구입니다.
판정은 AI·OCR 없이 글자 완전 일치 비교로만 내립니다.

## 실행

```bash
npm install
npm run dev          # 개발: http://localhost:8765
# 또는
npm run build && npm start   # 배포용 빌드로 실행
```

서버는 127.0.0.1 에서만 열립니다. URL 불러오기(`/api/proxy`)는 사내 테스트 서버도 읽을 수 있도록
주소를 제한하지 않으므로, 외부에 공개 배포하지 마세요. (localhost가 아닌 Host로 들어온 요청은 거부되며,
꼭 필요하면 `TERMCHECK_ALLOW_REMOTE=1` 로 해제합니다.)

## 사용법

1. 왼쪽에 .docx 파일을 끌어놓거나 Word 본문을 붙여넣습니다.
2. 오른쪽에 약관 페이지 URL을 넣고 Enter (또는 HTML 붙여넣기).
3. "검증 실행" → "🎯 화면에서 범위 클릭"으로 약관 영역만 지정합니다.
4. 문장마다 Word·화면 양쪽에 ✓/✗가 표시되고, 오른쪽에 문장별 대조 기록이 쌓입니다.

## 구조

| 경로 | 역할 |
| --- | --- |
| `app/page.tsx`, `components/Verifier.tsx` | 화면 (정적 HTML로 미리 렌더링) |
| `app/api/proxy/route.ts` | URL 대신 받아오기 (기존 `serve.py` 대체) |
| `lib/verifier/docx.ts` | .docx 해제·용지 모양 재현 (의존성 없음) |
| `lib/verifier/text.ts` | 화면 글자 수집·정규화 |
| `lib/verifier/diff.ts` | Myers diff + 자체 검증 (DOM 없음) |
| `lib/verifier/diff.worker.ts`, `diffClient.ts` | 비교를 Web Worker에서 실행 |
| `lib/verifier/controller.ts` | 대조 표시·실시간 재생·범위 선택 |
| `legacy/` | 이전 단일 HTML 버전과 `serve.py` (참고용) |

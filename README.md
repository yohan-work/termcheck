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

1. **① Word 원문** — .docx 파일을 끌어놓거나, "텍스트 붙여넣기" 탭에서 본문을 붙여넣습니다.
2. **② 약관 화면** — URL을 넣고 Enter (또는 HTML 파일·HTML 붙여넣기 탭). 두 카드에 "✓ 준비됨"이 뜨면 준비 완료.
3. 필요하면 "비교 규칙"을 펼쳐 조정한 뒤 **검증 실행 →** 을 누르면 결과 화면으로 넘어갑니다.
4. 결과 화면은 Word 원문 | 화면 | 사이드바(진행·현재 문장·기록)로 나뉩니다. "🎯 범위 클릭"으로 약관 영역만 지정하고,
   문장마다 양쪽에 ✓/✗가 표시됩니다. 사이드바는 무채색이며 빨간색은 불일치에만 씁니다. Word 원문 패널은 접을 수 있습니다.
5. "← 입력으로 돌아가기"(또는 브라우저 뒤로 가기)로 입력을 고쳐 다시 실행할 수 있습니다. 입력값은 유지됩니다.

## 비교 규칙 (기본값)

- **띄어쓰기는 검사**합니다. 연속 공백은 한 칸으로 봅니다. HTML 소스 속 줄바꿈은 화면에서 한 칸으로 보이므로 띄어쓰기로 취급합니다.
- **줄바꿈·탭은 무시**합니다. 문단·표 칸 경계, `<br>`, `pre` 계열 줄바꿈, Word 탭이 대상이며, 그 옆에 붙은 공백도 함께 무시합니다.
- 두 규칙 모두 입력 화면의 "비교 규칙"에서 바꿀 수 있습니다.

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

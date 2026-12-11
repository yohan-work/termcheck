<h1 align="center">termcheck</h1>

<p align="center">
  <b>Word 원문과 실제 웹 화면, 글자 하나까지 같은지 대조하는 약관 검증기.</b><br/>
  .docx와 URL만 넣으면 문장 단위로 띄어쓰기·번호·문구·서식 차이를 찾아 수정 요청 표로 정리합니다. AI·OCR 없이 완전 일치로만 판정합니다.
</p>

<p align="center">
  <a href="package.json"><img alt="version" src="https://img.shields.io/github/package-json/v/yohan-work/termcheck?label=version&color=orange"></a>
  <a href="https://github.com/yohan-work/termcheck/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/yohan-work/termcheck/ci.yml?branch=main&label=CI&logo=github"></a>
  <a href="LICENSE"><img alt="license" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <a href="https://nextjs.org"><img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-black?logo=next.js"></a>
  <a href="#-동작-원리"><img alt="AI·OCR free" src="https://img.shields.io/badge/AI%C2%B7OCR-free-6f42c1"></a>
</p>

<p align="center">
  <a href="README.en.md">English</a> · <a href="README.md">한국어</a> · <a href="https://termcheck-chi.vercel.app"><b>라이브 데모</b></a>
</p>

<p align="center">
  <img src="docs/assets/demo.gif" alt="termcheck 데모: Word 원문과 약관 페이지를 넣고 검증을 실행하면 문장마다 ✓/✗가 표시되고, 범위를 클릭으로 지정한 뒤 수정 요청 정리 표를 연다" width="100%">
</p>

<p align="center"><sub>데모는 가상 회사 "모아마켓" 약관으로 녹화했습니다 — <a href="docs/demo">docs/demo</a>의 같은 파일로 바로 따라 해 볼 수 있어요.</sub></p>

---

## 왜 termcheck인가?

약관 문구가 바뀌면 누군가는 Word 파일과 웹 화면을 나란히 띄워 놓고 눈으로 한 줄씩 대조합니다.
띄어쓰기 한 칸, `①`과 `1.`의 차이, 빠진 쉼표 하나는 사람 눈에 잘 걸리지 않지만 법무 검토에서는 그대로 지적 사항이 됩니다.

termcheck는 이 작업을 **1,500문장 기준 약 0.4초**에 끝내고, 다른 곳만 빨간색으로 보여 줍니다.

| 눈으로 대조 | termcheck |
| --- | --- |
| 문단이 길수록 놓침 | 글자 단위 Myers diff + 자체 검증 |
| 자동번호·CSS 번호는 비교 불가 | Word `w:numPr`·HTML `<ol>`·CSS `counter()`까지 재현해 비교 |
| 결과를 다시 정리해 전달 | "수정 요청 정리" 표를 복사·엑셀·CSV로 바로 전달 |
| AI 요약은 근거가 불분명 | AI·OCR 없음 — 같은 입력이면 항상 같은 결과 |

## ✨ 기능

- **문장 단위 대조** — Word 원문 | 화면 | 사이드바 3단 화면, 문장마다 ✓/✗ 표시와 실시간 재생
- **정확한 판정** — 단어→글자 2단계 Myers diff, 결과를 원문에 되짚어 보는 자체 검증
- **.docx 직접 해석** — 외부 라이브러리 없이 zip·XML을 풀어 자동번호, 표, 스타일, 용지 모양까지 재현
- **화면 그대로** — URL·HTML 파일·붙여넣기·북마크 캡처, CSS `::before`/`counter()` 글자까지 반영
- **🎯 범위 클릭** — 메뉴·푸터를 빼고 약관 영역만 클릭으로 지정
- **서식 비교** — 굵게·밑줄·글자색 차이를 글자 판정과 따로 모아 보기
- **수정 요청 정리** — 위치(`붙임 N 제N조 ②항 3호`)·구분·현재/수정안 표, 텍스트·엑셀·CSV 내보내기
- **찾기 · 스크롤 같이** — 패널별 검색, 짝지어진 문장끼리 스크롤 동기화
- **개인정보 보호** — 원문은 브라우저(IndexedDB)에만 저장, 서버로 보내지 않음
- **빠름** — 비교는 Web Worker에서, DOM 갱신은 읽기/쓰기 2단계 배치로

<table>
  <tr>
    <td width="50%"><img src="docs/assets/result.png" alt="결과 화면: Word 원문, 화면, 사이드바 3단"></td>
    <td width="50%"><img src="docs/assets/report.png" alt="수정 요청 정리 표"></td>
  </tr>
  <tr>
    <td align="center"><sub>문장마다 ✓/✗ · 다른 글자만 빨간색</sub></td>
    <td align="center"><sub>수정 요청 정리 — 위치·구분·현재/수정안</sub></td>
  </tr>
</table>

## 🚀 빠른 시작

> 요구 사항: Node.js 20.9 이상 (권장 22, `.nvmrc` 참고)

```bash
git clone https://github.com/yohan-work/termcheck.git
cd termcheck
npm install
npm run dev          # http://localhost:8765
```

배포용 빌드로 실행하려면:

```bash
npm run build && npm start
```

설치 없이 써 보려면 [라이브 데모](https://termcheck-chi.vercel.app)를 여세요. 예시 파일은 [`docs/demo/sample-terms.docx`](docs/demo/sample-terms.docx)와 [`sample-terms.html`](docs/demo/sample-terms.html)에 있습니다.
배포된 화면에서는 공개 URL과 파일·붙여넣기 입력이 동작하고, 사내·로컬 주소는 [아래 방법](#로컬사내-페이지-가져오기-배포-환경)으로 불러옵니다.

> [!WARNING]
> URL 불러오기(`/api/proxy`)는 사내 테스트 서버도 읽을 수 있도록 주소를 제한하지 않습니다.
> 서버는 `127.0.0.1`에서만 열리고 localhost가 아닌 Host 요청은 거부합니다. 공개 서버에 프록시를 켜서 배포하지 마세요.
> 자세한 내용은 [SECURITY.md](SECURITY.md)를 보세요.

## 📖 사용법

1. **① Word 원문** — .docx 파일을 끌어놓거나, "텍스트 붙여넣기" 탭에서 본문을 붙여넣습니다.
2. **② 약관 화면** — URL을 넣고 Enter (또는 로컬·사내 / HTML 파일 / 붙여넣기 탭). 두 카드에 "✓ 준비됨"이 뜨면 준비 완료.
3. 필요하면 "비교 규칙"을 펼쳐 조정한 뒤 **검증 실행 →** 을 누릅니다.
4. 결과 화면에서 "🎯 범위 클릭"으로 약관 영역만 지정하고, 문장마다 양쪽에 표시된 ✓/✗를 확인합니다.
5. 사이드바의 **수정 요청 정리 보기**로 결과를 표로 모아 담당자에게 전달합니다.

## 🔍 동작 원리

```
.docx ──▶ zip 해제 · XML 파싱 ──▶ 자동번호·표·스타일 재현 ──┐
                                                          ├─▶ 글자 수집 · 정규화 ─▶ Web Worker: Myers diff (단어 → 글자) ─▶ 자체 검증 ─▶ 표시 · 재생 · 보고서
URL/HTML ─▶ 프록시 · 인코딩 판별 ─▶ sandbox iframe 렌더링 ──┘
```

판정 규칙은 단순하고 공개되어 있습니다. 띄어쓰기는 검사하고(연속 공백은 한 칸), 줄바꿈·탭·문단 경계는 무시합니다.
모든 규칙은 입력 화면의 "비교 규칙"에서 바꿀 수 있습니다. 자세한 규칙은 [아래](#비교-규칙-기본값)를 보세요.

## 📚 자세한 사용법

### 로컬·사내 페이지 가져오기 (배포 환경)

배포된 사이트(예: Vercel)의 서버는 사용자 PC의 `localhost`나 사내망에 접속할 수 없고, `/api/proxy`도 기본으로 꺼져 있습니다.

#### 방법 1 — 내 PC 도우미 (URL 칸에 바로 입력)

내 PC에서 이 프로젝트를 실행해 두면(`npm run dev`, 127.0.0.1:8765), 배포된 화면의 URL 칸에 로컬·사내 주소를 넣기만 해도
배포된 화면 → 내 PC의 termcheck(`/api/proxy`) → 대상 페이지 순서로 읽어 옵니다.

- 처음 한 번, Chrome이 **"로컬 네트워크의 기기에 액세스"** 허용을 묻습니다. 「허용」을 눌러 주세요.
- 도우미는 `TERMCHECK_ALLOWED_ORIGINS`(쉼표 구분, 기본 `https://termcheck-chi.vercel.app`)에 적힌 화면의 요청만 받습니다.
  다른 사이트가 도우미를 통해 사내망을 읽어 가지 못하게 하기 위해서입니다. 배포 주소가 바뀌면 이 값을 맞춰 주세요.
- 불러오기 순서: (로컬 실행 시) 자기 서버 / (배포 화면) 도우미 → 브라우저 직접 읽기(대상이 CORS를 허용할 때만) → 실패 시 안내.

#### 방법 2 — 북마크 (설치 없이)

"로컬·사내" 탭에서는 **사용자의 브라우저가 연 페이지를 그대로** 가져옵니다.

1. "📥 termcheck로 보내기" 버튼을 북마크바로 끌어다 놓습니다 (처음 한 번).
2. 주소를 넣고 "열기" → 새 탭에서 약관이 보이면 북마크를 누릅니다.
3. 렌더링된 HTML(스크립트 제외)이 `postMessage`로 termcheck 탭에 들어옵니다. 로그인이 필요하거나 자바스크립트로 그리는 페이지도 됩니다.

termcheck는 자기가 연 창(또는 자기를 연 창)에서 온 메시지만 받습니다. 북마크는 termcheck가 열려 있던 주소(origin)로만 보냅니다.
termcheck 없이 연 페이지에서 북마크를 누르면 termcheck를 새 탭으로 열어 보냅니다 (이때는 Word 원문을 다시 넣어야 합니다).

### 비교 규칙 (기본값)

- **띄어쓰기는 검사**합니다. 연속 공백은 한 칸으로 봅니다. HTML 소스 속 줄바꿈은 화면에서 한 칸으로 보이므로 띄어쓰기로 취급합니다.
- **줄바꿈·탭은 무시**합니다. 문단·표 칸 경계, `<br>`, `pre` 계열 줄바꿈, Word 탭이 대상이며, 그 옆에 붙은 공백도 함께 무시합니다.
- 두 규칙 모두 입력 화면의 "비교 규칙"에서 바꿀 수 있습니다.
- **Word 자동번호** 뒤 구분 문자는 번호 서식(`w:suff`)을 따릅니다. 탭(기본)은 칸 맞춤이라 화면이 "①항목"이든 "① 항목"이든 일치로 봅니다. 띄어쓰기 서식일 때만 띄어쓰기를 검사합니다.
- **화면의 CSS 글자**도 비교합니다. `<ol>`/`<li>` 목록 번호(1. ① 가. 등)와 `::before`/`::after`의 문자열은 대조 직전에 실제 글자로 바꿔 넣습니다.
  `counter()`·`counters()` 번호도 계산해 넣습니다. 사용자 정의 번호 모양처럼 확정할 수 없는 것은 빼고, 안내에 개수를 표시합니다.

### 찾기 · 스크롤 같이

- Word 원문·화면 패널마다 검색창이 있습니다. 입력하면 바로 찾아 칠하고, Enter(다음)·Shift+Enter(이전)·Esc(지우기)로 이동합니다.
  대조 표시로 글자가 나뉘어 있어도 이어서 찾고, 띄어쓰기는 공백 종류·개수와 상관없이 맞춥니다. 숨겨진 글자는 건너뜁니다.
- **스크롤 같이**(기본 켜짐): 한쪽을 스크롤하면 비교 결과로 짝지어진 같은 문장이 다른 쪽에서도 같은 높이에 오도록 따라갑니다.
  재생 중이나 불일치로 이동할 때는 양쪽을 함께 옮기므로 잠시 멈춥니다.

### 새로고침

마지막으로 대조한 입력값(Word 원문·화면 HTML·비교 규칙)은 이 브라우저(IndexedDB)에만 저장됩니다. 서버로는 보내지 않습니다.
결과 화면에서 새로고침하면 같은 대조를 다시 실행해 결과 화면에 머물고(재생 없이 바로 결과), 입력 화면에서 새로고침하면 입력값이 채워진 채로 열립니다.
다른 대조를 실행하면 덮어씁니다.

### 수정 요청 정리

대조가 끝나면 사이드바의 **수정 요청 정리 보기**로 결과를 한 표에 모아 볼 수 있습니다.

| 위치 | 구분 | 현재 화면 | 원문대로 수정 |
|---|---|---|---|
| 붙임1 제17조(판매원의 의무) ②항 9호 | 띄어쓰기 | 지켜야할 | 지켜야 할 |
| 붙임7 · 표 ‘배송’ 행 ‘보유 이용기간’ 열 | 서식 | 계약 종료 시까지 (서식 없음) | 굵게·밑줄 적용 |

- 위치는 Word 원문 문단의 `붙임 N`·`제N조(제목)`·`①`·`N.`·`가.`와 표의 행·열 머리글로 자동으로 찾습니다.
- 구분: 띄어쓰기 / 번호 / 문구 / 빠진 글자 / 불필요한 글자 / 서식. 바뀐 부분은 어절 단위로 넓혀 보여 줍니다.
- **텍스트 복사**(메신저·메일용 한 줄씩), **엑셀용 복사**(시트에 붙여넣기), **CSV 저장**. 행을 누르면 해당 위치로 이동합니다.

### 서식 비교 (굵게·밑줄·글자색)

글자가 일치한 자리끼리 서식을 비교해 사이드바 "서식" 탭에 따로 모읍니다. 글자 판정과는 별개입니다.

- 굵게: 글자 두께 600 이상. 밑줄: `text-decoration: underline`(조상 포함), 인라인 요소의 아래 테두리.
- 글자색: 채도가 있으면 "색 글자", 무채색인데 밝으면 "연한 글자"(회색). 검정·진회색 차이는 보지 않습니다.
- Word 쪽은 글자·문단·표 스타일(첫 행·첫 열 등 조건부 서식 포함)을 반영합니다. 자동번호(재현값)는 비교하지 않습니다.
- Word 원문을 텍스트로 붙여넣으면 서식 정보가 없으므로 비교하지 않습니다 (.docx로 넣어 주세요).

## 🗂 프로젝트 구조

| 경로 | 역할 |
| --- | --- |
| `app/page.tsx`, `components/Verifier.tsx` | 화면 (정적 HTML로 미리 렌더링) |
| `app/api/proxy/route.ts` | URL 대신 받아오기 (로컬 전용 프록시) |
| `lib/verifier/docx.ts` | .docx 해제·용지 모양 재현 (의존성 없음) |
| `lib/verifier/text.ts` | 화면 글자 수집·정규화 |
| `lib/verifier/diff.ts` | Myers diff + 자체 검증 (DOM 없음) |
| `lib/verifier/diff.worker.ts`, `diffClient.ts` | 비교를 Web Worker에서 실행 |
| `lib/verifier/controller.ts` | 대조 표시·실시간 재생·범위 선택 |
| `lib/verifier/report.ts` | 수정 요청 정리 표 |
| `lib/verifier/persist.ts` | 브라우저 저장(IndexedDB) |
| `docs/demo/` | 데모용 예시 Word·HTML (가상 회사) |
| `legacy/` | 이전 단일 HTML 버전과 `serve.py` (참고용) |

## ⚙️ 환경 변수

| 이름 | 기본값 | 설명 |
| --- | --- | --- |
| `TERMCHECK_ALLOW_REMOTE` | (없음) | `1`이면 localhost가 아닌 Host의 프록시 요청도 받습니다. 공개 배포에는 쓰지 마세요. |
| `TERMCHECK_ALLOWED_ORIGINS` | `https://termcheck-chi.vercel.app` | 내 PC 도우미가 요청을 받아 줄 화면 주소(쉼표 구분) |

## 🛣 로드맵

- [ ] diff·정규화 단위 테스트
- [ ] PDF 원문 입력
- [ ] 여러 페이지 일괄 대조
- [ ] 영어 UI

아이디어가 있다면 [이슈](https://github.com/yohan-work/termcheck/issues/new/choose)로 남겨 주세요.

## 🤝 기여하기

버그 제보, 기능 제안, PR 모두 환영합니다. 시작하기 전에 [CONTRIBUTING.md](CONTRIBUTING.md)와 [행동 강령](CODE_OF_CONDUCT.md)을 읽어 주세요.
보안 문제는 공개 이슈 대신 [SECURITY.md](SECURITY.md)의 절차로 알려 주세요.

## ⭐ Star History

termcheck가 시간을 아껴 줬다면 ⭐ 하나로 응원해 주세요.

[![Star History Chart](https://api.star-history.com/svg?repos=yohan-work/termcheck&type=Date)](https://star-history.com/#yohan-work/termcheck&Date)

## 📄 라이선스

[MIT](LICENSE) © yohan-work and termcheck contributors

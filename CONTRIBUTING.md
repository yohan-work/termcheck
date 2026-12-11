# termcheck에 기여하기

관심 가져 주셔서 고맙습니다! 버그 제보, 문서 개선, 기능 제안, 코드 기여 모두 환영합니다.
이슈와 PR은 한국어·영어 모두 괜찮습니다. (Issues and PRs may be written in English or Korean.)

참여하는 모든 분은 [행동 강령](CODE_OF_CONDUCT.md)을 따라 주세요.

## 이슈 남기기

- **버그**: [버그 제보 템플릿](https://github.com/yohan-work/termcheck/issues/new?template=bug_report.yml)을 써 주세요.
  가능하면 문제를 재현할 수 있는 **최소한의** .docx와 HTML을 첨부해 주세요.
  ⚠️ 실제 회사 약관·내부 URL·개인정보가 들어 있는 파일은 올리지 말고, 문제 부분만 남긴 예시로 바꿔 주세요.
- **기능 제안**: [기능 제안 템플릿](https://github.com/yohan-work/termcheck/issues/new?template=feature_request.yml)으로 "어떤 상황에서 무엇이 불편한지"를 먼저 적어 주세요.
- **보안 문제**: 공개 이슈 대신 [SECURITY.md](SECURITY.md)의 절차를 따라 주세요.

## 개발 환경

```bash
git clone https://github.com/yohan-work/termcheck.git
cd termcheck
nvm use            # Node 22 (.nvmrc)
npm install
npm run dev        # http://localhost:8765
```

PR을 올리기 전에 아래 두 명령이 통과하는지 확인해 주세요. CI도 같은 검사를 돌립니다.

```bash
npm run typecheck
npm run build
```

## 코드 원칙

termcheck의 판정은 "글자 완전 일치"입니다. 그래서 다음을 지켜 주세요.

1. **판정은 결정적이어야 합니다.** 같은 입력이면 언제나 같은 결과가 나와야 합니다. AI·OCR·휴리스틱 추정을 판정에 넣지 않습니다.
2. **놓치는 것보다 많이 잡는 편이 낫습니다.** 확신할 수 없는 정규화(예: 사용자 정의 번호 모양)는 빼고 안내 문구로 알립니다.
3. **의존성을 늘리지 않습니다.** 런타임 의존성은 `next`·`react`·`react-dom`뿐입니다. 새 패키지가 필요하면 먼저 이슈로 논의해 주세요.
4. **입력은 브라우저 밖으로 나가지 않습니다.** 원문을 외부 서비스로 보내는 기능은 받지 않습니다.
5. **성능을 지켜 주세요.** 1,500문장 규모 문서에서 대조가 눈에 띄게 느려지지 않아야 합니다. DOM은 읽기와 쓰기를 섞지 않습니다.

모듈 구성은 [README의 프로젝트 구조](README.md#-프로젝트-구조)를 참고하세요. `lib/verifier/diff.ts`는 DOM에 의존하지 않도록 유지합니다.

## 브랜치와 커밋

- `main`에서 브랜치를 만들어 작업합니다: `feat/…`, `fix/…`, `docs/…`, `refactor/…`
- 커밋 메시지는 [Conventional Commits](https://www.conventionalcommits.org/ko/) 형식을 따릅니다.

  ```
  feat: 패널별 단어 검색
  fix: 누락 표시가 문장을 가리지 않도록
  docs: README 빠른 시작 보강
  ```

- 하나의 PR에는 하나의 주제만 담아 주세요. UI가 바뀌면 전후 스크린샷을 붙여 주세요.

## PR 리뷰

- 메인테이너가 보통 며칠 안에 확인합니다. 바쁠 때는 늦어질 수 있으니 양해 부탁드립니다.
- 머지는 메인테이너가 `main`으로 merge commit 방식으로 합니다.
- 기여하신 코드는 이 저장소의 [MIT 라이선스](LICENSE)로 배포됩니다.

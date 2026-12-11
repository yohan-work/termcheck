# 변경 기록 (Changelog)

이 프로젝트의 주요 변경 사항을 기록합니다.
형식은 [Keep a Changelog](https://keepachangelog.com/ko/1.1.0/)를, 버전은 [Semantic Versioning](https://semver.org/lang/ko/)을 따릅니다.

## [Unreleased]

### 추가
- 오픈소스 문서: MIT 라이선스, 기여 가이드, 행동 강령, 보안 정책, 이슈·PR 템플릿, CI(GitHub Actions), Dependabot
- 영어 README (`README.en.md`), 데모 GIF·스크린샷 (`docs/assets/`), 가상 회사 예시 파일 (`docs/demo/`)

## [0.2.0] - 2026-12-11

### 추가
- 패널별 단어 검색과 스크롤 같이 내리기 (#8)
- 수정 요청 정리 표(텍스트·엑셀·CSV 내보내기), 새로고침 시 결과 유지 (#6)
- 서식(굵게·밑줄·글자색) 비교, 화면 CSS 번호(`::before`, `counter()`) 포함, 로고 (#5)
- 배포 화면에서 로컬·사내 URL 불러오기 (내 PC 도우미, 북마크)
- 입력·결과 화면 분리, 띄어쓰기 검사를 기본으로

### 변경
- 단일 HTML + `serve.py`에서 Next.js(App Router, TypeScript)로 전환 (#2)
- 비교를 Web Worker로 옮기고 DOM 갱신을 일괄 처리해 1,500문장 문서 대조를 약 0.35초로 단축

### 수정
- 누락 표시가 문장을 가리지 않도록 수정, 표시 끄기 토글 추가 (#7)

## [0.1.0] - 2026-12-11

### 추가
- Word ↔ 화면 글자 대조 검증기 (단일 HTML)
- 문장 단위 대조와 문장별 ✓/✗ 표시
- 로컬 서버와 URL 프록시 (`serve.py`)
- 다크 테마

[Unreleased]: https://github.com/yohan-work/termcheck/commits/main
[0.2.0]: https://github.com/yohan-work/termcheck/pull/2
[0.1.0]: https://github.com/yohan-work/termcheck/commits/main

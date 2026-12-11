<h1 align="center">termcheck</h1>

<p align="center">
  <b>Check that a live web page matches its Word source, character by character.</b><br/>
  Drop in a .docx and a URL: termcheck finds spacing, numbering, wording and formatting differences sentence by sentence and turns them into a fix list. No AI, no OCR, exact matching only.
</p>

<p align="center">
  <a href="package.json"><img alt="version" src="https://img.shields.io/github/package-json/v/yohan-work/termcheck?label=version&color=orange"></a>
  <a href="https://github.com/yohan-work/termcheck/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/yohan-work/termcheck/ci.yml?branch=main&label=CI&logo=github"></a>
  <a href="LICENSE"><img alt="license" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <a href="https://nextjs.org"><img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-black?logo=next.js"></a>
  <a href="#-how-it-works"><img alt="AI·OCR free" src="https://img.shields.io/badge/AI%C2%B7OCR-free-6f42c1"></a>
</p>

<p align="center">
  <a href="README.en.md">English</a> · <a href="README.md">한국어</a> · <a href="https://termcheck-chi.vercel.app"><b>Live demo</b></a>
</p>

<p align="center">
  <img src="docs/assets/demo.gif" alt="termcheck demo: load a Word file and a terms page, run the check, pick the terms area by clicking, then open the fix list" width="100%">
</p>

<p align="center"><sub>Recorded with the fictional "Moamarket" terms in <a href="docs/demo">docs/demo</a>, so you can reproduce it yourself.</sub></p>

---

> The UI is currently in Korean, and the rules are tuned for Korean legal documents
> (article numbering like `제N조`, `①`, `가.`). The diff engine itself is language-agnostic.

## Why termcheck?

When a policy changes, someone puts the Word file and the web page side by side and compares them by eye.
A missing space, `①` versus `1.`, or a dropped comma is easy to miss, and a legal review will still flag it.

termcheck does that comparison for about 1,500 sentences in roughly 0.4 seconds, and highlights only what differs.

## ✨ Features

- **Sentence-level comparison**: Word | page | sidebar layout, ✓/✗ per sentence, live playback
- **Exact verdicts**: two-pass Myers diff (words, then characters) with a built-in self-check
- **Native .docx parsing**: zip and XML handled in the browser with no extra libraries; auto-numbering, tables and styles are reproduced
- **What users actually see**: load by URL, HTML file, paste or bookmarklet; CSS `::before` and `counter()` text is included
- **🎯 Pick a region**: click the terms area to leave out menus and footers
- **Formatting check**: bold, underline and text colour differences, reported separately
- **Fix list**: location (article, paragraph, item), category, current vs. expected text; copy as text, for Excel, or save as CSV
- **Find and synced scroll**: per-panel search; matched sentences stay aligned while you scroll
- **Private by default**: inputs are stored only in your browser (IndexedDB) and never sent to a server
- **Fast**: the diff runs in a Web Worker, and DOM updates are batched into separate read and write passes

## 🚀 Quick start

Requires Node.js 20.9+ (22 recommended).

```bash
git clone https://github.com/yohan-work/termcheck.git
cd termcheck
npm install
npm run dev          # http://localhost:8765
```

> [!WARNING]
> The URL proxy (`/api/proxy`) does not restrict target addresses, so it can read intranet test servers.
> It binds to `127.0.0.1` and rejects non-localhost `Host` headers. Do not expose it on a public server.
> See [SECURITY.md](SECURITY.md).

## 🔍 How it works

```
.docx ──▶ unzip · parse XML ──▶ rebuild numbering, tables, styles ──┐
                                                                    ├─▶ collect · normalize ─▶ Worker: Myers diff ─▶ self-check ─▶ render · replay · report
URL/HTML ─▶ proxy · charset detection ─▶ sandboxed iframe ──────────┘
```

Default rules: spaces are compared (runs of spaces count as one), while line breaks, tabs and paragraph boundaries are ignored.
Every rule can be changed in the comparison settings.

## 🤝 Contributing

Issues and PRs are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md) first.
Issues and PRs may be written in English or Korean.

## 📄 License

[MIT](LICENSE) © yohan-work and termcheck contributors

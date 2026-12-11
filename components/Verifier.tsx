'use client';

import { useEffect, useState } from 'react';
import { mountVerifier } from '@/lib/verifier/controller';
import { TV_CSS } from '@/lib/verifier/frameStyles';
import { Logo } from './Logo';

type WMode = 'file' | 'paste';
type HMode = 'url' | 'local' | 'file' | 'paste';

function Seg<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, string][] }) {
  return (
    <div className="seg" role="tablist">
      {items.map(([k, label]) => (
        <button key={k} type="button" role="tab" data-seg={k} aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{label}</button>
      ))}
    </div>
  );
}

export default function Verifier() {
  const [wMode, setWMode] = useState<WMode>('file');
  const [hMode, setHMode] = useState<HMode>('url');
  useEffect(() => mountVerifier(), []);

  return (
    <>
      <style id="tvcss" dangerouslySetInnerHTML={{ __html: TV_CSS }} />
      <div className="topbar">
        <Logo />
        <span className="spacer" />
      </div>

      {/* ───────── 1. 입력 화면 ───────── */}
      <div id="viewSetup">
        <header className="hero">
          <h1>Word 원문과 실제 화면,<br />글자 하나까지 같은지 확인해요</h1>
          <p>AI·OCR 없이 <b>글자 완전 일치</b>로만 판정해요. 두 가지만 넣으면 돼요.</p>
          <ol className="steps">
            <li><span>1</span>Word 원문 넣기</li>
            <li><span>2</span>약관 화면 넣기</li>
            <li><span>3</span>검증 실행</li>
          </ol>
        </header>

        <main className="wrap setup">
          <div className="grid2">
            <section className="card step" id="cardW">
              <div className="stephd">
                <span className="num">1</span>
                <div>
                  <h2>Word 원문</h2>
                  <p className="desc">기준이 되는 약관 원본이에요.</p>
                </div>
                <span className="ok-chip">✓ 준비됨</span>
              </div>
              <Seg value={wMode} onChange={setWMode} items={[['file', '.docx 파일'], ['paste', '텍스트 붙여넣기']]} />
              <div className={wMode === 'file' ? '' : 'hidden'}>
                <div className="drop" id="dropW">
                  <div className="ico">📄</div>
                  <b>.docx 파일을 끌어놓거나 클릭해서 선택</b>
                  <small>.doc · .hwp는 Word에서 .docx로 저장해 주세요</small>
                  <input type="file" id="fileW" accept=".docx" hidden />
                </div>
              </div>
              <div className={wMode === 'paste' ? '' : 'hidden'}>
                <textarea id="textW" placeholder={'Word에서 본문 전체를 복사(Ctrl+A → Ctrl+C)해 여기에 붙여넣어 주세요'} />
              </div>
              <div className="stat" id="statW" />
            </section>

            <section className="card step" id="cardH">
              <div className="stephd">
                <span className="num">2</span>
                <div>
                  <h2>약관 화면</h2>
                  <p className="desc">실제로 고객에게 보이는 페이지예요.</p>
                </div>
                <span className="ok-chip">✓ 준비됨</span>
              </div>
              <Seg value={hMode} onChange={setHMode} items={[['url', 'URL'], ['local', '로컬·사내'], ['file', 'HTML 파일'], ['paste', '붙여넣기']]} />
              <div className={hMode === 'url' ? '' : 'hidden'}>
                <div className="urlrow">
                  <input type="text" id="urlH" placeholder="https://example.com/terms" />
                  <button id="btnUrl">불러오기</button>
                </div>
                <label className="chk" title="사내 개발/스테이징 서버의 자체 서명 인증서 오류를 무시">
                  <input type="checkbox" id="oInsecure" /> 인증서 오류 무시 (사내 테스트 서버용)
                </label>
              </div>
              <div className={hMode === 'local' ? '' : 'hidden'}>
                <p className="lochelp">localhost·사내 서버·로그인이 필요한 페이지는 서버가 대신 읽을 수 없어요. <b>내 브라우저에서 연 화면 그대로</b> 가져옵니다.</p>
                <ol className="locsteps">
                  <li>
                    <span>처음 한 번만, 이 버튼을 <b>북마크바로 끌어다 놓으세요.</b></span>
                    <a id="bmLink" className="bm" draggable title="클릭하지 말고 북마크바로 끌어다 놓으세요">📥 termcheck로 보내기</a>
                  </li>
                  <li>
                    <span>주소를 넣고 열기 — 새 탭에 페이지가 열려요.</span>
                    <div className="urlrow">
                      <input type="text" id="urlL" placeholder="http://localhost:3000/terms" />
                      <button id="btnOpenL">열기</button>
                    </div>
                  </li>
                  <li><span>열린 탭에서 약관이 보이면 북마크 <b>📥 termcheck로 보내기</b>를 누르세요. 이 화면으로 자동으로 들어와요.</span></li>
                </ol>
              </div>
              <div className={hMode === 'file' ? '' : 'hidden'}>
                <div className="drop" id="dropH">
                  <div className="ico">🌐</div>
                  <b>.html 파일을 끌어놓거나 클릭해서 선택</b>
                  <small>브라우저에서 “다른 이름으로 저장”한 파일</small>
                  <input type="file" id="fileH" accept=".html,.htm,.txt" hidden />
                </div>
              </div>
              <div className={hMode === 'paste' ? '' : 'hidden'}>
                <textarea id="textH" placeholder="개발자도구 → 약관 영역 요소 우클릭 → Copy → Copy outerHTML 후 붙여넣기" />
              </div>
              <div className="stat" id="statH" />
            </section>
          </div>

          <details className="card opts-card">
            <summary>
              <span>비교 규칙</span>
              <small>기본값 그대로 써도 돼요</small>
            </summary>
            <div className="opts">
              <label><input type="checkbox" id="oBr" defaultChecked /><span><b>줄바꿈·탭 차이 무시</b><small>문단·줄이 나뉜 위치, Word 탭은 비교하지 않아요</small></span></label>
              <label><input type="checkbox" id="oSp" /><span><b>띄어쓰기 차이 무시</b><small>꺼 두면 띄어쓰기 한 칸까지 확인해요 (권장)</small></span></label>
              <label><input type="checkbox" id="oUni" defaultChecked /><span><b>비슷한 문자 통일</b><small>“ ” → &quot; · ㆍ → · · – → - · 전각 → 반각</small></span></label>
              <label><input type="checkbox" id="oFmt" defaultChecked /><span><b>서식 비교 (굵게·밑줄·글자색)</b><small>글자가 같아도 굵게·밑줄·색 글자·연한 회색이 다르면 따로 알려 줘요</small></span></label>
              <label><input type="checkbox" id="oNum" defaultChecked /><span><b>Word 자동번호 포함</b><small>1. 2. ① 같은 자동 번호도 비교해요</small></span></label>
              <label><input type="checkbox" id="oHid" defaultChecked /><span><b>화면의 숨김 요소 제외</b><small>화면에 보이지 않는 글자는 빼요</small></span></label>
              <label className="txt"><span><b>무시할 문자</b><small>여기 적은 글자는 비교에서 빼요</small></span><input type="text" id="oIgn" placeholder="예: •*□" /></label>
              <label className="txt"><span><b>비교 범위 (CSS 선택자)</b><small>비우면 화면 전체 · 결과 화면에서 클릭으로도 지정 가능</small></span><input type="text" id="oSel" placeholder=".terms-content" /></label>
            </div>
          </details>

          <div className="actions">
            <div className="stat err" id="setupErr" />
            <span className="spacer" />
            <button id="btnSample" className="ghost">예시로 먼저 해보기</button>
            <button className="primary" id="btnRun">검증 실행 →</button>
          </div>
        </main>
      </div>

      {/* ───────── 2. 결과 화면 ───────── */}
      <div id="viewResult" className="hidden">
        <div className="reshd">
          <button id="btnBack" className="ghost">← 입력으로 돌아가기</button>
          <div className="ressrc" id="resSrc" />
        </div>

        <div id="result">
          <div id="busy" className="tvload hidden" role="status" aria-live="polite">
            <i className="spin lg" />
            <b id="busyMsg" />
            <small id="busySub" />
          </div>
          {/* Word 원문 — 보조 패널, 접을 수 있음 */}
          <div className="pane" id="paneWord">
            <h3>
              <button className="sm fold" id="btnWFold" title="Word 원문 접기">⟨</button>
              Word 원문
              <span className="spacer" />
              <select id="wzoom" className="zoom" defaultValue="fit" title="Word 용지 배율">
                <option value="fit">폭 맞춤</option>
                <option value="0.75">75%</option>
                <option value="0.9">90%</option>
                <option value="1">100%</option>
                <option value="1.25">125%</option>
              </select>
            </h3>
            <div className="fbar">
              <input type="search" id="findA" placeholder="Word 원문에서 찾기" autoComplete="off" spellCheck={false} />
              <span className="fcnt" id="findAc" />
              <button className="sm" id="findAp" title="이전 (Shift+Enter)" disabled>↑</button>
              <button className="sm" id="findAn" title="다음 (Enter)" disabled>↓</button>
            </div>
            <div id="paneA" />
            <button className="wrail" id="btnWOpen" title="Word 원문 펼치기">⟩<span>Word 원문</span></button>
          </div>

          {/* 화면 — 메인 패널 */}
          <div className="pane main">
            <h3>
              화면
              <span className="range" title="비교 범위">범위 <b id="rangeLbl">화면 전체</b></span>
              <button className="sm hidden" id="btnClearSel" title="비교 범위를 화면 전체로 되돌림">해제</button>
              <span className="spacer" />
              <label className="hl" title="끄면 대조 표시를 모두 숨겨 원래 문서 모양 그대로 볼 수 있어요">
                <input type="checkbox" id="oMarks" defaultChecked /> 표시
              </label>
              <button className="sm" id="btnPick" title="화면에서 약관 영역을 클릭해 비교 범위로 지정">🎯 범위 클릭</button>
              <label className="hl" title="사이트의 스크립트를 실행해 실제 화면에 가깝게 띄웁니다. 팝업 버튼 등도 눌러볼 수 있습니다.">
                <input type="checkbox" id="oJs" defaultChecked /> 스크립트
              </label>
              <button className="sm" id="btnReload" title="화면을 처음 상태로 다시 불러온 뒤 대조">새로고침</button>
            </h3>
            <div className="fbar">
              <input type="search" id="findB" placeholder="화면에서 찾기" autoComplete="off" spellCheck={false} />
              <span className="fcnt" id="findBc" />
              <button className="sm" id="findBp" title="이전 (Shift+Enter)" disabled>↑</button>
              <button className="sm" id="findBn" title="다음 (Enter)" disabled>↓</button>
              <span className="spacer" />
              <label className="hl" title="한쪽을 스크롤하면 다른 쪽도 같은 문장 위치로 따라 내려가요">
                <input type="checkbox" id="oSync" defaultChecked /> 스크롤 같이
              </label>
            </div>
            <iframe id="paneB" title="화면 미리보기" sandbox="allow-same-origin" />
          </div>

          {/* 사이드바 — 무채색 기본, 빨간색은 불일치에만 */}
          <aside className="side">
            <section className="scard" id="summary">
              <div className="vrow">
                <div id="verdict" />
                <span className="kv-line" id="lineNo" />
              </div>
              <div id="prog"><i /></div>
              <div className="stats">
                <div className="kv bad">불일치<b id="sDf">0</b></div>
                <div className="kv bad">서식<b id="sFmt">0</b></div>
                <div className="kv">일치 글자<b id="sEq">0</b></div>
              </div>
              <div className="sizes">Word <span id="sA">0</span>자 · 화면 <span id="sB">0</span>자 · <span id="sChk">자체 검증 -</span></div>
              <div className="ctl">
                <button id="btnPlay" className="play">⏸ 일시정지</button>
                <button id="btnSkip">즉시 완료</button>
                <button id="btnReport" className="report" disabled title="붙임·조·항·호 위치별로 어떻게 고칠지 표로 정리">수정 요청 정리 보기</button>
                <button id="btnReplay" title="처음부터 다시 보기">↺</button>
              </div>
              <div className="ctl2">
                <select id="speed" defaultValue="1500" title="문장 하나를 보여주는 시간 (긴 문장은 더 길게)">
                  <option value="3000">아주 천천히</option>
                  <option value="1500">천천히</option>
                  <option value="800">보통</option>
                  <option value="300">빠르게</option>
                  <option value="80">매우 빠르게</option>
                </select>
                <label title="불일치를 발견할 때마다 멈추고, 계속을 눌러야 진행"><input type="checkbox" id="oStop" defaultChecked /> 불일치에서 멈춤</label>
              </div>
            </section>

            <section className="scard live">
              <div className="schd">
                <span id="lvS">대기</span>
                <span className="spacer" />
                <span className="nav">
                  <button id="btnPrev" title="이전 불일치로 이동">‹</button>
                  <button id="btnNext" title="다음 불일치로 이동">›</button>
                </span>
              </div>
              <div className="lvrow"><em>Word</em><div className="t" id="lvA" /></div>
              <div className="lvrow"><em>화면</em><div className="t" id="lvB" /></div>
              <div className="lvhint" id="lvHint" />
            </section>

            <section className="scard grow">
              <h3 className="rtabs">
                <button className="rtab on" data-t="log">문장별 기록 <small id="logCnt" /></button>
                <button className="rtab" data-t="list">불일치 <small className="cnt-bad" id="listCnt" /></button>
                <button className="rtab" data-t="fmt">서식 <small className="cnt-bad" id="fmtCnt" /></button>
              </h3>
              <div id="logWrap">
                <label className="lgf"><input type="checkbox" id="logBad" /> 불일치 문장만 보기</label>
                <div id="log" />
              </div>
              <div id="list" className="hidden" />
              <div id="fmtList" className="hidden" />
            </section>

            <details className="warnbox">
              <summary>ⓘ 비교 안내 <b id="warnCnt" /></summary>
              <div id="warn" />
            </details>
          </aside>
        </div>

        <dialog id="reportDlg" className="rdlg">
          <div className="rdhd">
            <div className="rdt">
              <h2>수정 요청 정리</h2>
              <p id="rdSub" />
            </div>
            <span className="spacer" />
            <button id="rdCopy" title="담당자에게 보내기 좋은 한 줄씩 텍스트">텍스트 복사</button>
            <button id="rdTsv" title="엑셀·구글 시트에 붙여넣기">엑셀용 복사</button>
            <button id="rdCsv">CSV 저장</button>
            <button id="rdClose" className="ghost" aria-label="닫기">✕</button>
          </div>
          <div className="rdbody">
            <table className="rtbl">
              <thead><tr><th>#</th><th>위치</th><th>구분</th><th>현재 화면</th><th>원문대로 수정</th></tr></thead>
              <tbody id="rdRows" />
            </table>
          </div>
          <p className="rdft">위치는 Word 원문의 붙임·조·항·호 번호와 표의 행·열 머리글로 자동으로 찾은 값입니다. 행을 누르면 해당 위치로 이동합니다.</p>
        </dialog>
      </div>
    </>
  );
}

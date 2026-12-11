'use client';

import { useEffect } from 'react';
import { mountVerifier } from '@/lib/verifier/controller';
import { TV_CSS } from '@/lib/verifier/frameStyles';

const legend: [string, string, string?][] = [
  ['지금 비교 중', '#fde047'],
  ['일치 확인', '#bbf7d0', '#14532d'],
  ['불일치', '#fecaca', '#7f1d1d'],
  ['규칙상 무시', '#e5e7eb'],
  ['아직 안 봄', '#3a3a45', '#8b95a1'],
];

export default function Verifier() {
  useEffect(() => mountVerifier(), []);

  return (
    <>
      <style id="tvcss" dangerouslySetInnerHTML={{ __html: TV_CSS }} />
      <div className="topbar">
        <div className="brand"><i>✓</i>약관 검증기</div>
        <span className="spacer" />
        <nav><span>모든 처리는 이 컴퓨터 안에서만</span></nav>
      </div>
      <header>
        <h1>Word 원문과 화면, 한 문장씩 대조해요</h1>
        <p>Word 원문과 실제 화면의 글자를 <b>문장 단위로 하나씩</b> 맞춰 봐요. 판정은 AI나 OCR 없이 <b>글자 완전 일치 비교</b>로만 내려요.</p>
      </header>
      <main className="wrap">
        <div className="grid2">
          <section className="card">
            <h2><span className="tag">원문</span> Word</h2>
            <div className="drop" id="dropW"><b>.docx 파일</b>을 끌어놓거나 클릭해서 선택<input type="file" id="fileW" accept=".docx" hidden /></div>
            <textarea id="textW" placeholder="또는 Word에서 본문을 복사(Ctrl+A → Ctrl+C)해 여기에 붙여넣기" />
            <div className="stat" id="statW" />
          </section>
          <section className="card">
            <h2><span className="tag">화면</span> HTML</h2>
            <div className="urlrow">
              <input type="text" id="urlH" placeholder="https://… 약관 페이지 주소 입력 후 Enter" />
              <button id="btnUrl">URL 불러오기</button>
              <label title="사내 개발/스테이징 서버의 자체 서명 인증서 오류를 무시"><input type="checkbox" id="oInsecure" /> 인증서 무시</label>
            </div>
            <div className="drop" id="dropH"><b>.html 파일</b>을 끌어놓거나 클릭해서 선택<input type="file" id="fileH" accept=".html,.htm,.txt" hidden /></div>
            <textarea id="textH" placeholder="또는 HTML 코드 붙여넣기 (개발자도구 → 약관 영역 요소 우클릭 → Copy → Copy outerHTML)" />
            <div className="stat" id="statH" />
          </section>
        </div>
        <div className="card opts">
          <label><input type="checkbox" id="oWs" defaultChecked /> 공백·줄바꿈 차이 무시</label>
          <label><input type="checkbox" id="oUni" defaultChecked title={'“ ” ‘ ’ → " \' / ㆍ・ → · / – — → - / 전각 영숫자 → 반각'} /> 유사 문자 통일 (따옴표·가운뎃점·대시·전각)</label>
          <label><input type="checkbox" id="oNum" defaultChecked /> Word 자동번호 포함</label>
          <label><input type="checkbox" id="oHid" defaultChecked /> 화면의 숨김 요소 제외</label>
          <label>무시할 문자 <input type="text" id="oIgn" placeholder="예: •*□" /></label>
          <label title="화면 중 약관 영역만 비교 (예: .terms-content, #modal). 비우면 화면 전체">
            비교 범위 <input type="text" id="oSel" placeholder="CSS 선택자 (비우면 전체)" style={{ width: 190 }} />
          </label>
          <button id="btnPick" title="검증 실행 후, 오른쪽 화면에서 약관 영역을 클릭해 범위로 지정">🎯 화면에서 범위 클릭</button>
          <span className="spacer" />
          <button id="btnSample">예시 불러오기</button>
          <button className="primary" id="btnRun">검증 실행</button>
        </div>
        <div id="warn" />

        <div id="summary" className="hidden">
          <div id="verdict" />
          <div className="kv">Word 비교 글자<b id="sA">0</b></div>
          <div className="kv">화면 비교 글자<b id="sB">0</b></div>
          <div className="kv">일치 글자<b id="sEq">0</b></div>
          <div className="kv">불일치<b id="sDf">0</b></div>
          <div className="kv">자체 검증<b id="sChk">-</b></div>
          <div id="prog"><i /></div>
          <span className="kv" id="lineNo" />
          <div className="legend">
            {legend.map(([t, bg, color]) => <i key={t} style={{ background: bg, color }}>{t}</i>)}
          </div>
          <span className="spacer" />
          <div className="ctl">
            <button id="btnPlay">⏸ 일시정지</button>
            <select id="speed" defaultValue="1500" title="문장 하나를 보여주는 시간 (긴 문장은 더 길게)">
              <option value="3000">아주 천천히 (약 3초/문장)</option>
              <option value="1500">천천히 (약 1.5초/문장)</option>
              <option value="800">보통 (약 0.8초/문장)</option>
              <option value="300">빠르게</option>
              <option value="80">매우 빠르게</option>
            </select>
            <label title="불일치를 발견할 때마다 멈추고, ▶ 계속을 눌러야 진행"><input type="checkbox" id="oStop" defaultChecked /> 불일치에서 멈춤</label>
            <button id="btnSkip">즉시 완료</button>
            <button id="btnReplay">↺ 처음부터</button>
            <span style={{ width: 8 }} />
            <button id="btnPrev">◀ 이전</button>
            <button id="btnNext">다음 ▶</button>
          </div>
          <div id="live">
            <em>Word</em><span className="t" id="lvA" /><span id="lvS">대기</span>
            <em>화면</em><span className="t" id="lvB" />
          </div>
        </div>

        <div id="result" className="hidden">
          <div className="pane">
            <h3>
              Word 원문 <small>글자를 클릭하면 화면 쪽 같은 위치로 이동</small>
              <span className="spacer" />
              <select id="wzoom" className="zoom" defaultValue="fit" title="Word 용지 배율">
                <option value="fit">폭 맞춤</option>
                <option value="0.75">75%</option>
                <option value="0.9">90%</option>
                <option value="1">100%</option>
                <option value="1.25">125%</option>
              </select>
            </h3>
            <div id="paneA" />
          </div>
          <div className="pane">
            <h3>
              화면 <small>입력한 URL·HTML 그대로</small>
              <span className="spacer" />
              <label className="hl" title="사이트의 스크립트를 실행해 실제 화면에 가깝게 띄웁니다. 팝업 버튼 등도 눌러볼 수 있습니다.">
                <input type="checkbox" id="oJs" defaultChecked /> 사이트 스크립트 실행
              </label>
              <button className="sm" id="btnReload" title="화면을 처음 상태로 다시 불러온 뒤 대조">화면 새로고침</button>
            </h3>
            <iframe id="paneB" title="화면 미리보기" sandbox="allow-same-origin" />
          </div>
          <div className="pane">
            <h3 className="rtabs">
              <button className="rtab on" data-t="log">문장별 대조 기록 <small id="logCnt" /></button>
              <button className="rtab" data-t="list">불일치 <small id="listCnt" /></button>
            </h3>
            <div id="logWrap">
              <label className="lgf"><input type="checkbox" id="logBad" /> 불일치 문장만 보기</label>
              <div id="log" />
            </div>
            <div id="list" className="hidden" />
          </div>
        </div>
      </main>
    </>
  );
}

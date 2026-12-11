/** 대조 표시용 CSS — Word 패널(메인 문서)과 화면 패널(iframe) 양쪽에 같은 내용으로 넣는다. */
export const TV_CSS = `
.__tv-ok { background:rgba(22,163,74,.14); cursor:pointer; }
.__tv-df { background:#fecaca; color:#7f1d1d; outline:1px solid #ef4444; border-radius:2px; cursor:pointer; }
.__tv-ig { background:#e5e7eb; color:#6b7280; }
/* 빠진·더해진 자리 표시: 폭 0의 빨간 세로선이라 문장 모양(줄바꿈·간격)을 바꾸지 않는다. 라벨은 가리키거나 선택했을 때만 글자 위에 뜬다. */
.__tv-mk { display:inline-block; position:relative; width:0; height:1em; vertical-align:baseline; cursor:pointer; }
.__tv-mk::before { content:''; position:absolute; left:-4px; top:-.2em; width:8px; height:1.4em; background:linear-gradient(90deg,transparent 3px,#dc2626 3px,#dc2626 5px,transparent 5px); }
.__tv-mk::after { content:attr(data-label); position:absolute; left:0; bottom:calc(100% + .3em); transform:translateX(-50%); font:700 11px/1.5 -apple-system,sans-serif; background:#dc2626; color:#fff; border-radius:3px; padding:0 6px; white-space:nowrap; max-width:280px; overflow:hidden; text-overflow:ellipsis; pointer-events:none; opacity:0; transition:opacity .15s; z-index:2147483002; box-shadow:0 1px 4px rgba(0,0,0,.25); }
.__tv-mk:hover::after, .__tv-mk.__tv-cur::after, .__tv-mk.__tv-now::after { opacity:1; }
.__tv-fmt { outline:1.5px dashed #dc2626; outline-offset:1px; cursor:pointer; }
.__tv-cur { outline:3px solid #f59e0b !important; outline-offset:1px; }
.__tv-fl { outline:3px solid #2563eb !important; outline-offset:1px; background:#bfdbfe !important; }
noscript { display:none !important; }
::highlight(tvfind) { background-color:#fde68a; color:#000; }
::highlight(tvfindcur) { background-color:#f97316; color:#fff; }
.__tv-nob::before, .__tv-noa::after { content:none !important; }
.__tv-nolst { list-style-type:none !important; } .__tv-nolst::marker { content:none !important; }
.__tv-pseudo { margin-right:.3em; }
.__tv-root { outline:3px dashed #2563eb !important; outline-offset:4px; }
.__tv-hov { outline:3px solid #2563eb !important; outline-offset:2px; background:rgba(37,99,235,.08) !important; cursor:crosshair !important; }
.tvbadge { position:absolute; z-index:2147483001; width:16px; height:16px; border-radius:50%; font:700 11px/16px -apple-system,sans-serif; text-align:center; color:#fff; cursor:pointer; box-shadow:0 0 0 2px #fff, 0 1px 3px rgba(0,0,0,.3); animation:tvpop .35s ease; }
.tvbadge.inl { position:relative !important; display:inline-block; vertical-align:middle; width:15px; height:15px; line-height:15px; font-size:10px; margin:0 3px 0 0; text-indent:0; }
.tvbadge.ok { background:#16a34a; } .tvbadge.bad { background:#dc2626; }
@keyframes tvpop { from { transform:scale(2.2); opacity:0; } to { transform:scale(1); opacity:1; } }
.tvruler { position:absolute; left:0; right:0; pointer-events:none; z-index:2147483000; background:rgba(250,204,21,.16); border-top:2px solid #f59e0b; border-bottom:2px solid #f59e0b; transition:top .25s ease, height .25s ease; }
.__tv-ok, .__tv-df { transition:background-color .3s, opacity .3s; }
.__tv-bulk .__tv-ok, .__tv-bulk .__tv-df, .__tv-bulk .tvbadge { transition:none !important; animation:none !important; }
.__tv-p { background:transparent !important; color:inherit !important; outline:none !important; opacity:.35; }
.__tv-mk.__tv-p { display:none; }
.__tv-now { background:#fde047 !important; outline:2px solid #eab308 !important; opacity:1 !important; }
.__tv-df.__tv-now { background:#ef4444 !important; color:#fff !important; outline:3px solid #991b1b !important; }
.__tv-mk.__tv-now, .__tv-mk.__tv-cur { background:none !important; outline:none !important; }
.__tv-mk.__tv-now::before, .__tv-mk.__tv-cur::before { background:linear-gradient(90deg,transparent 2px,#dc2626 2px,#dc2626 6px,transparent 6px); }
/* "표시" 끄기: 표시를 모두 걷어 원래 문서 그대로 보기 */
.__tv-off .__tv-ok, .__tv-off .__tv-df, .__tv-off .__tv-ig, .__tv-off .__tv-fmt, .__tv-off .__tv-cur, .__tv-off .__tv-now, .__tv-off .__tv-fl { background:transparent !important; color:inherit !important; outline:none !important; opacity:1 !important; }
.__tv-off .__tv-mk, .__tv-off .tvbadge, .__tv-off .tvruler { display:none !important; }
`;

export const TV_STYLE_TAG = `<style id="tvcss">${TV_CSS}</style>`;

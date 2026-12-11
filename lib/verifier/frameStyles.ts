/** 대조 표시용 CSS — Word 패널(메인 문서)과 화면 패널(iframe) 양쪽에 같은 내용으로 넣는다. */
export const TV_CSS = `
.__tv-ok { background:rgba(22,163,74,.14); cursor:pointer; }
.__tv-df { background:#fecaca; color:#7f1d1d; outline:1px solid #ef4444; border-radius:2px; cursor:pointer; }
.__tv-ig { background:#e5e7eb; color:#6b7280; }
.__tv-mk { display:inline-block; font:700 11px/1.5 -apple-system,sans-serif; background:#dc2626; color:#fff; border-radius:3px; padding:0 5px; margin:0 2px; cursor:pointer; vertical-align:middle; white-space:nowrap; max-width:260px; overflow:hidden; text-overflow:ellipsis; }
.__tv-fmt { outline:1.5px dashed #dc2626; outline-offset:1px; cursor:pointer; }
.__tv-cur { outline:3px solid #f59e0b !important; outline-offset:1px; }
.__tv-fl { outline:3px solid #2563eb !important; outline-offset:1px; background:#bfdbfe !important; }
noscript { display:none !important; }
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
.__tv-p { background:transparent !important; color:inherit !important; outline:none !important; opacity:.35; }
.__tv-mk.__tv-p { display:none; }
.__tv-now { background:#fde047 !important; outline:2px solid #eab308 !important; opacity:1 !important; }
.__tv-df.__tv-now, .__tv-mk.__tv-now { background:#ef4444 !important; color:#fff !important; outline:3px solid #991b1b !important; }
`;

export const TV_STYLE_TAG = `<style id="tvcss">${TV_CSS}</style>`;

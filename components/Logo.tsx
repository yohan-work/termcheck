/**
 * termcheck 심볼 — 길이가 다른 두 고리(Word 원문 · 화면)가 사슬처럼 걸려 체크(✓)를 이룬다.
 * 배경 없는 단색(currentColor). 교차점의 틈은 마스크로 뚫어 어떤 바탕에서도 엮임이 보인다.
 */
const LONG = <rect x="14.43" y="7.05" width="9" height="21" rx="4.5" transform="rotate(36 18.93 17.55)" />;
const SHORT = <rect x="10.27" y="13.82" width="4.6" height="12" rx="2.3" transform="rotate(-50 12.57 19.82)" />;
const OVER = { cx: 13.4, cy: 17.51, r: 3 }; // 긴 고리가 위로 지나가는 교차점

export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="4.7 5 25 25" fill="none" aria-hidden="true">
      <defs>
        {/* 긴 고리: 짧은 고리 둘레만큼 틈, 단 OVER 지점에서는 긴 고리가 위 */}
        <mask id="tcLong" maskUnits="userSpaceOnUse" x="0" y="0" width="32" height="32">
          <rect width="32" height="32" fill="#fff" />
          <g stroke="#000" strokeWidth={4.4}>{SHORT}</g>
          <circle {...OVER} fill="#fff" />
        </mask>
        {/* 짧은 고리: OVER 지점에서만 긴 고리 둘레만큼 틈 */}
        <clipPath id="tcOver"><circle {...OVER} /></clipPath>
        <mask id="tcShort" maskUnits="userSpaceOnUse" x="0" y="0" width="32" height="32">
          <rect width="32" height="32" fill="#fff" />
          <g clipPath="url(#tcOver)" stroke="#000" strokeWidth={4.4}>{LONG}</g>
        </mask>
      </defs>
      <g stroke="currentColor" strokeWidth={2.2}>
        <g mask="url(#tcLong)">{LONG}</g>
        <g mask="url(#tcShort)">{SHORT}</g>
      </g>
    </svg>
  );
}

export function Logo() {
  return (
    <div className="brand" aria-label="termcheck" title="termcheck">
      <LogoMark />
    </div>
  );
}

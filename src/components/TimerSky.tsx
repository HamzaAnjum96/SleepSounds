// The crescent travels from the left horizon to the right over the full
// duration. Deriving it from the countdown keeps it still while paused.
const sweep = 55 * Math.PI / 180;
function onArc(fraction: number, radius = 160) {
  const angle = (fraction * 2 - 1) * sweep;
  return [160 + radius * Math.sin(angle), 190 - radius * Math.cos(angle)];
}
const arc = `M${onArc(0)} A160 160 0 0 1 ${onArc(1)}`;
const marks = Array.from({ length: 41 }, (_, index) =>
  `M${onArc(index / 40, 166)} L${onArc(index / 40, index % 5 === 0 ? 172 : 168)}`
).join(' ');

export default function TimerSky({ progress }: { progress: number | null }) {
  const [x, y] = onArc(progress ?? .5);
  return (
    <svg className="timer-sky" viewBox="0 0 320 120" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeLinecap="round">
        <path d={marks} opacity=".54" />
        <path d={arc} opacity=".36" />
        {progress !== null && <path d={arc} pathLength="1" strokeWidth="2" strokeDasharray={1}
          strokeDashoffset={1 - progress} />}
      </g>
      <g fill="#d5e6ff">
        <path d="M41 27q.8 6 6 6-5.2 0-6 6-.8-6-6-6 5.2 0 6-6M254 13q1 5 5 5-4 0-5 5-1-5-5-5 4 0 5-5M300 57q.8 5 5 5-4.2 0-5 5-.8-5-5-5 4.2 0 5-5" />
        <path d="M12 59h.1M70 13h.1M166 7h.1M237 39h.1M278 32h.1M308 85h.1M17 20h.1M101 9h.1"
          stroke="#fff" strokeLinecap="round" strokeWidth="2" opacity=".7" />
      </g>
      <g transform={`translate(${x} ${y})`}>
        <circle r="15" fill="#12243b" />
        <path className="timer-moon" fill="#ffedbc" d="M-3-11A11.4 11.4 0 1 0 11 4A10 10 0 0 1-3-11Z" />
      </g>
    </svg>
  );
}

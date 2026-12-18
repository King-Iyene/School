/**
 * Decorative vector graphics for the /walkthrough page (no people, no product UI, no invented data).
 * Real photos / screenshots dropped into /public/walkthrough/ take over automatically where a slot exists.
 */

const INDIGO = '#2A0A5C';
const VIOLET = '#B679F5';
const LILAC = '#D8B6FA';
const GOLD = '#F5C451';
const GOLD_DK = '#E0A92E';

function Sparkles() {
  return (
    <g aria-hidden="true">
      {[[60, 70, 6, VIOLET], [110, 150, 4, LILAC], [470, 90, 5, GOLD], [420, 170, 4, LILAC], [250, 30, 5, VIOLET], [520, 210, 4, GOLD], [30, 230, 5, GOLD]].map(([x, y, r, c], i) => (
        <circle key={i} cx={x as number} cy={y as number} r={r as number} fill={c as string} className="animate-wt-twinkle" style={{ animationDelay: `${i * 300}ms` }} />
      ))}
      {[[140, 60], [400, 50], [500, 150]].map(([x, y], i) => (
        <path key={i} d={`M${x} ${y - 8} L${x + 2} ${y - 2} L${x + 8} ${y} L${x + 2} ${y + 2} L${x} ${y + 8} L${x - 2} ${y + 2} L${x - 8} ${y} L${x - 2} ${y - 2} Z`} fill="#fff" opacity="0.9" className="animate-wt-twinkle" style={{ animationDelay: `${i * 450 + 150}ms` }} />
      ))}
    </g>
  );
}

function Trophy({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-40 0 H40 V40 C40 66 22 82 0 82 C-22 82 -40 66 -40 40 Z" fill={GOLD} stroke={GOLD_DK} strokeWidth="3" />
      <path d="M-40 10 C-70 10 -72 48 -36 52 M40 10 C70 10 72 48 36 52" fill="none" stroke={GOLD_DK} strokeWidth="5" strokeLinecap="round" />
      <rect x="-10" y="82" width="20" height="26" fill={GOLD_DK} />
      <rect x="-28" y="106" width="56" height="12" rx="5" fill={GOLD_DK} />
      <path d="M0 18 L5 32 L20 33 L8 42 L12 56 L0 48 L-12 56 L-8 42 L-20 33 L-5 32 Z" fill="#fff" opacity="0.92" />
    </g>
  );
}

/** Hero: a big results podium with a trophy. */
export function HeroArt({ className = '' }: { className?: string }) {
  const block = (x: number, y: number, h: number, n: string, w = 150) => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="14" fill="url(#hp)" />
      <rect x={x + 8} y={y + 6} width={w - 16} height="8" rx="4" fill="#fff" opacity="0.28" />
      <text x={x + w / 2} y={y + 62} textAnchor="middle" fontSize="48" fontWeight="800" fill="#fff" fontFamily="Inter, system-ui, sans-serif">{n}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 560 420" className={className} role="img" aria-label="Illustration: a trophy above a results podium">
      <defs>
        <linearGradient id="hp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={VIOLET} /><stop offset="1" stopColor="#6E2FC4" /></linearGradient>
        <radialGradient id="hh" cx="50%" cy="45%" r="55%"><stop offset="0" stopColor={VIOLET} stopOpacity="0.55" /><stop offset="1" stopColor={VIOLET} stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx="280" cy="200" r="215" fill="url(#hh)" />
      <circle cx="280" cy="205" r="165" fill="none" stroke="#fff" strokeOpacity="0.14" strokeWidth="2" strokeDasharray="4 10" />
      <Sparkles />
      <g className="animate-wt-bob"><Trophy x={280} y={60} s={1.25} /></g>
      {block(40, 300, 100, '2')}
      {block(205, 260, 140, '1')}
      {block(370, 330, 70, '3')}
      <rect x="24" y="398" width="512" height="8" rx="4" fill="#fff" opacity="0.15" />
    </svg>
  );
}

/** Feature card art: leaderboard. */
export function LeaderboardArt({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 480 280" className={className} role="img" aria-label="Illustration: a trophy above a ranking podium">
      <defs>
        <linearGradient id="lb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F1E6FD" /><stop offset="1" stopColor="#E3D0FA" /></linearGradient>
        <linearGradient id="lbp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={VIOLET} /><stop offset="1" stopColor="#6E2FC4" /></linearGradient>
      </defs>
      <rect width="480" height="280" rx="20" fill="url(#lb)" />
      <circle cx="70" cy="230" r="60" fill="#fff" opacity="0.5" />
      <g className="animate-wt-bob"><Trophy x={240} y={34} s={0.95} /></g>
      <rect x="110" y="196" width="84" height="46" rx="10" fill="url(#lbp)" />
      <rect x="198" y="172" width="84" height="70" rx="10" fill="url(#lbp)" />
      <rect x="286" y="208" width="84" height="34" rx="10" fill="url(#lbp)" />
      {[['2', 152, 228], ['1', 240, 222], ['3', 328, 231]].map(([n, x, y]) => (
        <text key={n as string} x={x as number} y={y as number} textAnchor="middle" fontSize="26" fontWeight="800" fill="#fff" fontFamily="Inter, system-ui, sans-serif">{n}</text>
      ))}
      <rect x="86" y="242" width="308" height="8" rx="4" fill={INDIGO} opacity="0.85" />
    </svg>
  );
}

/** Feature card art: computer-based test (laptops with a tick, timer). */
export function CbtArt({ className = '' }: { className?: string }) {
  const laptop = (x: number, y: number, s = 1) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect width="150" height="94" rx="9" fill="#1d0642" />
      <rect x="7" y="7" width="136" height="80" rx="5" fill="url(#cs)" />
      <circle cx="75" cy="47" r="19" fill="#fff" opacity="0.95" />
      <path d="M65 47 L72 54 L86 38" fill="none" stroke={INDIGO} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M-18 102 H168 L156 114 H-6 Z" fill="#cbb4ee" />
    </g>
  );
  return (
    <svg viewBox="0 0 480 280" className={className} role="img" aria-label="Illustration: laptops showing a completed computer-based test and a timer">
      <defs>
        <linearGradient id="cs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={VIOLET} /><stop offset="1" stopColor="#6E2FC4" /></linearGradient>
        <linearGradient id="cb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F1E6FD" /><stop offset="1" stopColor="#E3D0FA" /></linearGradient>
      </defs>
      <rect width="480" height="280" rx="20" fill="url(#cb)" />
      <circle cx="430" cy="50" r="70" fill="#fff" opacity="0.5" />
      <g transform="translate(58 62)" className="animate-wt-bob">
        <circle r="32" fill="#fff" stroke={INDIGO} strokeWidth="5" />
        <path d="M0 -17 V0 L13 8" fill="none" stroke={INDIGO} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <circle r="32" fill="none" stroke={VIOLET} strokeWidth="5" strokeDasharray="64 140" strokeLinecap="round" transform="rotate(-90)" />
      </g>
      {laptop(112, 84, 1.0)}
      {laptop(290, 120, 0.8)}
      <rect x="40" y="228" width="400" height="14" rx="7" fill={INDIGO} opacity="0.88" />
    </svg>
  );
}

/** Problem section: scattered papers around a question mark. */
export function PapersArt({ className = '' }: { className?: string }) {
  const sheet = (x: number, y: number, r: number, d = 0, big = false) => (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${big ? 1.3 : 1})`} className="animate-wt-bob" style={{ animationDelay: `${d}ms` }}>
      <rect width="70" height="90" rx="9" fill="#fff" stroke="#E3D0FA" strokeWidth="2" />
      <g stroke={LILAC} strokeWidth="4" strokeLinecap="round"><path d="M13 22 H57" /><path d="M13 37 H48" /><path d="M13 52 H55" /><path d="M13 67 H36" /></g>
    </g>
  );
  return (
    <svg viewBox="0 0 440 320" className={className} role="img" aria-label="Illustration: scattered examination papers">
      <defs><radialGradient id="pp" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor={VIOLET} stopOpacity="0.3" /><stop offset="1" stopColor={VIOLET} stopOpacity="0" /></radialGradient></defs>
      <circle cx="220" cy="160" r="160" fill="url(#pp)" />
      {sheet(30, 50, -14)}
      {sheet(340, 30, 12, 400)}
      {sheet(44, 196, 9, 800)}
      {sheet(330, 190, -10, 1200)}
      {sheet(150, 90, -4, 200, true)}
      <g transform="translate(300 40)" className="animate-wt-bob" style={{ animationDelay: '600ms' }}>
        <circle r="22" fill={VIOLET} /><text x="0" y="9" textAnchor="middle" fontSize="27" fontWeight="800" fill="#fff" fontFamily="Inter, system-ui, sans-serif">?</text>
      </g>
    </svg>
  );
}

/** Soft wave between sections. `fill` is the colour of the section *below* the wave. */
export function Wave({ fill, flip = false, className = '' }: { fill: string; flip?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 1440 80" preserveAspectRatio="none" className={`block w-full h-8 sm:h-14 ${flip ? 'rotate-180' : ''} ${className}`} aria-hidden="true" focusable="false">
      <path d="M0 40 C240 90 480 0 720 36 C960 72 1200 90 1440 30 V80 H0 Z" fill={fill} />
    </svg>
  );
}

/** Subtle dotted pattern backdrop. */
export function DotGrid({ className = '', color = '#2A0A5C', id = 'dg' }: { className?: string; color?: string; id?: string }) {
  return (
    <svg className={className} width="160" height="160" aria-hidden="true" focusable="false">
      <defs><pattern id={id} width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="2" fill={color} /></pattern></defs>
      <rect width="160" height="160" fill={`url(#${id})`} />
    </svg>
  );
}

/** Decorative wireframe ring, echoing the soft mesh shapes in the hero. */
export function MeshRing({ className = '', color = '#B679F5' }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true" focusable="false" fill="none" stroke={color} strokeWidth="0.8">
      {Array.from({ length: 18 }).map((_, i) => (
        <ellipse key={i} cx="100" cy="100" rx="86" ry="34" transform={`rotate(${i * 10} 100 100)`} opacity={0.35 + (i % 3) * 0.15} />
      ))}
    </svg>
  );
}

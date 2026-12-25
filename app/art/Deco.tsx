import { C, ink } from './palette';

export const sparklePath = 'M0 -10C1.4 -2.6 2.6 -1.4 10 0C2.6 1.4 1.4 2.6 0 10C-1.4 2.6 -2.6 1.4 -10 0C-2.6 -1.4 -1.4 -2.6 0 -10Z';
export const starPath = 'M0 -12c1.6 0 2.6 1 3.2 2.6l2.4 5 5.4.8c3 .4 4 4 1.8 6l-4 3.8 1 5.4c.5 3-2.6 5.2-5.2 3.8L0 12.8l-4.8 2.6c-2.6 1.4-5.8-.8-5.2-3.8l1-5.4-4-3.8c-2.2-2-1.2-5.6 1.8-6l5.4-.8 2.4-5C-2.6-11-1.6-12 0-12z';

export function SvgSparkle({ x, y, s = 1, fill = C.butter, className = '' }: { x: number; y: number; s?: number; fill?: string; className?: string }) {
  return <path className={className} transform={`translate(${x} ${y}) scale(${s})`} d={sparklePath} fill={fill} {...ink(2 / s)} />;
}

export function SvgStar({ x, y, s = 1, fill = C.butter, className = '' }: { x: number; y: number; s?: number; fill?: string; className?: string }) {
  return <path className={className} transform={`translate(${x} ${y}) scale(${s})`} d={starPath} fill={fill} {...ink(2.4 / s)} />;
}

export function SvgCloud({ x, y, s = 1, className = '' }: { x: number; y: number; s?: number; className?: string }) {
  return (
    <g className={className} transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-36 10q-12 0-12-11t13-11q2-16 20-16 12 0 18 10 6-6 15-4 13 3 13 16 12 1 12 11T21 10z" fill="#fff" {...ink(2.6 / s)} />
      <path d="M-20 -6q4-6 10-6" fill="none" stroke={C.skyL} strokeWidth={3 / s} strokeLinecap="round" />
    </g>
  );
}

export function SvgFlag({ x, y, s = 1, color = C.coral, className = '' }: { x: number; y: number; s?: number; color?: string; className?: string }) {
  return (
    <g className={className} transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0v-40" {...ink(3 / s)} />
      <path className="flag-cloth" d="M0-40H26L19-32 26-23H0Z" fill={color} {...ink(2.4 / s)} />
      <ellipse cx="0" cy="1" rx="5" ry="2" fill={C.ink} opacity=".2" />
    </g>
  );
}

/** Standalone small sparkle for HTML layouts. */
export function Sparkle({ size = 22, color = C.butter, className = '' }: { size?: number; color?: string; className?: string }) {
  return (
    <svg className={'deco-sparkle ' + className} viewBox="-12 -12 24 24" width={size} height={size} aria-hidden="true">
      <path d={sparklePath} fill={color} {...ink(1.8)} />
    </svg>
  );
}

export function Star({ size = 26, color = C.butter, className = '' }: { size?: number; color?: string; className?: string }) {
  return (
    <svg className={'deco-star ' + className} viewBox="-15 -15 30 30" width={size} height={size} aria-hidden="true">
      <path d={starPath} fill={color} {...ink(2)} />
    </svg>
  );
}

// Printing dies echo the six islands. The sequence is decorative, independent of the ledger.
const dies = [
  'M141 103h23v10q0 12-12 12t-11-12z M164 106h5v9h-5',
  'M155 96l-15 18h8l-10 9h14v7h6v-7h14l-10-9h8z',
  'M155 96q-22 29 0 32 22-3 0-32',
  'M139 110l16-14 16 14v16h-12v-11h-8v11h-12z',
  'M147 98l-11 9 6 7 4-3v16h18v-16l4 3 6-7-11-9q-8 10-16 0',
  'M157 96l-17 19h11l-2 15 20-21h-12l5-13z',
];
export function StampImprint({ size = 56, label = 'STAMPEE', className = '', color = C.press, die }: { size?: number; label?: string; className?: string; color?: string; die?: number }) {
  return <svg className={'stamp-imprint ' + className} viewBox="0 0 200 165" width={size} height={size} aria-hidden="true">
    <g mask="url(#atlas-print)" fill={color} transform="rotate(-6 100 82)">
      <g stroke={color} fill="none">
        <rect x="10" y="19" width="180" height="127" rx="21" strokeWidth="8"/>
        <rect x="19" y="28" width="162" height="109" rx="13" strokeWidth="2.5"/>
        <path d="M20 91H180M131 92V136" strokeWidth="4"/>
        <path d="M29 39H170M29 126H123" strokeWidth="3" strokeDasharray="2 4"/>
      </g>
      <text x="76" y="117" fontSize="18" textAnchor="middle" fontFamily="var(--f-en)">FIELD 01</text>
      <text x="100" y="79" fontFamily="var(--f-en)" textAnchor="middle" fontSize="31" textLength="146" lengthAdjust="spacingAndGlyphs">{label}</text>
      {die !== undefined ? <path d={dies[die % dies.length]}/> : <path d="M152 98h7v11h11v7h-11v12h-7v-12h-11v-7h11Z" transform="rotate(45 155 113)"/>}
    </g>
  </svg>;
}

/** Rubber stamp tool that presses down in Motion E. */
export function StampTool({ size = 70, className = '' }: { size?: number; className?: string }) {
  return (
    <svg className={'stamp-tool ' + className} viewBox="0 0 80 100" width={size} height={size * 1.25} aria-hidden="true">
      <ellipse cx="40" cy="19" rx="14" ry="12" fill={C.redL} {...ink(2.6)} />
      <path d="M34 13q3-3 7-3.5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <rect x="33" y="29" width="14" height="22" rx="4" fill={C.redD} {...ink(2.6)} />
      <path d="M16 50h48q5 0 5 5v18H11V55q0-5 5-5z" fill={C.red} {...ink(2.6)} />
      <rect x="9" y="72" width="62" height="13" rx="4" fill={C.redD} {...ink(2.6)} />
    </svg>
  );
}

/** Short red ink burst shown the instant a stamp lands. */
export function InkBurst({ size = 90, className = '' }: { size?: number; className?: string }) {
  return (
    <svg className={'ink-burst ' + className} viewBox="-50 -50 100 100" width={size} height={size} aria-hidden="true">
      <circle r="34" fill="none" stroke={C.red} strokeWidth="3" opacity=".7" />
      {[0, 60, 120, 180, 240, 300].map(a => <circle key={a} cx={Math.cos(a * Math.PI / 180) * 42} cy={Math.sin(a * Math.PI / 180) * 42} r="3" fill={C.red} />)}
    </svg>
  );
}

/** Paper-cut treasure chest. The lid opens with .is-open. */
export function Chest({ size = 180, open = false, className = '' }: { size?: number; open?: boolean; className?: string }) {
  return (
    <svg className={`chest ${open ? 'is-open' : ''} ${className}`} viewBox="0 -24 200 194" width={size} height={size * .97} aria-hidden="true">
      <g className="chest-inside">
        <path d="M22 84L37 60H163L178 84Z" fill={C.ink} />
        <g transform="rotate(6 100 64)">
          <path d="M50 43H150V87H50Z" fill={C.lime} stroke={C.ink} strokeWidth="3"/>
          <path d="M65 65H114M96 50L116 65L96 80" stroke={C.grape} strokeWidth="8" fill="none"/>
          <path d="M131 45V83" stroke={C.ink} strokeDasharray="4 4" strokeWidth="3"/>
        </g>
      </g>
      <g className="chest-body">
        <path d="M23 80H177V153H23Z" fill={C.grape} stroke={C.ink} strokeWidth="4"/>
        <path d="M39 82V151M160 82V151" stroke="url(#print-check)" strokeWidth="14"/>
        <path d="M25 127L175 97V150H25Z" fill="url(#print-dots)" />
        <path d="M80 81H120V121H80Z" fill={C.butter} stroke={C.ink} strokeWidth="4"/>
        <circle cx="100" cy="98" r="6" fill={C.ink}/>
        <path d="M100 98V111" stroke={C.ink} strokeWidth="6"/>
      </g>
      <g className="chest-lid">
        <path d="M72 45V27H127V45" stroke={C.ink} strokeWidth="9" fill="none"/>
        <path d="M20 43H180V80H20Z" fill={C.pink} stroke={C.ink} strokeWidth="4"/>
        <path d="M39 45V78M160 45V78" stroke="url(#print-check)" strokeWidth="14"/>
        <path d="M77 60H123" stroke={C.ink} strokeWidth="7"/>
      </g>
    </svg>
  );
}

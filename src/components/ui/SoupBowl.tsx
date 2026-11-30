/** Lightweight animated steaming bowl (inline SVG + CSS keyframes; respects reduced-motion). */
export function SoupBowl({ className = "size-24" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Steaming bowl of soup">
      <g stroke="#f9853f" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.9">
        <path className="steam" d="M44 50c-6-7 6-11 0-18" />
        <path className="steam steam-2" d="M60 48c-6-7 6-11 0-18" />
        <path className="steam steam-3" d="M76 50c-6-7 6-11 0-18" />
      </g>
      <g className="bowl-bob">
        <ellipse cx="60" cy="64" rx="44" ry="9" fill="#c2410c" />
        <ellipse cx="60" cy="63" rx="40" ry="6.5" fill="#ea580c" />
        <circle cx="48" cy="62" r="2.2" fill="#65a30d" />
        <circle cx="66" cy="64" r="1.8" fill="#65a30d" />
        <circle cx="74" cy="61" r="1.6" fill="#fde68a" />
        <circle cx="55" cy="65" r="1.4" fill="#fde68a" />
        <path d="M16 64h88c0 22-19 38-44 38S16 86 16 64z" fill="#3f271b" />
        <path d="M16 64h88c-1 4-2 7-4 10H20c-2-3-3-6-4-10z" fill="#5b3a29" />
        <rect x="44" y="100" width="32" height="6" rx="3" fill="#2a1a12" />
        <path d="M30 76c4 10 14 17 26 18" stroke="#fff8ef" strokeOpacity=".25" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
}

interface HuntLogoProps {
  className?: string;
}

/**
 * ASTER luxury monochrome emblem:
 * Precision 4-point concave star (aster) framed by a minimal tactical diamond crest.
 */
export function HuntLogo({ className = 'h-14 w-14' }: HuntLogoProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="ASTER logo"
    >
      <defs>
        <linearGradient id="asterSilver" x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#e4e4e7" />
          <stop offset="100%" stopColor="#a1a1aa" />
        </linearGradient>
      </defs>

      {/* Obsidian seal */}
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="10"
        fill="#09090b"
        stroke="#27272a"
        strokeWidth="2"
      />

      {/* Subtle architectural diamond hairline */}
      <path
        d="M32 10L54 32L32 54L10 32Z"
        stroke="#3f3f46"
        strokeWidth="1.2"
      />

      {/* Primary 4-point luxury concave star (ASTER) */}
      <path
        d="M32 9C33.4 23.2 40.8 30.6 55 32C40.8 33.4 33.4 40.8 32 55C30.6 40.8 23.2 33.4 9 32C23.2 30.6 30.6 23.2 32 9Z"
        fill="url(#asterSilver)"
      />

      {/* Precision negative-space inner core */}
      <path
        d="M32 23.5L35.2 28.8L40.5 32L35.2 35.2L32 40.5L28.8 35.2L23.5 32L28.8 28.8Z"
        fill="#09090b"
      />

      {/* Center pinpoint */}
      <circle cx="32" cy="32" r="2.2" fill="#ffffff" />
    </svg>
  );
}

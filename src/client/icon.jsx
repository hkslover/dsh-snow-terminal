/** Monochrome Snow Terminal glyph shared by the right-sidebar guide and tab title. */
export function SnowTerminalIcon({ size = 18, className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect x="2.5" y="4" width="19" height="16" rx="4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="m7.2 9 3 3-3 3M12.4 15h4.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Route lines in the shape of an H: one leaves a station, another halts at the diamond the route
 * map uses for a stop. White, not red, because red is kept for a run that is stopped right now.
 * Same drawing as public/app-icon.svg; app/icon.svg is a plainer cut that stays clear at 16px.
 */
export function BrandMark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="var(--accent)" />
      <path
        d="M9 9v16M9 16h14M23 6.5V22"
        fill="none"
        stroke="var(--on-accent)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle
        cx="9"
        cy="8.5"
        r="3"
        fill="var(--accent)"
        stroke="var(--on-accent)"
        strokeWidth="2.4"
      />
      <path d="m23 17.8 5 5-5 5-5-5z" fill="var(--on-accent)" />
    </svg>
  );
}

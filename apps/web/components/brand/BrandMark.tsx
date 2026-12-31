/**
 * A route in the shape of an S: it leaves a station and halts at the diamond the route map uses for
 * a stop. White, not red, because red is kept for a run that is stopped right now.
 * Same drawing as public/app-icon.svg; app/icon.svg is a plainer cut that stays clear at 16px.
 */
export function BrandMark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="var(--accent)" />
      <path
        d="M22.5 8H13a4 4 0 0 0 0 8h6a4 4 0 0 1 0 8H9"
        fill="none"
        stroke="var(--on-accent)"
        strokeWidth="3"
      />
      <circle
        cx="22.5"
        cy="8"
        r="3"
        fill="var(--accent)"
        stroke="var(--on-accent)"
        strokeWidth="2.4"
      />
      <path d="m9.5 18.8 5.2 5.2-5.2 5.2L4.3 24z" fill="var(--on-accent)" />
    </svg>
  );
}

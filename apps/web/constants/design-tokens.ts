/**
 * Design tokens for SpecForge UI
 *
 * Centralized design system constants for consistent styling.
 */

// ---------------------------------------------------------------------------
// Colors
// ---------------------------------------------------------------------------

export const colors = {
  // Primary
  primary: {
    50: 'var(--accent-soft)',
    100: 'var(--accent-soft)',
    200: 'var(--accent-line)',
    500: 'var(--accent)',
    600: 'var(--accent)',
    700: 'var(--accent)',
  },

  // Neutral / Gray
  neutral: {
    50: 'var(--surface-2)',
    100: 'var(--bg)',
    200: 'var(--line)',
    300: 'var(--line-strong)',
    400: 'var(--ink-3)',
    500: 'var(--ink-3)',
    600: 'var(--ink-2)',
    700: 'var(--ink-2)',
    800: 'var(--ink)',
    900: 'var(--ink)',
  },

  // Semantic
  success: {
    50: 'var(--go-soft)',
    100: 'var(--go-soft)',
    200: 'var(--go-line)',
    500: 'var(--go)',
    600: 'var(--go)',
  },

  warning: {
    50: 'var(--caution-soft)',
    100: 'var(--caution-soft)',
    200: 'var(--caution-line)',
    500: 'var(--caution)',
    600: 'var(--caution)',
  },

  error: {
    50: 'var(--issue-soft)',
    100: 'var(--issue-soft)',
    200: 'var(--issue-line)',
    500: 'var(--issue)',
    600: 'var(--issue)',
  },

  info: {
    50: 'var(--accent-soft)',
    100: 'var(--accent-soft)',
    200: 'var(--accent-line)',
    500: 'var(--accent)',
    600: 'var(--accent)',
  },

  // Document kinds
  documentKind: {
    screenSpec: { color: 'var(--violet)', bg: 'var(--violet-soft)', border: 'var(--violet-line)' },
    apiSpec: { color: 'var(--go)', bg: 'var(--go-soft)', border: 'var(--go-line)' },
    erSpec: { color: 'var(--accent)', bg: 'var(--accent-soft)', border: 'var(--accent-line)' },
    businessRule: {
      color: 'var(--caution)',
      bg: 'var(--caution-soft)',
      border: 'var(--caution-line)',
    },
  },

  // Background
  background: {
    page: 'var(--bg)',
    card: 'var(--surface)',
    subtle: 'var(--surface-2)',
  },
} as const;

// ---------------------------------------------------------------------------
// Spacing
// ---------------------------------------------------------------------------

export const spacing = {
  0: '0',
  1: '4px',
  2: '6px',
  3: '8px',
  4: '10px',
  5: '12px',
  6: '14px',
  7: '16px',
  8: '20px',
  9: '24px',
  10: '32px',
} as const;

// ---------------------------------------------------------------------------
// Typography
// ---------------------------------------------------------------------------

export const typography = {
  fontFamily: {
    base: "'Helvetica Neue', Arial, 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', Meiryo, sans-serif",
    mono: "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace",
  },

  fontSize: {
    xs: '0.7rem',
    sm: '0.75rem',
    base: '0.8rem',
    md: '0.875rem',
    lg: '1rem',
    xl: '1.125rem',
    '2xl': '1.5rem',
  },

  fontWeight: {
    normal: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },

  lineHeight: {
    tight: 1.2,
    normal: 1.5,
    relaxed: 1.6,
  },
} as const;

// ---------------------------------------------------------------------------
// Border Radius
// ---------------------------------------------------------------------------

export const borderRadius = {
  none: '0',
  sm: '4px',
  md: '6px',
  lg: '8px',
  full: '9999px',
} as const;

// ---------------------------------------------------------------------------
// Shadows
// ---------------------------------------------------------------------------

export const shadows = {
  none: 'none',
  sm: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
  md: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
  lg: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
} as const;

// ---------------------------------------------------------------------------
// Transitions
// ---------------------------------------------------------------------------

export const transitions = {
  fast: '0.1s',
  normal: '0.15s',
  slow: '0.3s',
} as const;

// ---------------------------------------------------------------------------
// Z-Index
// ---------------------------------------------------------------------------

export const zIndex = {
  base: 0,
  dropdown: 100,
  modal: 200,
  tooltip: 300,
  toast: 400,
} as const;

/**
 * Validation constants for SpecForge
 *
 * Centralized validation settings and scoring configuration.
 */

// ---------------------------------------------------------------------------
// Quality Score Configuration
// ---------------------------------------------------------------------------

/**
 * Penalty points deducted from quality score for each issue severity.
 */
export const QUALITY_SCORE_PENALTIES = {
  error: 10,
  warning: 3,
  info: 0,
} as const;

/**
 * Maximum deduction per category to prevent score from dropping too quickly.
 * Categories are determined by issue ID prefix.
 */
export const QUALITY_SCORE_CATEGORY_CAPS = {
  duplicate: 20, // 重複キー
  required: 30, // 必須フィールド未入力
  'empty-row': 10, // 空行
  'invalid-path': 15, // パス形式エラー
  'invalid-api': 15, // API関連エラー
  'missing-options': 15, // 選択肢未設定
  reference: 20, // 参照エラー
  default: 40, // その他（カテゴリ未定義）
} as const;

/**
 * Score thresholds for determining quality status.
 */
export const QUALITY_SCORE_THRESHOLDS = {
  good: 80,
  caution: 60,
} as const;

/**
 * Status labels for quality score display.
 */
export const QUALITY_STATUS_LABELS = {
  good: '良好',
  caution: '注意',
  'needs-improvement': '要改善',
} as const;

/**
 * Status colors for quality score display.
 */
export const QUALITY_STATUS_COLORS = {
  good: {
    color: 'var(--go)',
    bg: 'var(--go-soft)',
    border: 'var(--go-line)',
  },
  caution: {
    color: 'var(--caution)',
    bg: 'var(--caution-soft)',
    border: 'var(--caution-line)',
  },
  'needs-improvement': {
    color: 'var(--issue)',
    bg: 'var(--issue-soft)',
    border: 'var(--issue-line)',
  },
} as const;

// ---------------------------------------------------------------------------
// Validation Rules Configuration
// ---------------------------------------------------------------------------

/**
 * Maximum length for visible condition text before showing info warning.
 */
export const MAX_VISIBLE_CONDITION_LENGTH = 120;

/**
 * Severity levels for validation issues.
 */
export const SEVERITY_LEVELS = {
  error: 'error',
  warning: 'warning',
  info: 'info',
} as const;

export type SeverityLevel = keyof typeof SEVERITY_LEVELS;

// ---------------------------------------------------------------------------
// Reference Types Configuration
// ---------------------------------------------------------------------------

/**
 * Labels and colors for unconnected reference types.
 */
export const REFERENCE_TYPE_CONFIG = {
  'broken-ref': {
    label: '参照切れ',
    color: 'var(--issue)',
    bg: 'var(--issue-soft)',
    border: 'var(--issue-line)',
  },
  'orphan-api': {
    label: '未参照',
    color: 'var(--caution)',
    bg: 'var(--caution-soft)',
    border: 'var(--caution-line)',
  },
  'orphan-screen': {
    label: '未接続',
    color: 'var(--caution)',
    bg: 'var(--caution-soft)',
    border: 'var(--caution-line)',
  },
  'missing-event-target': {
    label: '対象不明',
    color: 'var(--caution)',
    bg: 'var(--caution-soft)',
    border: 'var(--caution-line)',
  },
  'missing-api-connection': {
    label: 'API未接続',
    color: 'var(--caution)',
    bg: 'var(--caution-soft)',
    border: 'var(--caution-line)',
  },
} as const;

export type ReferenceType = keyof typeof REFERENCE_TYPE_CONFIG;

// ---------------------------------------------------------------------------
// Document Kind Configuration
// ---------------------------------------------------------------------------

/**
 * Display configuration for document kinds.
 */
export const DOCUMENT_KIND_CONFIG = {
  'screen-spec': {
    label: 'Screen',
    color: 'var(--violet)',
    bg: 'var(--violet-soft)',
    border: 'var(--violet-line)',
  },
  'api-spec': {
    label: 'API',
    color: 'var(--go)',
    bg: 'var(--go-soft)',
    border: 'var(--go-line)',
  },
  'er-spec': {
    label: 'ER',
    color: 'var(--accent)',
    bg: 'var(--accent-soft)',
    border: 'var(--accent-line)',
  },
  'business-rule': {
    label: 'Rule',
    color: 'var(--caution)',
    bg: 'var(--caution-soft)',
    border: 'var(--caution-line)',
  },
} as const;

export type DocumentKindKey = keyof typeof DOCUMENT_KIND_CONFIG;

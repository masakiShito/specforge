import type { Section } from '@specforge/document-schema';

import type { FieldValue } from '../lib/document-editor/create-document-state';

export type SectionStatus = 'not-started' | 'in-progress' | 'needs-fix' | 'complete';

export interface SectionStatusInfo {
  status: SectionStatus;
  statusLabel: string;
  color: string;
  backgroundColor: string;
}

const STATUS_MAP: Record<SectionStatus, Omit<SectionStatusInfo, 'status'>> = {
  'not-started': {
    statusLabel: '未着手',
    color: 'var(--ink-3)',
    backgroundColor: 'var(--bg)',
  },
  'in-progress': {
    statusLabel: '入力中',
    color: 'var(--accent)',
    backgroundColor: 'var(--accent-soft)',
  },
  'needs-fix': {
    statusLabel: '要修正',
    color: 'var(--issue)',
    backgroundColor: 'var(--issue-soft)',
  },
  complete: {
    statusLabel: '完了',
    color: 'var(--go)',
    backgroundColor: 'var(--go-soft)',
  },
};

export function getSectionStatus(
  section: Section,
  fieldValues: Record<string, FieldValue>,
  missingRequiredCount: number
): SectionStatusInfo {
  const status = determineSectionStatus(section, fieldValues, missingRequiredCount);
  return { status, ...STATUS_MAP[status] };
}

function determineSectionStatus(
  section: Section,
  fieldValues: Record<string, FieldValue>,
  missingRequiredCount: number
): SectionStatus {
  // Error exists → needs fix
  if (missingRequiredCount > 0) {
    return 'needs-fix';
  }

  const hasAnyInput = section.fields.some((field) => {
    const value = fieldValues[field.id];
    return value !== undefined && value !== null && value !== '';
  });

  if (!hasAnyInput) {
    return 'not-started';
  }

  // All required fields filled + has input → complete
  const allRequiredFilled = section.fields
    .filter((f) => f.required)
    .every((f) => {
      const v = fieldValues[f.id];
      return v !== undefined && v !== null && v !== '';
    });

  if (allRequiredFilled) {
    return 'complete';
  }

  return 'in-progress';
}

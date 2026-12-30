import type { Project } from '@specforge/document-schema';

import type { ValidationItem } from '../../types/validation';
import { convertDesignIssues, enrichValidation } from '../../utils/enrichValidation';
import type { DocumentEditorState } from '../document-editor/create-document-state';
import { validateDocument } from '../document-editor/validate-document';
import type { DesignValidationIssue } from './types';

/** Everything the inspection reports about a project: blank required fields, then design issues. */
export function collectValidationItems(
  project: Project,
  states: Record<string, DocumentEditorState>,
  designIssues: DesignValidationIssue[]
): ValidationItem[] {
  const blanks = project.documents.flatMap((document) => {
    const state = states[document.id];
    if (!state) return [];
    // Tables are covered by the design issues.
    const warnings = validateDocument(state).warnings.filter(
      ({ id }) => !id.includes(':table-empty') && !id.includes(':row')
    );
    return enrichValidation(warnings).map((item) => ({
      ...item,
      documentId: document.id,
      documentTitle: document.title,
    }));
  });
  const titles = new Map(project.documents.map(({ id, title }) => [id, title]));
  const issues = convertDesignIssues(designIssues).map((item) => ({
    ...item,
    documentTitle: titles.get(item.documentId ?? '') ?? '',
  }));
  return [...blanks, ...issues];
}

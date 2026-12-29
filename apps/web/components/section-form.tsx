import { useEffect, useRef, type MutableRefObject } from 'react';
import type { Project, Section } from '@specforge/document-schema';

import type { DocumentEditorState, FieldValue } from '../lib/document-editor/create-document-state';
import { FieldDescription } from './field/FieldDescription';
import { FieldRenderer } from './field-renderer';

interface SectionFormProps {
  section: Section;
  fieldValues: Record<string, FieldValue>;
  errorFieldIds: Set<string>;
  cellErrors?: Set<string>;
  cellWarnings?: Set<string>;
  focusFieldId?: string | null;
  fieldRefs: MutableRefObject<Record<string, HTMLElement | null>>;
  onValueChange: (fieldId: string, value: FieldValue) => void;
  onFocusHandled?: () => void;
  project: Project;
  documentStates: Record<string, DocumentEditorState>;
  onNavigateToReference?: (documentId: string, sectionId?: string, fieldId?: string) => void;
}

export function SectionForm({
  section,
  fieldValues,
  errorFieldIds,
  cellErrors,
  cellWarnings,
  focusFieldId,
  fieldRefs,
  onValueChange,
  onFocusHandled,
  project,
  documentStates,
  onNavigateToReference,
}: SectionFormProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focusFieldId) return;

    const el = fieldRefs.current[focusFieldId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if ('focus' in el && typeof el.focus === 'function') {
        el.focus();
      }
      onFocusHandled?.();
    }
  }, [focusFieldId, fieldRefs, onFocusHandled]);

  return (
    <section ref={containerRef}>
      <header
        style={{ marginBottom: '16px', borderBottom: '1px solid var(--bg)', paddingBottom: '12px' }}
      >
        <h2 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600, color: 'var(--ink)' }}>
          {section.title}
        </h2>
        <p style={{ margin: '4px 0 0', color: 'var(--ink-3)', fontSize: '0.75rem' }}>
          {section.required ? '必須セクション' : '任意セクション'}
        </p>
      </header>

      <div style={{ display: 'grid', gap: '16px' }}>
        {section.fields.map((field) => {
          const hasError = errorFieldIds.has(field.id);

          return (
            <div key={field.id}>
              <label
                htmlFor={field.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontWeight: 600,
                  fontSize: '0.875rem',
                  color: 'var(--ink-2)',
                  marginBottom: field.description ? '2px' : '6px',
                }}
              >
                {field.label}
                {field.required && (
                  <>
                    <span
                      style={{
                        color: 'var(--stop)',
                        fontSize: '0.875rem',
                        lineHeight: 1,
                      }}
                      aria-hidden="true"
                    >
                      *
                    </span>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 600,
                        color: 'var(--stop)',
                        border: '1px solid var(--stop-line)',
                        borderRadius: '4px',
                        padding: '0 4px',
                        lineHeight: '1.6',
                      }}
                    >
                      必須
                    </span>
                  </>
                )}
              </label>
              <FieldDescription description={field.description} />
              <FieldRenderer
                ref={(el) => {
                  fieldRefs.current[field.id] = el;
                }}
                field={field}
                value={fieldValues[field.id]}
                hasError={hasError}
                cellErrors={cellErrors}
                cellWarnings={cellWarnings}
                onValueChange={onValueChange}
                project={project}
                documentStates={documentStates}
                onNavigateToReference={onNavigateToReference}
              />
              {hasError && field.valueType !== 'table' && (
                <div
                  style={{
                    marginTop: '4px',
                    fontSize: '0.72rem',
                    color: 'var(--stop)',
                    fontWeight: 500,
                  }}
                >
                  この項目は必須です。入力してください。
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

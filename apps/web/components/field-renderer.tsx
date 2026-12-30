import { forwardRef, type CSSProperties, type Ref } from 'react';
import type { Field, Project } from '@specforge/document-schema';

import type {
  DocumentEditorState,
  FieldValue,
  TableRowValue,
} from '../lib/document-editor/create-document-state';
import { getCandidatesForReference, resolveReferenceLabel } from '../lib/reference/helpers';
import { isReferenceValue, toReferenceValue } from '../lib/reference/model';
import { ReferenceSelect } from './field/ReferenceSelect';
import { TableFieldEditor } from './field/TableFieldEditor';

interface FieldRendererProps {
  field: Field;
  value: FieldValue;
  hasError?: boolean;
  cellErrors?: Set<string>;
  cellWarnings?: Set<string>;
  onValueChange: (fieldId: string, value: FieldValue) => void;
  project: Project;
  documentStates: Record<string, DocumentEditorState>;
  onNavigateToReference?: (documentId: string, sectionId?: string, fieldId?: string) => void;
}

function getInputStyle(hasError: boolean): CSSProperties {
  return {
    width: '100%',
    border: hasError ? '1.5px solid var(--issue)' : '1px solid var(--line)',
    borderRadius: '6px',
    padding: '8px 10px',
    fontSize: '0.875rem',
    color: 'var(--ink)',
    backgroundColor: hasError ? 'var(--issue-soft)' : 'var(--surface)',
    boxSizing: 'border-box',
    outline: 'none',
  };
}

export const FieldRenderer = forwardRef(function FieldRenderer(
  {
    field,
    value,
    hasError = false,
    cellErrors,
    cellWarnings,
    onValueChange,
    project,
    documentStates,
    onNavigateToReference,
  }: FieldRendererProps,
  ref: Ref<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
) {
  const style = getInputStyle(hasError);

  if (field.valueType === 'text')
    return (
      <input
        ref={ref as Ref<HTMLInputElement>}
        id={field.id}
        aria-invalid={hasError || undefined}
        style={style}
        type="text"
        placeholder={field.placeholder ?? 'テキストを入力'}
        value={typeof value === 'string' ? value : ''}
        onChange={(event) => onValueChange(field.id, event.target.value)}
      />
    );
  if (field.valueType === 'textarea')
    return (
      <textarea
        ref={ref as Ref<HTMLTextAreaElement>}
        id={field.id}
        aria-invalid={hasError || undefined}
        style={{ ...style, minHeight: '100px', resize: 'vertical' }}
        placeholder={field.placeholder ?? 'テキストを入力'}
        value={typeof value === 'string' ? value : ''}
        onChange={(event) => onValueChange(field.id, event.target.value)}
      />
    );
  if (field.valueType === 'number')
    return (
      <input
        ref={ref as Ref<HTMLInputElement>}
        id={field.id}
        aria-invalid={hasError || undefined}
        style={style}
        type="number"
        value={typeof value === 'number' ? value : ''}
        onChange={(event) =>
          onValueChange(
            field.id,
            event.target.value === '' ? undefined : Number(event.target.value)
          )
        }
      />
    );

  if (field.valueType === 'reference' && field.reference) {
    const candidates = getCandidatesForReference(project, documentStates, field.reference);
    const current = isReferenceValue(value) ? value : undefined;
    const isInvalid = !!current && !candidates.some((c) => c.id === current.refId);
    const label = current
      ? resolveReferenceLabel(project, documentStates, current, '参照先へ移動')
      : undefined;

    return (
      <ReferenceSelect
        id={field.id}
        candidates={candidates}
        current={current}
        hasError={hasError}
        isInvalid={isInvalid}
        onSelect={(candidate) =>
          onValueChange(field.id, candidate ? toReferenceValue(candidate) : undefined)
        }
        onNavigateToReference={onNavigateToReference}
        resolvedLabel={label}
      />
    );
  }

  if (field.valueType === 'boolean') {
    const normalizedValue = typeof value === 'boolean' ? String(value) : '';
    return (
      <select
        ref={ref as Ref<HTMLSelectElement>}
        id={field.id}
        aria-invalid={hasError || undefined}
        style={style}
        value={normalizedValue}
        onChange={(event) =>
          onValueChange(
            field.id,
            event.target.value === '' ? undefined : event.target.value === 'true'
          )
        }
      >
        <option value="">未選択</option>
        <option value="true">はい</option>
        <option value="false">いいえ</option>
      </select>
    );
  }
  if (field.valueType === 'enum')
    return (
      <select
        ref={ref as Ref<HTMLSelectElement>}
        id={field.id}
        aria-invalid={hasError || undefined}
        style={style}
        value={typeof value === 'string' ? value : ''}
        onChange={(event) => onValueChange(field.id, event.target.value)}
      >
        <option value="">選択してください</option>
        {field.options?.map((option) => (
          <option key={option.id} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );

  if (field.valueType === 'table' && field.table) {
    const rows = Array.isArray(value) ? (value as TableRowValue[]) : [];
    return (
      <TableFieldEditor
        field={field}
        table={field.table}
        rows={rows}
        hasError={hasError}
        cellErrors={cellErrors}
        cellWarnings={cellWarnings}
        onRowsChange={(newRows) => onValueChange(field.id, newRows)}
        project={project}
        documentStates={documentStates}
        onNavigateToReference={onNavigateToReference}
      />
    );
  }

  return (
    <div
      style={{
        border: '1px dashed var(--issue-line)',
        borderRadius: '6px',
        padding: '10px 12px',
        color: 'var(--issue)',
        fontSize: '0.8rem',
        backgroundColor: 'var(--issue-soft)',
      }}
    >
      不明なフィールド型です
    </div>
  );
});

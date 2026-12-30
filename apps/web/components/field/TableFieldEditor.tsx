'use client';

import { useState, useCallback, useMemo, type CSSProperties } from 'react';
import type { Field, Project, Table } from '@specforge/document-schema';

import type {
  DocumentEditorState,
  TableRowValue,
} from '../../lib/document-editor/create-document-state';
import { isReferenceValue, toReferenceValue } from '../../lib/reference/model';
import { getCandidatesForReference, resolveReferenceLabel } from '../../lib/reference/helpers';
import { ReferenceSelect } from './ReferenceSelect';
import { VirtualizedTableWrapper } from './VirtualizedTableBody';
import { VIRTUALIZATION_THRESHOLD, DEFAULT_ROW_HEIGHT } from '../../hooks/useVirtualization';

interface TableFieldEditorProps {
  field: Field;
  table: Table;
  rows: TableRowValue[];
  hasError?: boolean;
  cellErrors?: Set<string>;
  cellWarnings?: Set<string>;
  onRowsChange: (rows: TableRowValue[]) => void;
  project: Project;
  documentStates: Record<string, DocumentEditorState>;
  onNavigateToReference?: (documentId: string, sectionId?: string, fieldId?: string) => void;
}

function createEmptyRow(columns: Field[]): TableRowValue {
  const row: TableRowValue = {};
  for (const column of columns) {
    row[column.key] = column.valueType === 'boolean' ? undefined : '';
  }
  return row;
}

function isRowEmpty(row: TableRowValue, columns: Field[]): boolean {
  return columns.every((col) => {
    const value = row[col.key];
    return value === undefined || value === null || value === '';
  });
}

const tableStyle: CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: '0.825rem',
};
const thStyle: CSSProperties = {
  padding: '6px 8px',
  borderBottom: '2px solid var(--line)',
  textAlign: 'left',
  fontWeight: 600,
  fontSize: '0.8rem',
  color: 'var(--ink-2)',
  backgroundColor: 'var(--surface-2)',
};
const tdStyle: CSSProperties = {
  padding: '4px 6px',
  borderBottom: '1px solid var(--bg)',
  verticalAlign: 'top',
};

function getCellInputStyle(hasError: boolean, hasWarning?: boolean): CSSProperties {
  let border = '1px solid var(--line)';
  let bg = 'var(--surface)';
  if (hasError) {
    border = '1.5px solid var(--issue)';
    bg = 'var(--issue-soft)';
  } else if (hasWarning) {
    border = '1.5px solid var(--caution)';
    bg = 'var(--caution-soft)';
  }
  return {
    width: '100%',
    border,
    borderRadius: '4px',
    padding: '5px 7px',
    fontSize: '0.825rem',
    color: 'var(--ink)',
    backgroundColor: bg,
    boxSizing: 'border-box',
    outline: 'none',
  };
}

function ColumnHeader({ column }: { column: Field }) {
  const [expanded, setExpanded] = useState(false);
  const desc = column.description ?? '';
  const isLong = desc.length > 50;
  const displayDesc = !isLong || expanded ? desc : desc.slice(0, 50) + '...';

  return (
    <th style={thStyle}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap' }}>
        <span>{column.label}</span>
        {column.required && (
          <span style={{ color: 'var(--ink-3)', fontSize: '0.7rem', fontWeight: 400 }}>必須</span>
        )}
      </div>
      {desc && (
        <div
          style={{
            fontWeight: 400,
            fontSize: '0.72rem',
            color: 'var(--ink-3)',
            marginTop: '2px',
            lineHeight: '1.4',
            whiteSpace: 'normal',
            maxWidth: '180px',
          }}
        >
          {displayDesc}
          {isLong && (
            <button
              type="button"
              onClick={() => setExpanded((p) => !p)}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                marginLeft: '3px',
                fontSize: '0.7rem',
                color: 'var(--accent)',
                cursor: 'pointer',
              }}
            >
              {expanded ? '閉じる' : '...'}
            </button>
          )}
        </div>
      )}
    </th>
  );
}

export function TableFieldEditor({
  field,
  table,
  rows,
  hasError,
  cellErrors,
  cellWarnings,
  onRowsChange,
  project,
  documentStates,
  onNavigateToReference,
}: TableFieldEditorProps) {
  const columns = table.columns;
  const shouldVirtualize = rows.length > VIRTUALIZATION_THRESHOLD;

  const handleCellChange = useCallback(
    (rowIndex: number, columnKey: string, value: TableRowValue[string]) => {
      const nextRows = rows.map((row, index) =>
        index === rowIndex ? { ...row, [columnKey]: value } : row
      );
      onRowsChange(nextRows);
    },
    [rows, onRowsChange]
  );

  const handleDeleteRow = useCallback(
    (rowIndex: number) => {
      onRowsChange(rows.filter((_, i) => i !== rowIndex));
    },
    [rows, onRowsChange]
  );

  const handleAddRow = useCallback(() => {
    onRowsChange([...rows, createEmptyRow(columns)]);
  }, [rows, columns, onRowsChange]);

  // Memoize visible rows for large tables
  const visibleRows = useMemo(() => {
    if (!shouldVirtualize) {
      return rows;
    }
    // For virtualized tables, we show a summary indicator
    return rows;
  }, [rows, shouldVirtualize]);

  return (
    <div
      style={{
        border: hasError ? '1.5px solid var(--issue)' : '1px solid var(--line)',
        borderRadius: '6px',
        overflow: 'hidden',
        backgroundColor: hasError ? 'var(--issue-soft)' : 'var(--surface)',
      }}
    >
      {/* Row count indicator for large tables */}
      {shouldVirtualize && (
        <div
          style={{
            padding: '6px 10px',
            backgroundColor: 'var(--accent-soft)',
            borderBottom: '1px solid var(--accent-line)',
            fontSize: '0.75rem',
            color: 'var(--accent)',
          }}
        >
          大量データモード: {rows.length} 行（スクロールで表示）
        </div>
      )}

      <VirtualizedTableWrapper rowCount={rows.length}>
        <table style={tableStyle}>
          <thead style={{ position: shouldVirtualize ? 'sticky' : undefined, top: 0, zIndex: 1 }}>
            <tr>
              {columns.map((c) => (
                <ColumnHeader key={c.id} column={c} />
              ))}
              <th style={{ ...thStyle, width: '50px', textAlign: 'center' }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row, rowIndex) => (
              <tr
                key={rowIndex}
                style={{
                  backgroundColor: isRowEmpty(row, columns) ? 'var(--caution-soft)' : undefined,
                  height: shouldVirtualize ? DEFAULT_ROW_HEIGHT : undefined,
                }}
              >
                {columns.map((col) => {
                  const cellKey = `${field.id}:row${rowIndex}:${col.key}`;
                  return (
                    <td key={col.id} style={tdStyle}>
                      {renderCellInput(
                        col,
                        row[col.key],
                        cellErrors?.has(cellKey) ?? false,
                        cellWarnings?.has(cellKey) ?? false,
                        (value) => handleCellChange(rowIndex, col.key, value),
                        project,
                        documentStates,
                        onNavigateToReference
                      )}
                    </td>
                  );
                })}
                <td style={{ ...tdStyle, textAlign: 'center' }}>
                  <button
                    type="button"
                    style={{
                      background: 'none',
                      border: '1px solid var(--line)',
                      borderRadius: '4px',
                      padding: '4px 8px',
                      fontSize: '0.7rem',
                      color: 'var(--ink-3)',
                      cursor: 'pointer',
                    }}
                    onClick={() => handleDeleteRow(rowIndex)}
                  >
                    削除
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </VirtualizedTableWrapper>

      <div
        style={{
          padding: '8px 10px',
          borderTop: '1px solid var(--bg)',
          backgroundColor: 'var(--surface-2)',
        }}
      >
        <button
          type="button"
          style={{
            background: 'none',
            border: '1px solid var(--line-strong)',
            borderRadius: '6px',
            padding: '6px 14px',
            fontSize: '0.8rem',
            color: 'var(--ink-2)',
            cursor: 'pointer',
            fontWeight: 500,
          }}
          onClick={handleAddRow}
        >
          + 行を追加
        </button>
      </div>
    </div>
  );
}

function renderCellInput(
  column: Field,
  value: TableRowValue[string],
  hasError: boolean,
  hasWarning: boolean,
  onChange: (value: TableRowValue[string]) => void,
  project: Project,
  documentStates: Record<string, DocumentEditorState>,
  onNavigateToReference?: (documentId: string, sectionId?: string, fieldId?: string) => void
) {
  const inputStyle = getCellInputStyle(hasError, hasWarning);

  if (column.valueType === 'reference' && column.reference) {
    const candidates = getCandidatesForReference(project, documentStates, column.reference);
    const currentRef = isReferenceValue(value) ? value : undefined;
    const isInvalid = !!currentRef && !candidates.some((c) => c.id === currentRef.refId);
    const label = currentRef
      ? resolveReferenceLabel(project, documentStates, currentRef, '参照先へ移動')
      : undefined;

    return (
      <ReferenceSelect
        candidates={candidates}
        current={currentRef}
        hasError={hasError}
        hasWarning={hasWarning}
        isInvalid={isInvalid}
        onSelect={(candidate) => onChange(candidate ? toReferenceValue(candidate) : undefined)}
        onNavigateToReference={onNavigateToReference}
        resolvedLabel={label}
        ariaLabel={column.label}
        compact
      />
    );
  }

  if (column.valueType === 'enum') {
    return (
      <select
        aria-label={column.label}
        style={inputStyle}
        value={typeof value === 'string' ? value : ''}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">選択してください</option>
        {column.options?.map((option) => (
          <option key={option.id} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }

  if (column.valueType === 'boolean') {
    const normalizedValue = typeof value === 'boolean' ? String(value) : '';
    return (
      <select
        aria-label={column.label}
        style={inputStyle}
        value={normalizedValue}
        onChange={(event) =>
          onChange(event.target.value === '' ? undefined : event.target.value === 'true')
        }
      >
        <option value="">未選択</option>
        <option value="true">はい</option>
        <option value="false">いいえ</option>
      </select>
    );
  }

  if (column.valueType === 'number') {
    return (
      <input
        type="number"
        aria-label={column.label}
        style={inputStyle}
        value={typeof value === 'number' ? value : ''}
        onChange={(event) =>
          onChange(event.target.value === '' ? undefined : Number(event.target.value))
        }
      />
    );
  }

  return (
    <input
      type="text"
      aria-label={column.label}
      style={inputStyle}
      value={typeof value === 'string' ? value : ''}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

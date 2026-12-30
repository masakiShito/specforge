'use client';

import { useMemo, useState, useCallback } from 'react';
import { Dialog } from './common/Dialog';
import type { Document, DocumentKind } from '@specforge/document-schema';

import { creatableKinds } from '../lib/document-editor/create-document';

const KIND_LABELS: Record<string, string> = {
  'screen-spec': '画面',
  'api-spec': 'API',
  'er-spec': 'ER',
  'business-rule': '業務',
};

const KIND_GROUP_LABELS: Record<string, string> = {
  'screen-spec': '画面設計',
  'api-spec': 'API設計',
  'er-spec': 'ER設計',
  'business-rule': '業務ルール',
};

const KIND_ORDER: string[] = ['screen-spec', 'api-spec', 'er-spec', 'business-rule'];

const KIND_COLORS: Record<
  string,
  { color: string; bg: string; selectedColor: string; selectedBg: string }
> = {
  'screen-spec': {
    color: 'var(--violet)',
    bg: 'var(--violet-soft)',
    selectedColor: 'var(--violet)',
    selectedBg: 'var(--violet-soft)',
  },
  'api-spec': {
    color: 'var(--go)',
    bg: 'var(--go-soft)',
    selectedColor: 'var(--go)',
    selectedBg: 'var(--go-soft)',
  },
  'er-spec': {
    color: 'var(--accent)',
    bg: 'var(--accent-soft)',
    selectedColor: 'var(--accent)',
    selectedBg: 'var(--accent-soft)',
  },
  'business-rule': {
    color: 'var(--caution)',
    bg: 'var(--caution-soft)',
    selectedColor: 'var(--caution)',
    selectedBg: 'var(--caution-soft)',
  },
};

interface DocumentGroup {
  kind: string;
  label: string;
  documents: Document[];
}

function groupDocumentsByKind(documents: Document[]): DocumentGroup[] {
  const grouped = new Map<string, Document[]>();

  for (const doc of documents) {
    const existing = grouped.get(doc.kind) ?? [];
    existing.push(doc);
    grouped.set(doc.kind, existing);
  }

  const result: DocumentGroup[] = [];

  // Add groups in defined order
  for (const kind of KIND_ORDER) {
    const docs = grouped.get(kind);
    if (docs && docs.length > 0) {
      result.push({
        kind,
        label: KIND_GROUP_LABELS[kind] ?? kind,
        documents: docs,
      });
      grouped.delete(kind);
    }
  }

  // Add any remaining kinds not in the predefined order
  for (const [kind, docs] of grouped) {
    if (docs.length > 0) {
      result.push({
        kind,
        label: KIND_GROUP_LABELS[kind] ?? kind,
        documents: docs,
      });
    }
  }

  return result;
}

interface DeleteConfirmDialogProps {
  documentTitle: string;
  onConfirm: () => void;
  onCancel: () => void;
}

function DeleteConfirmDialog({ documentTitle, onConfirm, onCancel }: DeleteConfirmDialogProps) {
  return (
    <Dialog title={`「${documentTitle}」を削除しますか？`} onClose={onCancel}>
      <p>元には戻せません。</p>
      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
        <button type="button" className="btn" onClick={onCancel}>
          やめる
        </button>
        <button type="button" className="btn btn-danger" onClick={onConfirm}>
          削除する
        </button>
      </div>
    </Dialog>
  );
}

interface DocumentListProps {
  documents: Document[];
  selectedDocumentId: string;
  onSelectDocument: (documentId: string) => void;
  onAddDocument?: (kind: DocumentKind) => void;
  onDeleteDocument?: (documentId: string) => void;
  onReorderDocument?: (documentId: string, direction: 'up' | 'down') => void;
}

export function DocumentList({
  documents,
  selectedDocumentId,
  onSelectDocument,
  onAddDocument,
  onDeleteDocument,
  onReorderDocument,
}: DocumentListProps) {
  const [showKindMenu, setShowKindMenu] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [hoveredDocId, setHoveredDocId] = useState<string | null>(null);

  const groups = useMemo(() => groupDocumentsByKind(documents), [documents]);

  const handleDeleteClick = useCallback((e: React.MouseEvent, doc: Document) => {
    e.stopPropagation();
    setDeleteTarget({ id: doc.id, title: doc.title });
  }, []);

  const handleDeleteConfirm = useCallback(() => {
    if (deleteTarget && onDeleteDocument) {
      onDeleteDocument(deleteTarget.id);
    }
    setDeleteTarget(null);
  }, [deleteTarget, onDeleteDocument]);

  const handleMoveUp = useCallback(
    (e: React.MouseEvent, docId: string) => {
      e.stopPropagation();
      onReorderDocument?.(docId, 'up');
    },
    [onReorderDocument]
  );

  const handleMoveDown = useCallback(
    (e: React.MouseEvent, docId: string) => {
      e.stopPropagation();
      onReorderDocument?.(docId, 'down');
    },
    [onReorderDocument]
  );

  return (
    <>
      <nav aria-label="設計書一覧">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '6px',
          }}
        >
          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: 700,
              color: 'var(--ink-3)',
              letterSpacing: '0.03em',
            }}
          >
            設計書
          </span>
          <span
            style={{
              fontSize: '0.7rem',
              color: 'var(--ink-2)',
              backgroundColor: 'var(--bg)',
              borderRadius: '9999px',
              padding: '1px 7px',
              fontWeight: 600,
            }}
          >
            {documents.length}
          </span>
        </div>

        <div style={{ display: 'grid', gap: '8px' }}>
          {groups.map((group) => {
            const groupColors = KIND_COLORS[group.kind] ?? KIND_COLORS['screen-spec'];

            return (
              <div key={group.kind}>
                {/* Group header */}
                <div
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    color: groupColors.color,
                    padding: '4px 6px 2px',
                    letterSpacing: '0.02em',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <span
                    style={{
                      width: '3px',
                      height: '12px',
                      backgroundColor: groupColors.color,
                      borderRadius: '2px',
                      flexShrink: 0,
                    }}
                  />
                  {group.label}
                  <span
                    style={{
                      fontSize: '0.62rem',
                      fontWeight: 500,
                      color: 'var(--ink-3)',
                    }}
                  >
                    ({group.documents.length})
                  </span>
                </div>

                {/* Document list within group */}
                <ul
                  style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '2px' }}
                >
                  {group.documents.map((doc, docIndex) => {
                    const isSelected = doc.id === selectedDocumentId;
                    const isHovered = hoveredDocId === doc.id;
                    const showActions = isHovered || isSelected;
                    const isFirst = docIndex === 0;
                    const isLast = docIndex === group.documents.length - 1;

                    return (
                      <li key={doc.id}>
                        <div
                          onMouseEnter={() => setHoveredDocId(doc.id)}
                          onMouseLeave={() => setHoveredDocId(null)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectDocument(doc.id)}
                            style={{
                              flex: 1,
                              textAlign: 'left',
                              border: isSelected
                                ? '2px solid var(--accent)'
                                : '1px solid transparent',
                              borderRadius: '6px',
                              padding: '7px 10px 7px 16px',
                              backgroundColor: isSelected ? 'var(--accent-soft)' : 'transparent',
                              cursor: 'pointer',
                              transition: 'all 0.15s ease',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                            }}
                          >
                            <span
                              style={{
                                fontWeight: isSelected ? 600 : 400,
                                fontSize: '0.8rem',
                                color: isSelected ? 'var(--accent)' : 'var(--ink-2)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {doc.title}
                            </span>
                          </button>

                          {/* Action buttons */}
                          {showActions && (onReorderDocument || onDeleteDocument) && (
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '2px',
                                opacity: showActions ? 1 : 0,
                                transition: 'opacity 0.15s ease',
                              }}
                            >
                              {/* Reorder buttons */}
                              {onReorderDocument && (
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => handleMoveUp(e, doc.id)}
                                    disabled={isFirst}
                                    title="上へ移動"
                                    aria-label="上へ移動"
                                    style={{
                                      width: '22px',
                                      height: '22px',
                                      padding: 0,
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      backgroundColor: 'transparent',
                                      border: 'none',
                                      borderRadius: '4px',
                                      cursor: isFirst ? 'not-allowed' : 'pointer',
                                      color: isFirst ? 'var(--line-strong)' : 'var(--ink-3)',
                                      fontSize: '0.75rem',
                                    }}
                                  >
                                    ▲
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => handleMoveDown(e, doc.id)}
                                    disabled={isLast}
                                    title="下へ移動"
                                    aria-label="下へ移動"
                                    style={{
                                      width: '22px',
                                      height: '22px',
                                      padding: 0,
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      backgroundColor: 'transparent',
                                      border: 'none',
                                      borderRadius: '4px',
                                      cursor: isLast ? 'not-allowed' : 'pointer',
                                      color: isLast ? 'var(--line-strong)' : 'var(--ink-3)',
                                      fontSize: '0.75rem',
                                    }}
                                  >
                                    ▼
                                  </button>
                                </>
                              )}

                              {/* Delete button */}
                              {onDeleteDocument && (
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteClick(e, doc)}
                                  title="削除"
                                  aria-label={`「${doc.title}」を削除`}
                                  style={{
                                    width: '22px',
                                    height: '22px',
                                    padding: 0,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    backgroundColor: 'transparent',
                                    border: 'none',
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                                    color: 'var(--issue)',
                                    fontSize: '0.75rem',
                                  }}
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>

        {/* Add Document Button */}
        {onAddDocument && (
          <div style={{ position: 'relative', marginTop: '8px' }}>
            <button
              type="button"
              onClick={() => setShowKindMenu((prev) => !prev)}
              style={{
                width: '100%',
                padding: '8px 10px',
                fontSize: '0.8rem',
                fontWeight: 500,
                color: 'var(--accent)',
                backgroundColor: 'transparent',
                border: '1px dashed var(--accent-line)',
                borderRadius: '6px',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              設計書を追加
            </button>

            {showKindMenu && (
              <div
                style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  marginTop: '4px',
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--line)',
                  borderRadius: '6px',
                  boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)',
                  zIndex: 10,
                  overflow: 'hidden',
                }}
              >
                {creatableKinds.map((item) => {
                  const kindColors = KIND_COLORS[item.kind] ?? KIND_COLORS['screen-spec'];
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => {
                        onAddDocument(item.kind);
                        setShowKindMenu(false);
                      }}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '10px 12px',
                        fontSize: '0.8rem',
                        color: 'var(--ink-2)',
                        backgroundColor: 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        borderBottom: '1px solid var(--bg)',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '0.6rem',
                          fontWeight: 600,
                          color: kindColors.color,
                          backgroundColor: kindColors.bg,
                          borderRadius: '3px',
                          padding: '1px 5px',
                          lineHeight: '1.6',
                        }}
                      >
                        {KIND_LABELS[item.kind]}
                      </span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </nav>

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <DeleteConfirmDialog
          documentTitle={deleteTarget.title}
          onConfirm={handleDeleteConfirm}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </>
  );
}

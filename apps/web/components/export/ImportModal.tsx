'use client';

import { useState, useCallback, useRef } from 'react';
import { Dialog } from '../common/Dialog';
import type { DocumentEditorState } from '../../lib/document-editor/create-document-state';
import {
  importProjectFromJson,
  importDocumentFromJson,
  validateImportData,
  readFileAsText,
} from '../../lib/export';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Adds the documents to the open project. */
  onImport: (documentStates: DocumentEditorState[]) => void;
}

type ImportTarget = 'project' | 'document';

interface ImportPreview {
  type: ImportTarget;
  projectTitle?: string;
  documentCount?: number;
  documentTitle?: string;
  documentKind?: string;
}

export function ImportModal({ isOpen, onClose, onImport }: ImportModalProps) {
  const [target, setTarget] = useState<ImportTarget>('project');
  const [file, setFile] = useState<File | null>(null);
  const [fileContent, setFileContent] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetState = useCallback(() => {
    setFile(null);
    setFileContent(null);
    setPreview(null);
    setError(null);
    setValidationErrors([]);
  }, []);

  const handleFileSelect = useCallback(
    async (selectedFile: File) => {
      resetState();
      setFile(selectedFile);

      try {
        const content = await readFileAsText(selectedFile);
        setFileContent(content);

        // Validate and preview
        const parsed = JSON.parse(content);
        const validation = validateImportData(parsed);

        if (!validation.valid) {
          setError('ファイル形式が正しくありません');
          setValidationErrors(validation.errors);
          return;
        }

        // Determine type and create preview
        if ('project' in parsed) {
          setTarget('project');
          setPreview({
            type: 'project',
            projectTitle: parsed.project?.title,
            documentCount: parsed.project?.documents?.length ?? 0,
          });
        } else if ('document' in parsed) {
          setTarget('document');
          setPreview({
            type: 'document',
            documentTitle: parsed.document?.title,
            documentKind: parsed.document?.kind,
          });
        }
      } catch (err) {
        setError(
          `ファイルの読み込みに失敗しました: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    },
    [resetState]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile && droppedFile.name.endsWith('.json')) {
        handleFileSelect(droppedFile);
      } else {
        setError('JSON ファイルのみインポートできます');
      }
    },
    [handleFileSelect]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
  }, []);

  const handleImport = useCallback(() => {
    if (!fileContent) return;

    setIsImporting(true);
    setError(null);

    try {
      if (target === 'project') {
        const result = importProjectFromJson(fileContent);
        if (!result.success) {
          setError(result.error);
          if (result.details) {
            setValidationErrors(result.details);
          }
          return;
        }
        onImport(result.data.documentStates);
      } else {
        const result = importDocumentFromJson(fileContent);
        if (!result.success) {
          setError(result.error);
          if (result.details) {
            setValidationErrors(result.details);
          }
          return;
        }
        onImport([result.data]);
      }

      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsImporting(false);
    }
  }, [target, fileContent, onImport, onClose]);

  const handleClose = useCallback(() => {
    resetState();
    onClose();
  }, [resetState, onClose]);

  if (!isOpen) return null;

  return (
    <Dialog title="インポート" onClose={handleClose}>
      {/* File Drop Zone */}
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        aria-label="取り込むファイルを選ぶ"
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          fileInputRef.current?.click();
        }}
        style={{
          border: '2px dashed var(--line)',
          borderRadius: '8px',
          padding: '32px',
          textAlign: 'center',
          cursor: 'pointer',
          backgroundColor: file ? 'var(--go-soft)' : 'var(--surface-2)',
          marginBottom: '16px',
          transition: 'all 0.15s',
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          style={{ display: 'none' }}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            const selectedFile = e.target.files?.[0];
            if (selectedFile) {
              handleFileSelect(selectedFile);
            }
          }}
        />
        {file ? (
          <>
            <div
              style={{
                width: '48px',
                height: '48px',
                backgroundColor: 'var(--go)',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 12px',
              }}
            >
              <span style={{ color: 'var(--on-accent)', fontSize: '1.5rem' }}>✓</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 500, color: 'var(--ink)' }}>
              {file.name}
            </p>
            <p style={{ margin: '4px 0 0', fontSize: '0.75rem', color: 'var(--ink-3)' }}>
              クリックして別のファイルを選択
            </p>
          </>
        ) : (
          <>
            <div
              style={{
                width: '48px',
                height: '48px',
                backgroundColor: 'var(--line)',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 12px',
              }}
            >
              <span style={{ fontSize: '1.5rem' }}>📁</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 500, color: 'var(--ink-2)' }}>
              クリックまたはドラッグ&ドロップ
            </p>
            <p style={{ margin: '4px 0 0', fontSize: '0.75rem', color: 'var(--ink-3)' }}>
              JSON ファイル (.json)
            </p>
          </>
        )}
      </div>

      {/* Preview */}
      {preview && (
        <div
          style={{
            padding: '12px',
            backgroundColor: 'var(--go-soft)',
            border: '1px solid var(--go-line)',
            borderRadius: '8px',
            marginBottom: '16px',
          }}
        >
          <h3
            style={{
              margin: '0 0 8px',
              fontSize: '0.875rem',
              fontWeight: 600,
              color: 'var(--go)',
            }}
          >
            インポート内容
          </h3>
          {preview.type === 'project' ? (
            <div style={{ fontSize: '0.8rem', color: 'var(--go)' }}>
              <p style={{ margin: '0 0 4px' }}>
                <strong>種別:</strong> プロジェクト
              </p>
              <p style={{ margin: '0 0 4px' }}>
                <strong>タイトル:</strong> {preview.projectTitle ?? '(不明)'}
              </p>
              <p style={{ margin: 0 }}>
                <strong>設計書数:</strong> {preview.documentCount}
              </p>
            </div>
          ) : (
            <div style={{ fontSize: '0.8rem', color: 'var(--go)' }}>
              <p style={{ margin: '0 0 4px' }}>
                <strong>種別:</strong> 設計書（1件）
              </p>
              <p style={{ margin: '0 0 4px' }}>
                <strong>タイトル:</strong> {preview.documentTitle ?? '(不明)'}
              </p>
              <p style={{ margin: 0 }}>
                <strong>タイプ:</strong> {preview.documentKind ?? '(不明)'}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Error */}
      {error && (
        <div
          style={{
            padding: '12px',
            backgroundColor: 'var(--issue-soft)',
            border: '1px solid var(--issue-line)',
            borderRadius: '8px',
            marginBottom: '16px',
          }}
        >
          <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--issue)', fontWeight: 500 }}>
            {error}
          </p>
          {validationErrors.length > 0 && (
            <ul
              style={{
                margin: '8px 0 0',
                paddingLeft: '20px',
                fontSize: '0.75rem',
                color: 'var(--issue)',
              }}
            >
              {validationErrors.map((err, index) => (
                <li key={index}>{err}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Warning */}
      {preview && (
        <div
          style={{
            padding: '12px',
            backgroundColor: 'var(--caution-soft)',
            border: '1px solid var(--caution-line)',
            borderRadius: '8px',
            marginBottom: '16px',
          }}
        >
          <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--caution)' }}>
            {preview.type === 'project'
              ? 'プロジェクト内のすべての設計書が、現在のプロジェクトに追加されます。'
              : '設計書は現在のプロジェクトに追加されます。'}
          </p>
        </div>
      )}

      {/* Actions */}
      <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
        <button
          type="button"
          onClick={handleClose}
          style={{
            padding: '8px 16px',
            fontSize: '0.875rem',
            fontWeight: 500,
            color: 'var(--ink-2)',
            backgroundColor: 'var(--bg)',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
          }}
        >
          キャンセル
        </button>
        <button
          type="button"
          onClick={handleImport}
          disabled={isImporting || !preview || !!error}
          style={{
            padding: '8px 16px',
            fontSize: '0.875rem',
            fontWeight: 500,
            color: 'var(--on-accent)',
            backgroundColor: isImporting || !preview || !!error ? 'var(--ink-3)' : 'var(--accent)',
            border: 'none',
            borderRadius: '6px',
            cursor: isImporting || !preview || !!error ? 'not-allowed' : 'pointer',
          }}
        >
          {isImporting ? 'インポート中...' : 'インポート'}
        </button>
      </div>
    </Dialog>
  );
}

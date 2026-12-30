'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Document, DocumentKind } from '@specforge/document-schema';
import {
  applyFix,
  compileSpec,
  waiveHole,
  type Fix,
  type Hole,
  type Row,
  type SourceRef,
} from '@specforge/spec-runtime';

import type { ProjectStore } from '../hooks/project-store';
import { createDocumentState, type FieldValue } from '../lib/document-editor/create-document-state';
import { creatableKinds } from '../lib/document-editor/create-document';
import { validateDocument } from '../lib/document-editor/validate-document';
import { toRuntimeDocuments } from '../lib/runtime/to-runtime';
import {
  validateDesignQuality,
  validateProjectQuality,
} from '../lib/validation/validate-design-quality';
import type { ValidationItem } from '../types/validation';
import { enrichValidation, convertDesignIssues } from '../utils/enrichValidation';

import { SectionForm } from './section-form';
import { SectionList } from './section-list';
import { DocumentList } from './document-list';
import { RightPanel } from './right-panel';
import { DocumentPreview } from './document-preview';
import { ProjectHealthDashboard } from './health/ProjectHealthDashboard';
import { ExportModal, ImportModal } from './export';
import { EditableTitle } from './common/EditableTitle';
import { RouteMap } from './run/RouteMap';
import { RunView } from './run/RunView';
import { WorkspaceHeader, type View } from './workspace-header';
import styles from './workspace.module.css';

function ensureUniqueDocumentTitle(
  documentId: string,
  requestedTitle: string,
  documents: Document[]
): string {
  const used = new Set(documents.filter((doc) => doc.id !== documentId).map((doc) => doc.title));
  if (!used.has(requestedTitle)) return requestedTitle;

  let suffix = 2;
  while (used.has(`${requestedTitle} ${suffix}`)) {
    suffix += 1;
  }
  return `${requestedTitle} ${suffix}`;
}

interface DocumentEditorProps {
  store: ProjectStore;
  initialView?: View;
  /** Shown at the right end of the header, such as the account menu. */
  headerEnd?: React.ReactNode;
}

export function DocumentEditor({ store, initialView = 'edit', headerEnd }: DocumentEditorProps) {
  const { project, documentStates, setFieldValue } = store;
  const [view, setView] = useState<View>(initialView);
  const [selectedDocumentId, setSelectedDocumentId] = useState(project.documents[0]?.id ?? '');
  const [selectedSectionIdByDocument, setSelectedSectionIdByDocument] = useState<
    Record<string, string>
  >({});
  const [focusFieldId, setFocusFieldId] = useState<string | null>(null);
  const [centerMode, setCenterMode] = useState<'edit' | 'preview'>('edit');
  const [showExportModal, setShowExportModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [selectedPathId, setSelectedPathId] = useState<string>();
  const fieldRefs = useRef<Record<string, HTMLElement | null>>({});

  const documentById = useMemo(
    () => Object.fromEntries(project.documents.map((document) => [document.id, document])),
    [project.documents]
  );
  // The selected document may have been deleted; fall back to the first one.
  const currentDocument: Document | undefined =
    documentById[selectedDocumentId] ?? project.documents[0];
  const currentDocumentState = useMemo(
    () =>
      currentDocument
        ? (documentStates[currentDocument.id] ?? createDocumentState(currentDocument))
        : undefined,
    [currentDocument, documentStates]
  );
  const selectedSectionId = currentDocument
    ? (selectedSectionIdByDocument[currentDocument.id] ?? currentDocument.sections[0]?.id ?? '')
    : '';

  const model = useMemo(
    () => compileSpec(toRuntimeDocuments(project, documentStates)),
    [project, documentStates]
  );

  // Open a document as soon as it has been added
  const documentCount = useRef(project.documents.length);
  useEffect(() => {
    const latest = project.documents.at(-1);
    if (latest && project.documents.length > documentCount.current) {
      setSelectedDocumentId(latest.id);
      setView('edit');
    }
    documentCount.current = project.documents.length;
  }, [project.documents]);

  const validation = useMemo(
    () =>
      currentDocumentState
        ? validateDocument(currentDocumentState)
        : { errors: [], warnings: [], missingRequiredBySection: {} },
    [currentDocumentState]
  );
  const designQuality = useMemo(
    () =>
      currentDocumentState
        ? validateDesignQuality(currentDocumentState, project)
        : { issues: [], issueCountBySection: {} },
    [currentDocumentState, project]
  );
  const projectQuality = useMemo(
    () => validateProjectQuality(project, documentStates),
    [project, documentStates]
  );

  const validationItems = useMemo(() => {
    if (!currentDocument) return [];
    const nonTableWarnings = validation.warnings.filter(
      (w) => !w.id.includes(':table-empty') && !w.id.includes(':row')
    );
    const basicItems = enrichValidation(nonTableWarnings).map((item) => ({
      ...item,
      documentId: currentDocument.id,
    }));
    const designItems = convertDesignIssues(designQuality.issues);
    return [...basicItems, ...designItems];
  }, [validation.warnings, designQuality.issues, currentDocument]);

  // All-document validation items for the panel (enables cross-document navigation)
  const allValidationItems = useMemo(() => {
    const items: ValidationItem[] = [];

    for (const doc of project.documents) {
      const state = documentStates[doc.id];
      if (!state) continue;

      // Basic required-field validation
      const docValidation = validateDocument(state);
      const nonTableWarnings = docValidation.warnings.filter(
        (w) => !w.id.includes(':table-empty') && !w.id.includes(':row')
      );
      const basicItems = enrichValidation(nonTableWarnings).map((item) => ({
        ...item,
        documentId: doc.id,
        documentTitle: doc.title,
      }));
      items.push(...basicItems);
    }

    // Project-level design quality issues (already cover all documents)
    const designItems = convertDesignIssues(projectQuality.issues).map((item) => ({
      ...item,
      documentTitle: documentById[item.documentId ?? '']?.title ?? '',
    }));
    items.push(...designItems);

    return items;
  }, [project.documents, documentStates, projectQuality.issues, documentById]);

  const errorFieldIds = useMemo(() => {
    const ids = new Set<string>();
    for (const item of validationItems) {
      if (item.severity === 'error') {
        ids.add(item.fieldId);
      }
    }
    return ids;
  }, [validationItems]);

  const cellErrors = useMemo(() => {
    const keys = new Set<string>();
    for (const issue of designQuality.issues) {
      if (issue.severity === 'error' && issue.rowIndex !== undefined && issue.columnKey) {
        keys.add(`${issue.fieldId}:row${issue.rowIndex}:${issue.columnKey}`);
      }
    }
    return keys;
  }, [designQuality.issues]);

  const cellWarnings = useMemo(() => {
    const keys = new Set<string>();
    for (const issue of designQuality.issues) {
      if (issue.severity === 'warning' && issue.rowIndex !== undefined && issue.columnKey) {
        keys.add(`${issue.fieldId}:row${issue.rowIndex}:${issue.columnKey}`);
      }
    }
    return keys;
  }, [designQuality.issues]);

  const selectedSection = currentDocument
    ? (currentDocument.sections.find((section) => section.id === selectedSectionId) ??
      currentDocument.sections[0])
    : undefined;

  const handleReorderDocument = useCallback(
    (documentId: string, direction: 'up' | 'down') => {
      // The list groups documents by kind, so swap with the neighbour of the same kind
      const ids = project.documents.map((document) => document.id);
      const kind = documentById[documentId]?.kind;
      const group = project.documents.filter((document) => document.kind === kind);
      const position = group.findIndex((document) => document.id === documentId);
      const neighbour = group[position + (direction === 'up' ? -1 : 1)];
      if (!neighbour) return;
      const [from, to] = [ids.indexOf(documentId), ids.indexOf(neighbour.id)];
      [ids[from], ids[to]] = [ids[to]!, ids[from]!];
      void store.reorderDocuments(ids);
    },
    [project.documents, documentById, store]
  );

  const handleNavigateToField = useCallback(
    (documentId: string, sectionId: string, fieldId: string, _rowIndex?: number) => {
      const isCrossDocument = documentId !== currentDocument?.id;
      if (isCrossDocument) {
        setSelectedDocumentId(documentId);
      }
      if (sectionId !== selectedSectionId || isCrossDocument) {
        setSelectedSectionIdByDocument((prev) => ({
          ...prev,
          [documentId]: sectionId,
        }));
      }
      // Use longer delay for cross-document navigation to allow re-render
      setTimeout(
        () => {
          setFocusFieldId(fieldId);
        },
        isCrossDocument ? 150 : 50
      );
    },
    [selectedSectionId, currentDocument?.id]
  );

  const handleFocusHandled = useCallback(() => {
    setFocusFieldId(null);
  }, []);

  const handleNavigateToReference = useCallback(
    (documentId: string, sectionId?: string, fieldId?: string) => {
      // Navigate directly to the referenced document
      const targetDoc = project.documents.find((doc) => doc.id === documentId);
      if (!targetDoc) return;

      const targetSectionId = sectionId || targetDoc.sections[0]?.id || '';
      handleNavigateToField(documentId, targetSectionId, fieldId ?? '');
    },
    [project.documents, handleNavigateToField]
  );

  const handleOpenSource = useCallback(
    (source: SourceRef) => {
      setView('edit');
      setCenterMode('edit');
      handleNavigateToField(source.documentId, source.sectionId, source.fieldId, source.rowIndex);
    },
    [handleNavigateToField]
  );

  const rowsOf = useCallback(
    (documentId: string, fieldId: string): Row[] => {
      const value = documentStates[documentId]?.fieldValues[fieldId];
      return Array.isArray(value) ? value : [];
    },
    [documentStates]
  );

  /** Write an answer into the documents. Returns a function that takes it back. */
  const handleAnswer = useCallback(
    (fix: Fix, answers: Record<string, string>) => {
      const before = rowsOf(fix.documentId, fix.fieldId);
      setFieldValue(fix.documentId, fix.fieldId, applyFix(before, fix, answers) as FieldValue);
      return () => setFieldValue(fix.documentId, fix.fieldId, before as FieldValue);
    },
    [rowsOf, setFieldValue]
  );

  const handleWaive = useCallback(
    (screenId: string, hole: Hole, reason: string) => {
      const field = documentById[screenId]?.sections
        .find((section) => section.key === 'decisions')
        ?.fields.find((item) => item.key === 'decisions');
      if (!field) return undefined;
      const before = rowsOf(screenId, field.id);
      setFieldValue(screenId, field.id, waiveHole(before, hole, reason) as FieldValue);
      return () => setFieldValue(screenId, field.id, before as FieldValue);
    },
    [documentById, rowsOf, setFieldValue]
  );

  const handleRunPath = useCallback((pathId: string) => {
    setSelectedPathId(pathId);
    setView('run');
  }, []);

  const renderEditor = () => {
    if (!currentDocument || !currentDocumentState) {
      return <EmptyProject onAdd={(kind) => void store.addDocument(kind)} />;
    }
    return (
      <div className={styles.editor}>
        <aside className={styles.pane} aria-label="設計書の一覧">
          <DocumentList
            documents={project.documents}
            selectedDocumentId={currentDocument.id}
            onSelectDocument={setSelectedDocumentId}
            onAddDocument={(kind) => void store.addDocument(kind)}
            onDeleteDocument={
              project.documents.length > 1 ? (id) => void store.deleteDocument(id) : undefined
            }
            onReorderDocument={handleReorderDocument}
          />
        </aside>

        <section key={`center:${currentDocument.id}`} className={styles.pane}>
          <div className={styles.documentHead}>
            <EditableTitle
              as="h2"
              label="設計書のタイトル"
              value={currentDocument.title}
              onChange={(title) =>
                void store.renameDocument(
                  currentDocument.id,
                  ensureUniqueDocumentTitle(currentDocument.id, title, project.documents)
                )
              }
            />
            <div className={styles.segments} role="group" aria-label="表示の切り替え">
              {(['edit', 'preview'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={centerMode === mode}
                  onClick={() => setCenterMode(mode)}
                >
                  {mode === 'edit' ? '編集' : 'プレビュー'}
                </button>
              ))}
            </div>
          </div>

          {centerMode === 'edit' ? (
            <div className={styles.documentBody}>
              <SectionList
                sections={currentDocument.sections}
                selectedSectionId={selectedSectionId}
                missingRequiredBySection={validation.missingRequiredBySection}
                issueCountBySection={designQuality.issueCountBySection}
                fieldValues={currentDocumentState.fieldValues}
                onSelectSection={(sectionId) =>
                  setSelectedSectionIdByDocument((prev) => ({
                    ...prev,
                    [currentDocument.id]: sectionId,
                  }))
                }
              />
              {selectedSection && (
                <SectionForm
                  section={selectedSection}
                  fieldValues={currentDocumentState.fieldValues}
                  errorFieldIds={errorFieldIds}
                  cellErrors={cellErrors}
                  cellWarnings={cellWarnings}
                  focusFieldId={focusFieldId}
                  fieldRefs={fieldRefs}
                  onValueChange={(fieldId, value) =>
                    setFieldValue(currentDocument.id, fieldId, value)
                  }
                  onFocusHandled={handleFocusHandled}
                  project={project}
                  documentStates={documentStates}
                  onNavigateToReference={handleNavigateToReference}
                />
              )}
            </div>
          ) : (
            <DocumentPreview document={currentDocument} state={currentDocumentState} />
          )}
        </section>

        <RightPanel
          key={`right:${currentDocument.id}`}
          document={currentDocument}
          state={currentDocumentState}
          validationItems={validationItems}
          allValidationItems={allValidationItems}
          project={project}
          documentStates={documentStates}
          onNavigateToField={handleNavigateToField}
        />
      </div>
    );
  };

  return (
    <div className={styles.workspace}>
      <WorkspaceHeader
        title={project.title}
        onRename={(title) => void store.renameProject(title)}
        view={view}
        onViewChange={setView}
        blocked={model.coverage.blocked}
        isSaving={store.isSaving}
        onImport={() => setShowImportModal(true)}
        onExport={() => setShowExportModal(true)}
        end={headerEnd}
      />

      <main className={styles.main}>
        {view === 'edit' && renderEditor()}
        {view === 'run' && (
          <RunView
            model={model}
            pathId={selectedPathId}
            onSelectPath={setSelectedPathId}
            onAnswer={handleAnswer}
            onWaive={handleWaive}
            onOpenSource={handleOpenSource}
            onOpenEditor={() => setView('edit')}
            onOpenMap={() => setView('map')}
          />
        )}
        {view === 'map' && (
          <RouteMap
            model={model}
            projectTitle={project.title}
            onRunPath={handleRunPath}
            onOpenEditor={() => setView('edit')}
          />
        )}
        {view === 'health' && (
          <ProjectHealthDashboard
            project={project}
            documentStates={documentStates}
            projectValidation={projectQuality}
            allValidationItems={allValidationItems}
            onNavigateToDocument={(documentId, sectionId, fieldId) =>
              handleOpenSource({ documentId, sectionId, fieldId })
            }
          />
        )}
      </main>

      <ExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        project={project}
        documentStates={documentStates}
        currentDocumentId={currentDocument?.id ?? ''}
      />
      <ImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onImport={(states) => void store.importDocuments(states)}
      />
    </div>
  );
}

function EmptyProject({ onAdd }: { onAdd: (kind: DocumentKind) => void }) {
  return (
    <div className={styles.empty}>
      <h2>最初の設計書を追加してください</h2>
      <p>画面仕様書とAPI仕様書がそろうと、試運転できるようになります。</p>
      <div>
        {creatableKinds.map(({ kind, label }) => (
          <button key={kind} type="button" className="btn" onClick={() => onAdd(kind)}>
            {label}を追加
          </button>
        ))}
      </div>
    </div>
  );
}

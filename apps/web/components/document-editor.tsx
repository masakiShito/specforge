'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Document, DocumentKind } from '@specforge/document-schema';
import {
  applyFix,
  compileSpec,
  documentFromFix,
  openQuestions,
  waiveHole,
  type Fix,
  type Hole,
  type Row,
  type SourceRef,
} from '@specforge/spec-runtime';

import type { ProjectStore } from '../hooks/project-store';
import { createDocumentState, type FieldValue } from '../lib/document-editor/create-document-state';
import { createFilledDocument, creatableKinds } from '../lib/document-editor/create-document';
import { validateDocument } from '../lib/document-editor/validate-document';
import { toRuntimeDocuments } from '../lib/runtime/to-runtime';
import { fromDraft, newDraft, toDraft, type UseCaseDraft } from '../lib/use-case/draft';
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
import { HomeView } from './home/HomeView';
import { RouteMap } from './run/RouteMap';
import { RunView } from './run/RunView';
import { UseCaseForm } from './use-case/UseCaseForm';
import { UseCaseList } from './use-case/UseCaseList';
import { UseCaseRun } from './use-case/UseCaseRun';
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

const NEW_USE_CASE = 'new';

interface DocumentEditorProps {
  store: ProjectStore;
  /** Shown at the right end of the header, such as the account menu. */
  headerEnd?: React.ReactNode;
}

export function DocumentEditor({ store, headerEnd }: DocumentEditorProps) {
  const { project, documentStates, setFieldValue, importDocuments, deleteDocument } = store;
  const [view, setView] = useState<View>('home');
  const [selectedDocumentId, setSelectedDocumentId] = useState(project.documents[0]?.id ?? '');
  const [selectedSectionIdByDocument, setSelectedSectionIdByDocument] = useState<
    Record<string, string>
  >({});
  const [focusFieldId, setFocusFieldId] = useState<string | null>(null);
  const [centerMode, setCenterMode] = useState<'edit' | 'preview'>('edit');
  const [showExportModal, setShowExportModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [selectedPathId, setSelectedPathId] = useState<string>();
  /** The use case being tried in the run view. Without one, single operations are run. */
  const [runUseCaseId, setRunUseCaseId] = useState<string>();
  /** The use case open in the form, or "new". */
  const [editedUseCaseId, setEditedUseCaseId] = useState<string>();
  const fieldRefs = useRef<Record<string, HTMLElement | null>>({});

  const documentById = useMemo(
    () => Object.fromEntries(project.documents.map((document) => [document.id, document])),
    [project.documents]
  );
  // Use cases are written and checked in a view of their own.
  const designProject = useMemo(
    () => ({
      ...project,
      documents: project.documents.filter((document) => document.kind !== 'use-case'),
    }),
    [project]
  );
  // The selected document may have been deleted; fall back to the first one.
  const currentDocument: Document | undefined =
    designProject.documents.find((document) => document.id === selectedDocumentId) ??
    designProject.documents[0];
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

  // Open a document as soon as it has been added, unless a run added it
  const { documents: designDocuments } = designProject;
  const documentCount = useRef(designDocuments.length);
  const opensAdded = useRef(true);
  useEffect(() => {
    const latest = designDocuments.at(-1);
    if (latest && designDocuments.length > documentCount.current && opensAdded.current) {
      setSelectedDocumentId(latest.id);
      setView('edit');
    }
    documentCount.current = designDocuments.length;
  }, [designDocuments]);
  const addDocument = (kind: DocumentKind) => {
    opensAdded.current = true;
    void store.addDocument(kind);
  };

  const questionCount = useMemo(() => openQuestions(model).length, [model]);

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
    () => validateProjectQuality(designProject, documentStates),
    [designProject, documentStates]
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

    for (const doc of designProject.documents) {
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
  }, [designProject.documents, documentStates, projectQuality.issues, documentById]);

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
      if (documentById[source.documentId]?.kind === 'use-case') {
        setEditedUseCaseId(source.documentId);
        setView('cases');
        return;
      }
      setView('edit');
      setCenterMode('edit');
      handleNavigateToField(source.documentId, source.sectionId, source.fieldId, source.rowIndex);
    },
    [documentById, handleNavigateToField]
  );

  // Read through a ref: adding a document takes time, and rows may change meanwhile.
  const latestStates = useRef(documentStates);
  useEffect(() => {
    latestStates.current = documentStates;
  }, [documentStates]);
  const rowsOf = useCallback((documentId: string, fieldId: string): Row[] => {
    const value = latestStates.current[documentId]?.fieldValues[fieldId];
    return Array.isArray(value) ? value : [];
  }, []);

  /** Write an answer into the documents. Returns a function that takes it back. */
  const handleAnswer = useCallback(
    (fix: Fix, answers: Record<string, string>) => {
      const write = (createdId?: string) => {
        if (!fix.write) return () => {};
        const before = rowsOf(fix.documentId, fix.fieldId);
        const after = applyFix(before, fix, answers, createdId);
        setFieldValue(fix.documentId, fix.fieldId, after as FieldValue);
        return () => setFieldValue(fix.documentId, fix.fieldId, before as FieldValue);
      };
      if (!fix.creates) return write();

      const { kind, title, values } = documentFromFix(fix.creates, answers);
      opensAdded.current = false;
      const adding = importDocuments([
        createFilledDocument(kind, project.documents, title, values),
      ]).then(([id]) => (id ? { id, takeBack: write(id) } : undefined));
      return () =>
        void adding.then((added) => {
          if (!added) return;
          added.takeBack();
          void deleteDocument(added.id);
        });
    },
    [project.documents, rowsOf, setFieldValue, importDocuments, deleteDocument]
  );

  const handleSaveUseCase = (draft: UseCaseDraft) => {
    const values = fromDraft(draft, model.screens);
    const existing = documentById[editedUseCaseId ?? ''];
    const goal = draft.goal.trim();
    if (existing) {
      for (const [key, value] of Object.entries(values)) {
        setFieldValue(existing.id, `${existing.id}/${key}`, value);
      }
      if (goal !== existing.title) {
        void store.renameDocument(
          existing.id,
          ensureUniqueDocumentTitle(existing.id, goal, project.documents)
        );
      }
    } else {
      void importDocuments([createFilledDocument('use-case', project.documents, goal, values)]);
    }
    setEditedUseCaseId(undefined);
  };

  const handleWaive = useCallback(
    (documentId: string, hole: Hole, reason: string) => {
      const field = documentById[documentId]?.sections
        .find((section) => section.key === 'decisions')
        ?.fields.find((item) => item.key === 'decisions');
      if (!field) return undefined;
      const before = rowsOf(documentId, field.id);
      setFieldValue(documentId, field.id, waiveHole(before, hole, reason) as FieldValue);
      return () => setFieldValue(documentId, field.id, before as FieldValue);
    },
    [documentById, rowsOf, setFieldValue]
  );

  const handleRunPath = useCallback((pathId: string) => {
    setSelectedPathId(pathId);
    setRunUseCaseId(undefined);
    setView('run');
  }, []);

  const handleRunUseCase = useCallback((useCaseId: string) => {
    setRunUseCaseId(useCaseId);
    setView('run');
  }, []);

  const handleOpenUseCases = useCallback(() => {
    setEditedUseCaseId(undefined);
    setView('cases');
  }, []);

  const renderUseCases = () => {
    const edited = editedUseCaseId ? documentStates[editedUseCaseId] : undefined;
    if (edited || editedUseCaseId === NEW_USE_CASE) {
      return (
        <UseCaseForm
          key={editedUseCaseId}
          initial={edited ? toDraft(project, edited) : newDraft()}
          screens={model.screens}
          entities={model.entities}
          onSave={handleSaveUseCase}
          onCancel={() => setEditedUseCaseId(undefined)}
          onDelete={
            edited
              ? () => {
                  setEditedUseCaseId(undefined);
                  void deleteDocument(edited.document.id);
                }
              : undefined
          }
        />
      );
    }
    return (
      <UseCaseList
        useCases={model.useCases}
        onAdd={() => setEditedUseCaseId(NEW_USE_CASE)}
        onEdit={setEditedUseCaseId}
        onRun={handleRunUseCase}
      />
    );
  };

  const runUseCase = model.useCases.find((item) => item.id === runUseCaseId);

  const renderEditor = () => {
    if (!currentDocument || !currentDocumentState) {
      return <EmptyProject onAdd={addDocument} />;
    }
    return (
      <div className={styles.editor}>
        <aside className={styles.pane} aria-label="設計書の一覧">
          <DocumentList
            documents={designProject.documents}
            selectedDocumentId={currentDocument.id}
            onSelectDocument={setSelectedDocumentId}
            onAddDocument={addDocument}
            onDeleteDocument={
              designProject.documents.length > 1 ? (id) => void store.deleteDocument(id) : undefined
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
          project={designProject}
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
        questionCount={questionCount}
        isSaving={store.isSaving}
        onImport={() => setShowImportModal(true)}
        onExport={() => setShowExportModal(true)}
        end={headerEnd}
      />

      <main className={styles.main}>
        {view === 'home' && (
          <HomeView
            model={model}
            documentCount={designDocuments.length}
            onAnswer={handleAnswer}
            onWaive={handleWaive}
            onOpenSource={handleOpenSource}
            onRunPath={handleRunPath}
            onRunUseCase={handleRunUseCase}
            onOpenEditor={() => setView('edit')}
            onOpenUseCases={handleOpenUseCases}
            onOpenMap={() => setView('map')}
          />
        )}
        {view === 'edit' && renderEditor()}
        {view === 'cases' && renderUseCases()}
        {view === 'run' && runUseCase && (
          <UseCaseRun
            key={runUseCase.id}
            useCase={runUseCase}
            screens={model.screens}
            onAnswer={handleAnswer}
            onWaive={handleWaive}
            onOpenSource={handleOpenSource}
            onEdit={() => {
              setEditedUseCaseId(runUseCase.id);
              setView('cases');
            }}
            onOpenList={handleOpenUseCases}
            onLeave={() => setRunUseCaseId(undefined)}
          />
        )}
        {view === 'run' && !runUseCase && (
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
            project={designProject}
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
        onImport={(states) => {
          opensAdded.current = true;
          void importDocuments(states);
        }}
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

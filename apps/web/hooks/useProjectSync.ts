'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { DocumentKind, Project } from '@specforge/document-schema';

import type { DocumentEditorState, FieldValue } from '../lib/document-editor/create-document-state';
import { createDocumentState } from '../lib/document-editor/create-document-state';
import { updateFieldValue } from '../lib/document-editor/update-field-value';
import { adoptDocuments } from '../lib/document-editor/adopt-documents';
import { changedContent, stateToContent } from '../lib/document-editor/content';
import { createDocument } from '../lib/document-editor/create-document';
import {
  getProject,
  updateProject as apiUpdateProject,
  createDocument as apiCreateDocument,
  updateDocument as apiUpdateDocument,
  updateDocumentContent as apiUpdateDocumentContent,
  deleteDocument as apiDeleteDocument,
  setDocumentOrder as apiSetDocumentOrder,
  apiDocumentToDocument,
  apiProjectToFullState,
  ApiError,
} from '../lib/api';

// =============================================================================
// Types
// =============================================================================

interface UseProjectSyncOptions {
  projectId: string;
}

interface UseProjectSyncReturn {
  project: Project | null;
  documentStates: Record<string, DocumentEditorState>;
  isLoading: boolean;
  isSaving: boolean;
  error: string | null;
  setProject: React.Dispatch<React.SetStateAction<Project | null>>;
  setDocumentStates: React.Dispatch<React.SetStateAction<Record<string, DocumentEditorState>>>;
  clearError: () => void;
  handleFieldValueChangeWithSync: (documentId: string, fieldId: string, value: FieldValue) => void;
  handleAddDocumentWithSync: (kind: DocumentKind) => Promise<void>;
  handleDeleteDocumentWithSync: (documentId: string) => Promise<void>;
  handleDocumentTitleChangeWithSync: (documentId: string, title: string) => Promise<void>;
  handleProjectTitleChangeWithSync: (title: string) => Promise<void>;
  handleImportDocumentsWithSync: (states: DocumentEditorState[]) => Promise<string[]>;
  handleReorderDocumentsWithSync: (documentIds: string[]) => Promise<void>;
}

// Debounce delay for field value changes (ms)
const DEBOUNCE_DELAY = 2000;

// How long to wait before saving again after the server could not be reached (ms)
const RETRY_DELAY = 10000;

// =============================================================================
// Hook Implementation
// =============================================================================

export function useProjectSync({ projectId }: UseProjectSyncOptions): UseProjectSyncReturn {
  const [project, setProject] = useState<Project | null>(null);
  const [documentStates, setDocumentStates] = useState<Record<string, DocumentEditorState>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [savingCount, setSavingCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Counts edits and the starts and ends of requests, to tell whether anything happened meanwhile
  const activity = useRef(0);
  const savesInFlight = useRef(0);
  const setIsSaving = useCallback((isStarting: boolean) => {
    activity.current += 1;
    savesInFlight.current += isStarting ? 1 : -1;
    setSavingCount(savesInFlight.current);
  }, []);

  // Refs for debouncing
  const debounceTimers = useRef<Record<string, NodeJS.Timeout>>({});
  /** Fields changed since the last save, by document. */
  const pendingUpdates = useRef<Map<string, Set<string>>>(new Map());
  const saveQueue = useRef<Record<string, Promise<void>>>({});
  const projectRef = useRef<Project | null>(project);
  const documentStatesRef = useRef<Record<string, DocumentEditorState>>(documentStates);

  useEffect(() => {
    projectRef.current = project;
  }, [project]);

  useEffect(() => {
    documentStatesRef.current = documentStates;
  }, [documentStates]);

  // Clear error
  const clearError = useCallback(() => setError(null), []);

  // Load project on mount
  useEffect(() => {
    let isCancelled = false;

    async function loadProject() {
      try {
        setIsLoading(true);
        setError(null);
        const apiProject = await getProject(projectId);
        if (isCancelled) return;

        const { project: loadedProject, documentStates: loadedStates } =
          apiProjectToFullState(apiProject);
        setProject(loadedProject);
        setDocumentStates(loadedStates);
      } catch (err) {
        if (isCancelled) return;
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError('プロジェクトの読み込みに失敗しました');
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    loadProject();

    return () => {
      isCancelled = true;
    };
  }, [projectId]);

  // Tools connected through an API key change documents too. Coming back to the
  // window shows their work, unless something here is still being edited or saved.
  useEffect(() => {
    const isBusy = () => savesInFlight.current > 0 || pendingUpdates.current.size > 0;
    const refresh = async () => {
      if (document.visibilityState !== 'visible' || !projectRef.current || isBusy()) return;
      const before = activity.current;
      try {
        const latest = apiProjectToFullState(await getProject(projectId));
        if (activity.current !== before || isBusy()) return;
        setProject(latest.project);
        setDocumentStates(latest.documentStates);
      } catch {
        // What is on screen stays usable; the next save reports a lasting problem.
      }
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [projectId]);

  // Save what changed in a document. Saves of one document run one after
  // another, so that a slow request can never overwrite a newer one.
  const flushPendingUpdate = useCallback(
    (documentId: string): Promise<void> => {
      clearTimeout(debounceTimers.current[documentId]);
      delete debounceTimers.current[documentId];

      const save = async () => {
        const state = documentStatesRef.current[documentId];
        const fieldIds = pendingUpdates.current.get(documentId);
        if (!state || !fieldIds) return;
        pendingUpdates.current.delete(documentId);

        try {
          setIsSaving(true);
          await apiUpdateDocumentContent(documentId, changedContent(state, fieldIds));
        } catch (err) {
          const isRejected = err instanceof ApiError && err.status < 500;
          const later = pendingUpdates.current.get(documentId) ?? [];
          pendingUpdates.current.set(documentId, new Set([...fieldIds, ...later]));
          if (isRejected) {
            setError(err.message);
          } else {
            setError('保存できませんでした。入力内容は残っています。10秒後にもう一度保存します');
            debounceTimers.current[documentId] ??= setTimeout(
              () => flushPendingUpdate(documentId),
              RETRY_DELAY
            );
          }
        } finally {
          setIsSaving(false);
        }
      };

      const queued = (saveQueue.current[documentId] ?? Promise.resolve()).then(save);
      saveQueue.current[documentId] = queued;
      return queued;
    },
    [setIsSaving]
  );

  // Leaving the page must not drop edits that are still waiting to be saved
  useEffect(() => {
    const pending = pendingUpdates.current;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      if (pending.size === 0) return;
      for (const documentId of pending.keys()) void flushPendingUpdate(documentId);
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', warnBeforeUnload);
      for (const documentId of pending.keys()) void flushPendingUpdate(documentId);
    };
  }, [flushPendingUpdate]);

  // Handle field value change with debounced sync
  const handleFieldValueChangeWithSync = useCallback(
    (documentId: string, fieldId: string, value: FieldValue) => {
      // Update local state immediately
      setDocumentStates((prev) => {
        const docState = prev[documentId];
        if (!docState) return prev;
        return {
          ...prev,
          [documentId]: updateFieldValue(docState, fieldId, value),
        };
      });

      activity.current += 1;
      const fieldIds = pendingUpdates.current.get(documentId) ?? new Set();
      pendingUpdates.current.set(documentId, fieldIds.add(fieldId));
      clearTimeout(debounceTimers.current[documentId]);
      debounceTimers.current[documentId] = setTimeout(
        () => flushPendingUpdate(documentId),
        DEBOUNCE_DELAY
      );
    },
    [flushPendingUpdate]
  );

  // Handle add document with sync
  const handleAddDocumentWithSync = useCallback(
    async (kind: DocumentKind) => {
      const currentProject = projectRef.current;
      if (!currentProject) return;

      const existingDocs = currentProject.documents;
      const newDoc = createDocument(kind, existingDocs);

      try {
        setIsSaving(true);
        const apiDoc = await apiCreateDocument(currentProject.id, {
          title: newDoc.title,
          key: newDoc.key,
          kind: newDoc.kind,
          version: newDoc.version,
          content: {},
        });

        // Ids inside a document derive from its own id, so rebuild it with the saved one
        const syncedDoc = apiDocumentToDocument(apiDoc);

        // Update project state
        setProject((prev) =>
          prev
            ? {
                ...prev,
                documents: [...prev.documents, syncedDoc],
              }
            : null
        );

        // Create editor state for new document
        setDocumentStates((prev) => ({
          ...prev,
          [syncedDoc.id]: createDocumentState(syncedDoc),
        }));
      } catch (err) {
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError('設計書の作成に失敗しました');
        }
      } finally {
        setIsSaving(false);
      }
    },
    [setIsSaving]
  );

  // Handle delete document with sync
  const handleDeleteDocumentWithSync = useCallback(
    async (documentId: string) => {
      const currentProject = projectRef.current;
      if (!currentProject) return;

      // Don't delete if it's the last document
      if (currentProject.documents.length <= 1) return;

      try {
        setIsSaving(true);
        await apiDeleteDocument(documentId);

        // Update project state
        setProject((prev) =>
          prev
            ? {
                ...prev,
                documents: prev.documents.filter((doc) => doc.id !== documentId),
              }
            : null
        );

        // Remove editor state
        setDocumentStates((prev) => {
          const newStates = { ...prev };
          delete newStates[documentId];
          return newStates;
        });

        // Clear any pending updates
        pendingUpdates.current.delete(documentId);
        if (debounceTimers.current[documentId]) {
          clearTimeout(debounceTimers.current[documentId]);
          delete debounceTimers.current[documentId];
        }
      } catch (err) {
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError('設計書の削除に失敗しました');
        }
      } finally {
        setIsSaving(false);
      }
    },
    [setIsSaving]
  );

  // Handle document title change with sync
  const handleDocumentTitleChangeWithSync = useCallback(
    async (documentId: string, title: string) => {
      const currentProject = projectRef.current;
      if (!currentProject) return;

      const trimmedTitle = title.trim();
      if (!trimmedTitle) return;

      // Ensure unique title
      const existingTitles = new Set(
        currentProject.documents.filter((doc) => doc.id !== documentId).map((doc) => doc.title)
      );

      let uniqueTitle = trimmedTitle;
      if (existingTitles.has(trimmedTitle)) {
        let suffix = 2;
        while (existingTitles.has(`${trimmedTitle} ${suffix}`)) {
          suffix += 1;
        }
        uniqueTitle = `${trimmedTitle} ${suffix}`;
      }

      // Update local state immediately
      setProject((prev) =>
        prev
          ? {
              ...prev,
              documents: prev.documents.map((doc) =>
                doc.id === documentId ? { ...doc, title: uniqueTitle } : doc
              ),
            }
          : null
      );

      setDocumentStates((prev) => {
        const docState = prev[documentId];
        if (!docState) return prev;
        return {
          ...prev,
          [documentId]: {
            ...docState,
            document: { ...docState.document, title: uniqueTitle },
          },
        };
      });

      // Sync to API
      try {
        setIsSaving(true);
        await apiUpdateDocument(documentId, { title: uniqueTitle });
      } catch (err) {
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError('タイトルの更新に失敗しました');
        }
      } finally {
        setIsSaving(false);
      }
    },
    [setIsSaving]
  );

  // Handle project title change with sync
  const handleProjectTitleChangeWithSync = useCallback(
    async (title: string) => {
      const currentProject = projectRef.current;
      if (!currentProject) return;

      const trimmedTitle = title.trim();
      if (!trimmedTitle) return;

      // Update local state immediately
      setProject((prev) => (prev ? { ...prev, title: trimmedTitle } : null));

      // Sync to API
      try {
        setIsSaving(true);
        await apiUpdateProject(currentProject.id, { title: trimmedTitle });
      } catch (err) {
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError('プロジェクト名の更新に失敗しました');
        }
      } finally {
        setIsSaving(false);
      }
    },
    [setIsSaving]
  );

  // Add imported documents to the project, keeping the links between them
  const handleImportDocumentsWithSync = useCallback(
    async (states: DocumentEditorState[]) => {
      const currentProject = projectRef.current;
      if (!currentProject) return [];

      try {
        setIsSaving(true);
        // References need the saved ids, so create every document before filling any
        const ids: string[] = [];
        for (const { document } of states) {
          const created = await apiCreateDocument(currentProject.id, {
            title: document.title,
            key: document.key,
            kind: document.kind,
            version: document.version,
            content: {},
          });
          ids.push(created.id);
        }
        const adopted = adoptDocuments(states, (_, index) => ids[index]!);
        for (const state of adopted) {
          await apiUpdateDocument(state.document.id, { content: stateToContent(state) });
        }

        setDocumentStates((prev) => ({
          ...prev,
          ...Object.fromEntries(adopted.map((state) => [state.document.id, state])),
        }));
        setProject((prev) =>
          prev
            ? { ...prev, documents: [...prev.documents, ...adopted.map((state) => state.document)] }
            : null
        );
        return adopted.map((state) => state.document.id);
      } catch (err) {
        setError(
          `インポートを完了できませんでした。途中まで追加されている場合があります。ページを再読み込みして確認してください${
            err instanceof ApiError ? `（${err.message}）` : ''
          }`
        );
        return [];
      } finally {
        setIsSaving(false);
      }
    },
    [setIsSaving]
  );

  const handleReorderDocumentsWithSync = useCallback(
    async (documentIds: string[]) => {
      const previous = projectRef.current;
      if (!previous) return;

      const byId = new Map(previous.documents.map((document) => [document.id, document]));
      const documents = documentIds.flatMap((id) => byId.get(id) ?? []);
      setProject((prev) => (prev ? { ...prev, documents } : null));

      try {
        setIsSaving(true);
        await apiSetDocumentOrder(previous.id, documentIds);
      } catch (err) {
        setProject((prev) => (prev ? { ...prev, documents: previous.documents } : null));
        setError(err instanceof ApiError ? err.message : '並び順を保存できませんでした');
      } finally {
        setIsSaving(false);
      }
    },
    [setIsSaving]
  );

  return {
    project,
    documentStates,
    isLoading,
    isSaving: savingCount > 0,
    error,
    setProject,
    setDocumentStates,
    clearError,
    handleFieldValueChangeWithSync,
    handleAddDocumentWithSync,
    handleDeleteDocumentWithSync,
    handleDocumentTitleChangeWithSync,
    handleProjectTitleChangeWithSync,
    handleImportDocumentsWithSync,
    handleReorderDocumentsWithSync,
  };
}

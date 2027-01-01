'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createSampleProject,
  instantiateDocument,
  isProject,
  type Document,
  type DocumentKind,
} from '@haltrail/document-schema';

import { adoptDocuments } from '../lib/document-editor/adopt-documents';
import { createDocument, newDocumentId } from '../lib/document-editor/create-document';
import {
  createDocumentState,
  type DocumentEditorState,
  type FieldValue,
} from '../lib/document-editor/create-document-state';
import { updateFieldValue } from '../lib/document-editor/update-field-value';
import type { ProjectStore } from './project-store';

const STORAGE_KEY = 'haltrail_trial_project';
/** Where the trial project was kept before the product was renamed. */
const FORMER_STORAGE_KEY = 'specforge_trial_project';

type Snapshot = Pick<ProjectStore, 'project' | 'documentStates'>;

function sampleSnapshot(): Snapshot {
  const { project, values } = createSampleProject();
  return {
    project,
    documentStates: Object.fromEntries(
      project.documents.map((document) => [
        document.id,
        { document, fieldValues: values[document.id] as Record<string, FieldValue> },
      ])
    ),
  };
}

/** Stored documents carry the labels of the template they were made from. Use today's. */
function refreshTemplates({ project, documentStates }: Snapshot): Snapshot {
  const documents = project.documents.map(
    ({ id, kind, key, title, version }): Document => ({
      ...instantiateDocument(kind, id),
      key,
      title,
      version,
    })
  );
  return {
    project: { ...project, documents },
    documentStates: Object.fromEntries(
      documents.map((document) => [document.id, { ...documentStates[document.id]!, document }])
    ),
  };
}

function readSnapshot(): Snapshot | undefined {
  try {
    const text = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(FORMER_STORAGE_KEY);
    const stored = JSON.parse(text ?? 'null') as Snapshot | null;
    const isUsable =
      isProject(stored?.project) &&
      stored.project.documents.every((document) => stored.documentStates?.[document.id]);
    return isUsable ? refreshTemplates(stored) : undefined;
  } catch {
    return undefined;
  }
}

/** A project kept in this browser only, for trying Haltrail without an account. */
export function useLocalProject(): { store: ProjectStore | undefined; reset: () => void } {
  // Read after mounting: the server does not know what this browser has stored.
  const [snapshot, setSnapshot] = useState<Snapshot>();
  useEffect(() => setSnapshot(readSnapshot() ?? sampleSnapshot()), []);

  useEffect(() => {
    if (!snapshot) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Storage may be full or blocked. The project still works until the tab closes.
    }
  }, [snapshot]);

  const update = useCallback(
    (change: (current: Snapshot) => Snapshot) =>
      setSnapshot((current) => (current ? change(current) : current)),
    []
  );

  const append = useCallback(
    (states: DocumentEditorState[]) =>
      update((current) => ({
        project: {
          ...current.project,
          documents: [...current.project.documents, ...states.map((state) => state.document)],
        },
        documentStates: {
          ...current.documentStates,
          ...Object.fromEntries(states.map((state) => [state.document.id, state])),
        },
      })),
    [update]
  );

  const store = useMemo((): ProjectStore | undefined => {
    if (!snapshot) return undefined;
    const { project } = snapshot;
    return {
      ...snapshot,
      isSaving: false,
      setFieldValue: (documentId, fieldId, value) =>
        update((current) => {
          const state = current.documentStates[documentId];
          if (!state) return current;
          return {
            ...current,
            documentStates: {
              ...current.documentStates,
              [documentId]: updateFieldValue(state, fieldId, value),
            },
          };
        }),
      addDocument: async (kind: DocumentKind) =>
        append([createDocumentState(createDocument(kind, project.documents))]),
      deleteDocument: async (documentId) =>
        update((current) => {
          const { [documentId]: _removed, ...documentStates } = current.documentStates;
          return {
            project: {
              ...current.project,
              documents: current.project.documents.filter((item) => item.id !== documentId),
            },
            documentStates,
          };
        }),
      renameDocument: async (documentId, title) =>
        update((current) => {
          const state = current.documentStates[documentId];
          if (!state) return current;
          const document = { ...state.document, title };
          return {
            project: {
              ...current.project,
              documents: current.project.documents.map((item) =>
                item.id === documentId ? document : item
              ),
            },
            documentStates: { ...current.documentStates, [documentId]: { ...state, document } },
          };
        }),
      renameProject: async (title) =>
        update((current) => ({ ...current, project: { ...current.project, title } })),
      importDocuments: async (states) => {
        const adopted = adoptDocuments(states, () => newDocumentId());
        append(adopted);
        return adopted.map((state) => state.document.id);
      },
      reorderDocuments: async (documentIds) =>
        update((current) => ({
          ...current,
          project: {
            ...current.project,
            documents: documentIds.flatMap(
              (id) => current.project.documents.find((item) => item.id === id) ?? []
            ),
          },
        })),
    };
  }, [snapshot, update, append]);

  return { store, reset: useCallback(() => setSnapshot(sampleSnapshot()), []) };
}

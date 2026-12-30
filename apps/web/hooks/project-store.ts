import type { DocumentKind, Project } from '@specforge/document-schema';

import type { DocumentEditorState, FieldValue } from '../lib/document-editor/create-document-state';

/** Everything the workspace needs from wherever a project is kept. */
export interface ProjectStore {
  project: Project;
  documentStates: Record<string, DocumentEditorState>;
  isSaving: boolean;
  setFieldValue: (documentId: string, fieldId: string, value: FieldValue) => void;
  addDocument: (kind: DocumentKind) => Promise<void>;
  deleteDocument: (documentId: string) => Promise<void>;
  renameDocument: (documentId: string, title: string) => Promise<void>;
  renameProject: (title: string) => Promise<void>;
  importDocuments: (states: DocumentEditorState[]) => Promise<void>;
  reorderDocuments: (documentIds: string[]) => Promise<void>;
}

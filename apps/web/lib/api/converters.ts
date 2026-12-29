/**
 * API Data Converters
 * Convert between API response types and frontend Document/Project types
 */

import {
  documentPresets,
  instantiateDocument,
  type Document,
  type DocumentKind,
  type Project,
} from '@specforge/document-schema';

import { contentToFieldValues, unknownContent } from '../document-editor/content';
import type { DocumentEditorState } from '../document-editor/create-document-state';
import type { ApiDocument, ApiProject } from './projects';

// =============================================================================
// Document Converters
// =============================================================================

/**
 * Convert API document response to frontend Document type
 * Reconstructs sections from preset based on document kind
 */
export function apiDocumentToDocument(apiDoc: ApiDocument): Document {
  if (!(apiDoc.kind in documentPresets)) {
    throw new Error(`Unknown document kind: ${apiDoc.kind}`);
  }

  return {
    ...instantiateDocument(apiDoc.kind as DocumentKind, apiDoc.id),
    key: apiDoc.key,
    title: apiDoc.title,
    version: apiDoc.version,
    required: true,
  };
}

/**
 * Convert API document to DocumentEditorState
 * fieldValues come from apiDoc.content
 */
export function apiDocumentToEditorState(apiDoc: ApiDocument): DocumentEditorState {
  const document = apiDocumentToDocument(apiDoc);
  const content = apiDoc.content ?? {};

  return {
    document,
    fieldValues: contentToFieldValues(document, content),
    extraContent: unknownContent(document, content),
  };
}

// =============================================================================
// Project Converters
// =============================================================================

/**
 * Convert API project response to frontend Project type
 */
export function apiProjectToProject(apiProject: ApiProject): Project {
  const documents = apiProject.documents
    .sort((a, b) => a.order - b.order)
    .map(apiDocumentToDocument);

  return {
    id: apiProject.id,
    key: apiProject.key,
    title: apiProject.title,
    required: true,
    documents,
  };
}

/**
 * Convert API project to full state including documentStates
 */
export function apiProjectToFullState(apiProject: ApiProject): {
  project: Project;
  documentStates: Record<string, DocumentEditorState>;
} {
  const project = apiProjectToProject(apiProject);
  const documentStates: Record<string, DocumentEditorState> = {};

  for (const apiDoc of apiProject.documents) {
    documentStates[apiDoc.id] = apiDocumentToEditorState(apiDoc);
  }

  return { project, documentStates };
}

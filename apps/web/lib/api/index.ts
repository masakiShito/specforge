/**
 * API Module
 * Re-exports all API client functions and types
 */

// Client utilities
export {
  ApiError,
  getAuthHeaders,
  handleResponse,
  apiGet,
  apiPost,
  apiPut,
  apiPatch,
  apiDelete,
} from './client';

// Project and Document API
export {
  listProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
  createDocument,
  updateDocument,
  deleteDocument,
  setDocumentOrder,
} from './projects';

// Types
export type {
  ApiDocument,
  ApiProject,
  ApiProjectListItem,
  ProjectCreateRequest,
  ProjectUpdateRequest,
  DocumentCreateRequest,
  DocumentUpdateRequest,
} from './projects';

// Converters
export {
  apiDocumentToDocument,
  apiDocumentToEditorState,
  apiProjectToProject,
  apiProjectToFullState,
} from './converters';

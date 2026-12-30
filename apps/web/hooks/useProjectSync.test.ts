import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useProjectSync } from './useProjectSync';
import type { ApiProject, ApiDocument } from '../lib/api/projects';

// Mock the API module
vi.mock('../lib/api', () => ({
  getProject: vi.fn(),
  updateProject: vi.fn(),
  createDocument: vi.fn(),
  updateDocument: vi.fn(),
  updateDocumentContent: vi.fn(),
  deleteDocument: vi.fn(),
  apiProjectToFullState: vi.fn(),
  ApiError: class ApiError extends Error {
    status: number;
    code: string;
    constructor(message: string, status: number, code: string = 'UNKNOWN') {
      super(message);
      this.status = status;
      this.code = code;
    }
  },
}));

import {
  getProject,
  updateProject,
  createDocument as apiCreateDocument,
  updateDocumentContent as apiUpdateDocumentContent,
  deleteDocument as apiDeleteDocument,
  apiProjectToFullState,
  ApiError,
} from '../lib/api';

const mockGetProject = vi.mocked(getProject);
const mockUpdateProject = vi.mocked(updateProject);
const _mockApiCreateDocument = vi.mocked(apiCreateDocument);
const mockUpdateContent = vi.mocked(apiUpdateDocumentContent);
const mockApiDeleteDocument = vi.mocked(apiDeleteDocument);
const mockApiProjectToFullState = vi.mocked(apiProjectToFullState);

// Sample data for tests
const createMockApiProject = (overrides: Partial<ApiProject> = {}): ApiProject => ({
  id: 'proj-1',
  title: 'Test Project',
  key: 'test-proj',
  description: null,
  documents: [],
  ...overrides,
});

const createMockApiDocument = (overrides: Partial<ApiDocument> = {}): ApiDocument => ({
  id: 'doc-1',
  project_id: 'proj-1',
  revision: 'r1',
  title: 'Test Doc',
  key: 'test-doc',
  kind: 'screen-spec',
  version: '1.0.0',
  order: 0,
  content: {},
  description: null,
  ...overrides,
});

describe('useProjectSync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('initial loading', () => {
    it('should start with loading state', () => {
      // Arrange
      mockGetProject.mockImplementation(() => new Promise(() => {})); // Never resolves

      // Act
      const { result } = renderHook(() => useProjectSync({ projectId: 'proj-1' }));

      // Assert
      expect(result.current.isLoading).toBe(true);
      expect(result.current.project).toBeNull();
    });

    it('should load project and set state on success', async () => {
      // Arrange
      const apiProject = createMockApiProject({
        documents: [createMockApiDocument()],
      });
      mockGetProject.mockResolvedValue(apiProject);
      mockApiProjectToFullState.mockReturnValue({
        project: {
          id: 'proj-1',
          title: 'Test Project',
          key: 'test-proj',
          required: true,
          documents: [
            {
              id: 'doc-1',
              key: 'test-doc',
              title: 'Test Doc',
              kind: 'screen-spec',
              version: '1.0.0',
              required: true,
              sections: [],
            },
          ],
        },
        documentStates: {
          'doc-1': {
            document: {
              id: 'doc-1',
              key: 'test-doc',
              title: 'Test Doc',
              kind: 'screen-spec',
              version: '1.0.0',
              required: true,
              sections: [],
            },
            fieldValues: {},
          },
        },
      });

      // Act
      const { result } = renderHook(() => useProjectSync({ projectId: 'proj-1' }));

      // Assert
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });
      expect(result.current.project).not.toBeNull();
      expect(result.current.project?.id).toBe('proj-1');
      expect(result.current.error).toBeNull();
    });

    it('should set error state on API failure', async () => {
      // Arrange
      mockGetProject.mockRejectedValue(new ApiError('Not found', 404, 'NOT_FOUND'));

      // Act
      const { result } = renderHook(() => useProjectSync({ projectId: 'proj-1' }));

      // Assert
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });
      expect(result.current.error).toBe('Not found');
      expect(result.current.project).toBeNull();
    });
  });

  describe('handleProjectTitleChangeWithSync', () => {
    it('should update project title locally and sync to API', async () => {
      // Arrange
      const apiProject = createMockApiProject();
      mockGetProject.mockResolvedValue(apiProject);
      mockApiProjectToFullState.mockReturnValue({
        project: {
          id: 'proj-1',
          title: 'Test Project',
          key: 'test-proj',
          required: true,
          documents: [],
        },
        documentStates: {},
      });
      mockUpdateProject.mockResolvedValue({ ...apiProject, title: 'New Title' });

      const { result } = renderHook(() => useProjectSync({ projectId: 'proj-1' }));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Act
      await act(async () => {
        await result.current.handleProjectTitleChangeWithSync('New Title');
      });

      // Assert
      expect(mockUpdateProject).toHaveBeenCalledWith('proj-1', { title: 'New Title' });
      expect(result.current.project?.title).toBe('New Title');
    });

    it('should not update title if empty', async () => {
      // Arrange
      const apiProject = createMockApiProject();
      mockGetProject.mockResolvedValue(apiProject);
      mockApiProjectToFullState.mockReturnValue({
        project: {
          id: 'proj-1',
          title: 'Test Project',
          key: 'test-proj',
          required: true,
          documents: [],
        },
        documentStates: {},
      });

      const { result } = renderHook(() => useProjectSync({ projectId: 'proj-1' }));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Act
      await act(async () => {
        await result.current.handleProjectTitleChangeWithSync('   ');
      });

      // Assert
      expect(mockUpdateProject).not.toHaveBeenCalled();
    });
  });

  describe('handleFieldValueChangeWithSync', () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should update field value locally immediately', async () => {
      // Arrange
      const apiProject = createMockApiProject({
        documents: [createMockApiDocument()],
      });
      mockGetProject.mockResolvedValue(apiProject);
      mockApiProjectToFullState.mockReturnValue({
        project: {
          id: 'proj-1',
          title: 'Test Project',
          key: 'test-proj',
          required: true,
          documents: [
            {
              id: 'doc-1',
              key: 'test-doc',
              title: 'Test Doc',
              kind: 'screen-spec',
              version: '1.0.0',
              required: true,
              sections: [
                {
                  id: 'sec-1',
                  key: 'overview',
                  title: 'Overview',
                  required: true,
                  fields: [
                    {
                      id: 'field-1',
                      key: 'purpose',
                      label: 'Purpose',
                      required: true,
                      valueType: 'text',
                    },
                  ],
                },
              ],
            },
          ],
        },
        documentStates: {
          'doc-1': {
            document: {
              id: 'doc-1',
              key: 'test-doc',
              title: 'Test Doc',
              kind: 'screen-spec',
              version: '1.0.0',
              required: true,
              sections: [
                {
                  id: 'sec-1',
                  key: 'overview',
                  title: 'Overview',
                  required: true,
                  fields: [
                    {
                      id: 'field-1',
                      key: 'purpose',
                      label: 'Purpose',
                      required: true,
                      valueType: 'text',
                    },
                  ],
                },
              ],
            },
            fieldValues: { 'field-1': '' },
          },
        },
      });

      const { result } = renderHook(() => useProjectSync({ projectId: 'proj-1' }));

      await vi.waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Act
      act(() => {
        result.current.handleFieldValueChangeWithSync('doc-1', 'field-1', 'New value');
      });

      // Assert - local state updated immediately
      expect(result.current.documentStates['doc-1'].fieldValues['field-1']).toBe('New value');
    });

    it('should debounce API calls', async () => {
      // Arrange
      const apiProject = createMockApiProject({
        documents: [createMockApiDocument()],
      });
      mockGetProject.mockResolvedValue(apiProject);
      mockApiProjectToFullState.mockReturnValue({
        project: {
          id: 'proj-1',
          title: 'Test Project',
          key: 'test-proj',
          required: true,
          documents: [
            {
              id: 'doc-1',
              key: 'test-doc',
              title: 'Test Doc',
              kind: 'screen-spec',
              version: '1.0.0',
              required: true,
              sections: [
                {
                  id: 'sec-1',
                  key: 'overview',
                  title: 'Overview',
                  required: true,
                  fields: [
                    {
                      id: 'field-1',
                      key: 'purpose',
                      label: 'Purpose',
                      required: true,
                      valueType: 'text',
                    },
                  ],
                },
              ],
            },
          ],
        },
        documentStates: {
          'doc-1': {
            document: {
              id: 'doc-1',
              key: 'test-doc',
              title: 'Test Doc',
              kind: 'screen-spec',
              version: '1.0.0',
              required: true,
              sections: [
                {
                  id: 'sec-1',
                  key: 'overview',
                  title: 'Overview',
                  required: true,
                  fields: [
                    {
                      id: 'field-1',
                      key: 'purpose',
                      label: 'Purpose',
                      required: true,
                      valueType: 'text',
                    },
                  ],
                },
              ],
            },
            fieldValues: {},
          },
        },
      });
      mockUpdateContent.mockResolvedValue(createMockApiDocument());

      const { result } = renderHook(() => useProjectSync({ projectId: 'proj-1' }));

      await vi.waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Act - multiple rapid updates
      act(() => {
        result.current.handleFieldValueChangeWithSync('doc-1', 'field-1', 'Value 1');
        result.current.handleFieldValueChangeWithSync('doc-1', 'field-1', 'Value 2');
        result.current.handleFieldValueChangeWithSync('doc-1', 'field-1', 'Value 3');
      });

      // Assert - no API call yet (debounced)
      expect(mockUpdateContent).not.toHaveBeenCalled();

      // Act - advance timer past debounce delay
      await act(async () => {
        vi.advanceTimersByTime(2000);
      });

      // Assert - only one API call after debounce
      expect(mockUpdateContent).toHaveBeenCalledTimes(1);
      expect(mockUpdateContent).toHaveBeenCalledWith('doc-1', { 'overview/purpose': 'Value 3' });
    });

    it('should flush the latest document state after multiple debounced field updates', async () => {
      // Arrange
      const apiProject = createMockApiProject({
        documents: [createMockApiDocument()],
      });
      mockGetProject.mockResolvedValue(apiProject);
      mockApiProjectToFullState.mockReturnValue({
        project: {
          id: 'proj-1',
          title: 'Test Project',
          key: 'test-proj',
          required: true,
          documents: [
            {
              id: 'doc-1',
              key: 'test-doc',
              title: 'Test Doc',
              kind: 'screen-spec',
              version: '1.0.0',
              required: true,
              sections: [
                {
                  id: 'sec-1',
                  key: 'overview',
                  title: 'Overview',
                  required: true,
                  fields: [
                    {
                      id: 'field-1',
                      key: 'purpose',
                      label: 'Purpose',
                      required: true,
                      valueType: 'text',
                    },
                    {
                      id: 'field-2',
                      key: 'notes',
                      label: 'Notes',
                      required: false,
                      valueType: 'text',
                    },
                  ],
                },
              ],
            },
          ],
        },
        documentStates: {
          'doc-1': {
            document: {
              id: 'doc-1',
              key: 'test-doc',
              title: 'Test Doc',
              kind: 'screen-spec',
              version: '1.0.0',
              required: true,
              sections: [
                {
                  id: 'sec-1',
                  key: 'overview',
                  title: 'Overview',
                  required: true,
                  fields: [
                    {
                      id: 'field-1',
                      key: 'purpose',
                      label: 'Purpose',
                      required: true,
                      valueType: 'text',
                    },
                    {
                      id: 'field-2',
                      key: 'notes',
                      label: 'Notes',
                      required: false,
                      valueType: 'text',
                    },
                  ],
                },
              ],
            },
            fieldValues: {
              'field-1': 'Initial 1',
              'field-2': 'Initial 2',
            },
          },
        },
      });
      mockUpdateContent.mockResolvedValue(createMockApiDocument());

      const { result } = renderHook(() => useProjectSync({ projectId: 'proj-1' }));

      await vi.waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Act - update different fields before the debounce timer flushes.
      act(() => {
        result.current.handleFieldValueChangeWithSync('doc-1', 'field-1', 'Latest 1');
      });

      await act(async () => {
        vi.advanceTimersByTime(1000);
      });

      act(() => {
        result.current.handleFieldValueChangeWithSync('doc-1', 'field-2', 'Latest 2');
      });

      await act(async () => {
        vi.advanceTimersByTime(2000);
      });

      // Assert - every field changed since the last save is sent, with its latest value.
      expect(mockUpdateContent).toHaveBeenCalledTimes(1);
      expect(mockUpdateContent).toHaveBeenCalledWith('doc-1', {
        'overview/purpose': 'Latest 1',
        'overview/notes': 'Latest 2',
      });

      // A failed save keeps the edit and tries again.
      mockUpdateContent.mockRejectedValueOnce(new TypeError('Failed to fetch'));
      act(() => {
        result.current.handleFieldValueChangeWithSync('doc-1', 'field-1', 'Offline');
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      expect(result.current.error).toContain('保存できませんでした');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10000);
      });
      expect(mockUpdateContent).toHaveBeenCalledTimes(3);
      expect(mockUpdateContent).toHaveBeenLastCalledWith('doc-1', {
        'overview/purpose': 'Offline',
      });
    });

    it('should save pending edits when leaving the page', async () => {
      const apiProject = createMockApiProject({ documents: [createMockApiDocument()] });
      const { apiProjectToFullState: convert } =
        await vi.importActual<typeof import('../lib/api')>('../lib/api');
      mockGetProject.mockResolvedValue(apiProject);
      mockApiProjectToFullState.mockReturnValue(convert(apiProject));
      mockUpdateContent.mockResolvedValue(createMockApiDocument());

      const { result, unmount } = renderHook(() => useProjectSync({ projectId: 'proj-1' }));
      await vi.waitFor(() => expect(result.current.isLoading).toBe(false));
      act(() => {
        result.current.handleFieldValueChangeWithSync('doc-1', 'doc-1/overview/purpose', 'Kept');
      });
      unmount();
      await vi.advanceTimersByTimeAsync(0);
      expect(mockUpdateContent).toHaveBeenCalledWith(
        'doc-1',
        expect.objectContaining({ 'overview/purpose': 'Kept' })
      );
    });
  });

  describe('returning to the window', () => {
    const open = async () => {
      const { apiProjectToFullState: convert } =
        await vi.importActual<typeof import('../lib/api')>('../lib/api');
      mockApiProjectToFullState.mockImplementation(convert);
      const withPurpose = (purpose: string) =>
        createMockApiProject({
          documents: [createMockApiDocument({ content: { 'overview/purpose': purpose } })],
        });
      mockGetProject.mockResolvedValue(withPurpose('before'));
      const { result } = renderHook(() => useProjectSync({ projectId: 'proj-1' }));
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      mockGetProject.mockResolvedValue(withPurpose('changed by a tool'));
      return {
        result,
        purpose: () => result.current.documentStates['doc-1'].fieldValues['doc-1/overview/purpose'],
      };
    };

    it('shows what tools changed meanwhile', async () => {
      const { purpose } = await open();
      act(() => void window.dispatchEvent(new Event('focus')));
      await waitFor(() => expect(purpose()).toBe('changed by a tool'));
    });

    it('never replaces an edit that is not saved yet', async () => {
      const { result, purpose } = await open();
      // One edit begins before the reload, the other while it is running.
      act(() => {
        window.dispatchEvent(new Event('focus'));
        result.current.handleFieldValueChangeWithSync('doc-1', 'doc-1/overview/purpose', 'mine');
      });
      await act(async () => {});
      expect(purpose()).toBe('mine');
      act(() => void window.dispatchEvent(new Event('focus')));
      await act(async () => {});
      expect(purpose()).toBe('mine');
    });
  });

  describe('handleDeleteDocumentWithSync', () => {
    it('should delete document and update local state', async () => {
      // Arrange
      const apiProject = createMockApiProject({
        documents: [
          createMockApiDocument({ id: 'doc-1' }),
          createMockApiDocument({ id: 'doc-2', order: 1 }),
        ],
      });
      mockGetProject.mockResolvedValue(apiProject);
      mockApiProjectToFullState.mockReturnValue({
        project: {
          id: 'proj-1',
          title: 'Test Project',
          key: 'test-proj',
          required: true,
          documents: [
            {
              id: 'doc-1',
              key: 'd1',
              title: 'Doc 1',
              kind: 'screen-spec',
              version: '1.0.0',
              required: true,
              sections: [],
            },
            {
              id: 'doc-2',
              key: 'd2',
              title: 'Doc 2',
              kind: 'screen-spec',
              version: '1.0.0',
              required: true,
              sections: [],
            },
          ],
        },
        documentStates: {
          'doc-1': { document: {} as any, fieldValues: {} },
          'doc-2': { document: {} as any, fieldValues: {} },
        },
      });
      mockApiDeleteDocument.mockResolvedValue(undefined);

      const { result } = renderHook(() => useProjectSync({ projectId: 'proj-1' }));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Act
      await act(async () => {
        await result.current.handleDeleteDocumentWithSync('doc-1');
      });

      // Assert
      expect(mockApiDeleteDocument).toHaveBeenCalledWith('doc-1');
      expect(result.current.project?.documents).toHaveLength(1);
      expect(result.current.project?.documents[0].id).toBe('doc-2');
    });

    it('should not delete if only one document remains', async () => {
      // Arrange
      const apiProject = createMockApiProject({
        documents: [createMockApiDocument()],
      });
      mockGetProject.mockResolvedValue(apiProject);
      mockApiProjectToFullState.mockReturnValue({
        project: {
          id: 'proj-1',
          title: 'Test Project',
          key: 'test-proj',
          required: true,
          documents: [
            {
              id: 'doc-1',
              key: 'd1',
              title: 'Doc 1',
              kind: 'screen-spec',
              version: '1.0.0',
              required: true,
              sections: [],
            },
          ],
        },
        documentStates: {
          'doc-1': { document: {} as any, fieldValues: {} },
        },
      });

      const { result } = renderHook(() => useProjectSync({ projectId: 'proj-1' }));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Act
      await act(async () => {
        await result.current.handleDeleteDocumentWithSync('doc-1');
      });

      // Assert
      expect(mockApiDeleteDocument).not.toHaveBeenCalled();
      expect(result.current.project?.documents).toHaveLength(1);
    });
  });

  describe('clearError', () => {
    it('should clear error state', async () => {
      // Arrange
      mockGetProject.mockRejectedValue(new ApiError('Error', 500));

      const { result } = renderHook(() => useProjectSync({ projectId: 'proj-1' }));

      await waitFor(() => {
        expect(result.current.error).not.toBeNull();
      });

      // Act
      act(() => {
        result.current.clearError();
      });

      // Assert
      expect(result.current.error).toBeNull();
    });
  });
});

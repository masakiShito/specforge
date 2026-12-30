import { createSampleProject } from '@specforge/document-schema';

import type { ApiDocument, ApiProject } from '../api/projects';
import { stateToContent } from '../document-editor/content';
import type { DocumentEditorState } from '../document-editor/create-document-state';

/** The bundled sample behind the few API routes that MCP uses. For tests. */
export function fakeApi(keys: Record<string, { can_write: boolean }>) {
  const { project, values } = createSampleProject();
  let revision = 0;
  const nextRevision = () => `r${(revision += 1)}`;
  const stored: ApiProject = {
    id: project.id,
    title: project.title,
    key: project.key,
    description: null,
    documents: project.documents.map((document, order) => ({
      id: document.id,
      project_id: project.id,
      title: document.title,
      key: document.key,
      kind: document.kind,
      version: document.version,
      order,
      content: stateToContent({
        document,
        fieldValues: values[document.id] as DocumentEditorState['fieldValues'],
      }),
      revision: nextRevision(),
      description: null,
    })),
  };

  const handle = (method: string, path: string, body: Partial<ApiDocument> & Changes) => {
    const [, resource, id, part] = path.split('/');
    if (resource === 'projects' && !id) {
      return method === 'GET' ? [{ ...stored, document_count: stored.documents.length }] : null;
    }
    if (resource === 'projects' && id === stored.id && !part) return stored;
    if (resource === 'projects' && id === stored.id && part === 'documents') {
      const created = {
        ...body,
        id: `new-${stored.documents.length}`,
        project_id: stored.id,
        order: stored.documents.length,
        revision: nextRevision(),
        description: null,
      } as ApiDocument;
      stored.documents.push(created);
      return created;
    }
    const document = stored.documents.find((item) => item.id === id);
    if (resource !== 'documents' || !document) return null;
    if (part === 'content') {
      if (body.base_revision !== document.revision) return 'stale';
      document.content = { ...document.content, ...body.values };
      document.revision = nextRevision();
    } else if (body.title) {
      document.title = body.title;
    }
    return document;
  };

  const fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const { pathname } = new URL(String(input));
    const authorization = new Headers(init?.headers).get('authorization') ?? '';
    const access = keys[authorization.replace('Bearer ', '')];
    if (!access) return Response.json({ detail: 'Invalid API key' }, { status: 401 });
    const path = decodeURIComponent(pathname.replace('/api/v1', ''));
    if (path === '/api-keys/current') return Response.json(access);
    const result = handle(init?.method ?? 'GET', path, JSON.parse(String(init?.body ?? '{}')));
    if (result === 'stale') {
      return Response.json({ detail: 'The document has changed.' }, { status: 409 });
    }
    return result
      ? Response.json(result)
      : Response.json({ detail: 'Project not found' }, { status: 404 });
  };
  return { fetch, stored };
}

interface Changes {
  values?: Record<string, unknown>;
  base_revision?: string;
}

import { translateApiMessage } from '../api/messages';
import type {
  ApiDocument,
  ApiProject,
  ApiProjectListItem,
  DocumentCreateRequest,
  ProjectCreateRequest,
} from '../api/projects';

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

/** Inside Docker the API has another address than the one browsers use. */
const apiBaseUrl = () =>
  process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

/** The SpecForge API as one holder of an API key sees it. */
export class SpecForgeApi {
  constructor(private readonly key: string) {}

  identify = () => this.send<{ can_write: boolean }>('GET', '/api-keys/current');
  listProjects = () => this.send<ApiProjectListItem[]>('GET', '/projects?limit=1000');
  getProject = (id: string) => this.send<ApiProject>('GET', `/projects/${encodeURIComponent(id)}`);
  createProject = (data: ProjectCreateRequest) => this.send<ApiProject>('POST', '/projects', data);
  createDocument = (projectId: string, data: DocumentCreateRequest) =>
    this.send<ApiDocument>('POST', `/projects/${encodeURIComponent(projectId)}/documents`, data);
  renameDocument = (id: string, title: string) =>
    this.send<ApiDocument>('PUT', `/documents/${encodeURIComponent(id)}`, { title });
  /** Refused when the document is no longer at the given revision. */
  updateContent = (id: string, values: Record<string, unknown>, revision: string) =>
    this.send<ApiDocument>('PATCH', `/documents/${encodeURIComponent(id)}/content`, {
      values,
      base_revision: revision,
    });

  private async send<T>(method: string, path: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${apiBaseUrl()}/api/v1${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store',
      });
    } catch {
      throw new ApiRequestError(
        503,
        'SpecForgeのAPIにつながりません。起動しているか確かめてください'
      );
    }
    const data = await response.json().catch(() => undefined);
    if (!response.ok) {
      const detail = (data as { detail?: unknown } | undefined)?.detail;
      throw new ApiRequestError(
        response.status,
        typeof detail === 'string'
          ? translateApiMessage(detail)
          : `SpecForgeのAPIがエラーを返しました（${response.status}）${detail ? `: ${JSON.stringify(detail)}` : ''}`
      );
    }
    return data as T;
  }
}

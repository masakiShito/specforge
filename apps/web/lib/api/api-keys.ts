import { apiDelete, apiGet, apiPost } from './client';

/** A key that lets a tool outside the browser open the user's projects. */
export interface ApiKey {
  id: string;
  name: string;
  /** First characters of the key, to tell keys apart. */
  prefix: string;
  can_write: boolean;
  created_at: string;
  last_used_at: string | null;
}

export interface CreatedApiKey extends ApiKey {
  /** The key itself. The server never returns it again. */
  key: string;
}

export const listApiKeys = () => apiGet<ApiKey[]>('/api/v1/api-keys');

export const createApiKey = (name: string, canWrite: boolean) =>
  apiPost<CreatedApiKey>('/api/v1/api-keys', { name, can_write: canWrite });

export const deleteApiKey = (id: string) => apiDelete(`/api/v1/api-keys/${id}`);

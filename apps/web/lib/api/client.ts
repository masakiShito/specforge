/**
 * API Client Layer
 * Generic HTTP client functions with authentication and error handling
 */

import { refreshToken } from '../auth/api';
import { clearTokens, getAccessToken, getRefreshToken, setTokens } from '../auth/storage';
import { translateApiMessage } from './messages';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

/**
 * Custom API error class with status code and optional error code
 */
export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string = 'UNKNOWN_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Get authorization headers with Bearer token
 */
export function getAuthHeaders(): HeadersInit {
  const token = getAccessToken();
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

/**
 * Handle API response - parse JSON and handle errors
 * Automatically redirects to /login on 401 Unauthorized
 */
export async function handleResponse<T>(response: Response): Promise<T> {
  if (response.status === 401) {
    clearTokens();
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
    throw new ApiError('認証が必要です', 401, 'UNAUTHORIZED');
  }

  if (response.status === 204) {
    return undefined as T;
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    let errorMessage = 'エラーが発生しました';
    let errorCode = 'UNKNOWN_ERROR';

    if (data.detail) {
      if (Array.isArray(data.detail)) {
        errorMessage = data.detail
          .map((err: { loc?: string[]; msg?: string }) => {
            const field = err.loc?.slice(-1)[0] || 'field';
            return `${field}: ${err.msg || 'invalid'}`;
          })
          .join(', ');
        errorCode = 'VALIDATION_ERROR';
      } else {
        errorMessage = translateApiMessage(String(data.detail));
      }
    }
    if (data.code) {
      errorCode = data.code;
    }

    throw new ApiError(errorMessage, response.status, errorCode);
  }

  return response.json();
}

let refreshing: Promise<boolean> | undefined;

/** Get a new access token. Requests that expire together share one refresh. */
function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    const token = getRefreshToken();
    if (!token) return false;
    try {
      const tokens = await refreshToken(token);
      setTokens(tokens.access_token, tokens.refresh_token);
      return true;
    } catch {
      return false;
    }
  })().finally(() => {
    refreshing = undefined;
  });
  return refreshing;
}

/**
 * Send a request, renewing an expired access token once.
 * Editing sessions outlast the token, so expiry must not lose a save.
 */
async function send(path: string, init: RequestInit): Promise<Response> {
  const request = () => fetch(`${API_BASE_URL}${path}`, { ...init, headers: getAuthHeaders() });
  const response = await request();
  if (response.status === 401 && (await refreshSession())) return request();
  return response;
}

/**
 * Generic GET request
 */
export async function apiGet<T>(path: string): Promise<T> {
  const response = await send(path, {
    method: 'GET',
  });
  return handleResponse<T>(response);
}

/**
 * Generic POST request
 */
export async function apiPost<T>(path: string, data?: unknown): Promise<T> {
  const response = await send(path, {
    method: 'POST',
    body: data !== undefined ? JSON.stringify(data) : undefined,
  });
  return handleResponse<T>(response);
}

/**
 * Generic PUT request
 */
export async function apiPut<T>(path: string, data: unknown): Promise<T> {
  const response = await send(path, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  return handleResponse<T>(response);
}

/**
 * Generic PATCH request
 */
export async function apiPatch<T>(path: string, data: unknown): Promise<T> {
  const response = await send(path, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  return handleResponse<T>(response);
}

/**
 * Generic DELETE request
 */
export async function apiDelete(path: string): Promise<void> {
  const response = await send(path, {
    method: 'DELETE',
  });
  await handleResponse<void>(response);
}

/**
 * Authentication API client
 */

import { API_BASE_URL } from '../api/base-url';
import { translateApiMessage } from '../api/messages';
import type { AuthTokens, LoginCredentials, RegisterData, User } from './types';

class AuthApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'AuthApiError';
    this.status = status;
  }
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    // Handle validation errors (422) with detailed messages
    let errorMessage = 'サーバーでエラーが起きました';
    if (data.detail) {
      if (Array.isArray(data.detail)) {
        // Pydantic validation errors return an array
        errorMessage = data.detail
          .map((err: { loc?: string[]; msg?: string }) => {
            const field = err.loc?.slice(-1)[0] || 'field';
            return `${field}: ${err.msg || 'invalid'}`;
          })
          .join(', ');
      } else {
        errorMessage = translateApiMessage(String(data.detail));
      }
    }
    throw new AuthApiError(errorMessage, response.status);
  }
  // Answers without content have no JSON to read.
  return response.status === 204 ? (undefined as T) : response.json();
}

/**
 * Register a new user
 */
export async function register(data: RegisterData): Promise<User> {
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  });

  return handleResponse<User>(response);
}

/**
 * Whether registering needs an invite code
 */
export async function isInviteRequired(): Promise<boolean> {
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/registration`);
  return (await handleResponse<{ invite_required: boolean }>(response)).invite_required;
}

/**
 * Login with email and password
 */
export async function login(credentials: LoginCredentials): Promise<AuthTokens> {
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(credentials),
  });

  return handleResponse<AuthTokens>(response);
}

/**
 * Refresh access token using refresh token
 */
export async function refreshToken(refreshToken: string): Promise<AuthTokens> {
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });

  return handleResponse<AuthTokens>(response);
}

/**
 * Get current user information
 */
export async function getCurrentUser(accessToken: string): Promise<User> {
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  return handleResponse<User>(response);
}

/**
 * Change user password
 */
export async function changePassword(
  accessToken: string,
  currentPassword: string,
  newPassword: string
): Promise<{ message: string }> {
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      current_password: currentPassword,
      new_password: newPassword,
    }),
  });

  return handleResponse<{ message: string }>(response);
}

/**
 * Ask for a link to set a new password. Succeeds whether or not the address has an account.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/password-reset`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });

  await handleResponse<null>(response);
}

/**
 * Set a new password with the token from the mailed link
 */
export async function confirmPasswordReset(token: string, newPassword: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/password-reset/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, new_password: newPassword }),
  });

  await handleResponse<void>(response);
}

export { AuthApiError };

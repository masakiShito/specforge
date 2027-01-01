import { createMcpHandler } from '@modelcontextprotocol/server';

import { ApiRequestError, HaltrailApi } from './api-client';
import { createHaltrailServer } from './server';

const mcp = createMcpHandler((context) =>
  createHaltrailServer(
    new HaltrailApi(context.authInfo!.token),
    context.authInfo!.scopes.includes('write')
  )
);

/**
 * Serve one MCP request.
 *
 * Browsers never attach the key on their own, so no other site can use it, and
 * the key is checked by the API each time, so revoking it takes effect at once.
 */
export async function handleMcpRequest(request: Request): Promise<Response> {
  const key = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!key)
    return refuse(401, '接続キーがありません。Haltrailの「AIツールとつなぐ」で発行してください');
  try {
    const { can_write: canWrite } = await new HaltrailApi(key).identify();
    return await mcp.fetch(request, {
      authInfo: {
        token: key,
        clientId: 'api-key',
        scopes: canWrite ? ['read', 'write'] : ['read'],
      },
    });
  } catch (error) {
    if (error instanceof ApiRequestError) return refuse(error.status, error.message);
    throw error;
  }
}

function refuse(status: number, message: string): Response {
  return Response.json(
    { jsonrpc: '2.0', id: null, error: { code: -32000, message } },
    { status, headers: status === 401 ? { 'WWW-Authenticate': 'Bearer' } : {} }
  );
}

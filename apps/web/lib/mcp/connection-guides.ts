export interface ConnectionGuide {
  id: string;
  label: string;
  instruction: string;
  text: string;
}

/** How to give each tool the address and the key. */
export function connectionGuides(origin: string, key: string): ConnectionGuide[] {
  const url = `${origin}/mcp`;
  const authorization = `Bearer ${key}`;
  const json = (value: unknown) => JSON.stringify(value, null, 2);
  return [
    {
      id: 'claude-code',
      label: 'Claude Code',
      instruction: 'ターミナルで実行します。どのフォルダのClaude Codeからも使えるようになります。',
      text: `claude mcp add --transport http --scope user specforge ${url} --header "Authorization: ${authorization}"`,
    },
    {
      id: 'claude-desktop',
      label: 'Claude Desktop',
      instruction:
        '「設定」→「開発者」→「構成を編集」で開くファイルに書き足し、Claude Desktopを再起動します。Node.jsが必要です。',
      text: json({
        mcpServers: {
          specforge: {
            command: 'npx',
            // The header's space goes through env: some versions split arguments at spaces.
            args: ['-y', 'mcp-remote', url, '--header', 'Authorization:${SPECFORGE_AUTH}'],
            env: { SPECFORGE_AUTH: authorization },
          },
        },
      }),
    },
    {
      id: 'other',
      label: 'その他',
      instruction:
        'Streamable HTTPに対応したMCPクライアントなら、次のアドレスとヘッダーでつながります。設定の書き方はツールによって変わります。',
      text: json({
        mcpServers: { specforge: { type: 'http', url, headers: { Authorization: authorization } } },
      }),
    },
  ];
}

const MESSAGES: [RegExp, string][] = [
  [/^Invalid email or password/, 'メールアドレスかパスワードが違います'],
  [
    /^Too many failed logins/,
    'ログインの失敗が続いたため、一時的に止めています。15分ほど待ってからやり直してください',
  ],
  [
    /^Invalid or expired reset link/,
    'このリンクは使えません。期限が切れたか、すでに使われています。もう一度申し込んでください',
  ],
  [/^Invalid invite code/, '招待コードが違います。受け取ったものを確かめてください'],
  [/^Email already registered/, 'このメールアドレスはすでに登録されています'],
  [/^User (account is|not found or) disabled/, 'このアカウントは利用できません'],
  [/^Invalid current password/, '現在のパスワードが違います'],
  [/^Project with key/, '同じキーのプロジェクトがあります。別のキーにしてください'],
  [
    /^Project .* not found/,
    'プロジェクトが見つかりません。削除されたか、閲覧できない可能性があります',
  ],
  [/^Document .* not found/, '設計書が見つかりません。すでに削除された可能性があります'],
  [/^API key not found/, '接続キーが見つかりません。すでに取り消された可能性があります'],
  [/^Invalid API key/, '接続キーが正しくないか、取り消されています'],
  [/^This API key is read-only/, 'この接続キーは読むだけです。書き込みには別のキーが必要です'],
  [/^API keys cannot delete/, '接続キーでは削除できません'],
  [
    /^The document has changed/,
    '設計書がほかの人に変更されています。読み直してからやり直してください',
  ],
  [
    /^The document list has changed/,
    '設計書の一覧が変わっています。再読み込みしてからやり直してください',
  ],
];

/** The API answers in English; show people their own language. */
export function translateApiMessage(message: string): string {
  return MESSAGES.find(([pattern]) => pattern.test(message))?.[1] ?? message;
}

const MESSAGES: [RegExp, string][] = [
  [/^Invalid email or password/, 'メールアドレスかパスワードが違います'],
  [/^Email already registered/, 'このメールアドレスはすでに登録されています'],
  [/^User (account is|not found or) disabled/, 'このアカウントは利用できません'],
  [/^Invalid current password/, '現在のパスワードが違います'],
  [/^Project with key/, '同じキーのプロジェクトがあります。別のキーにしてください'],
  [
    /^Project .* not found/,
    'プロジェクトが見つかりません。削除されたか、閲覧できない可能性があります',
  ],
  [/^Document .* not found/, '設計書が見つかりません。すでに削除された可能性があります'],
  [
    /^The document list has changed/,
    '設計書の一覧が変わっています。再読み込みしてからやり直してください',
  ],
];

/** The API answers in English; show people their own language. */
export function translateApiMessage(message: string): string {
  return MESSAGES.find(([pattern]) => pattern.test(message))?.[1] ?? message;
}

import { normalizeName, text, type LocatedRow } from './read';

export interface FoundMessage {
  type: string;
  text: string;
  source: LocatedRow['source'];
  inferred: boolean;
}

/** Wordings that tie a message to an outcome when the outcome column is blank. */
const WORDING: Record<string, RegExp> = {
  success: /完了|成功|登録しました|保存しました|ありがとう/,
  confirm: /よろしいですか|確認/,
  network: /通信|タイムアウト|ネットワーク|接続でき/,
  double: /二重|連打|処理中/,
  expired: /セッション|期限切れ|再度ログイン|認証切れ/,
  empty: /0件|０件|該当.*(なし|ありません)|見つかりません/,
};

export interface MessageQuery {
  eventName: string;
  outcome: string;
  /** Extra phrases that identify the outcome, such as an error name or its condition. */
  phrases?: string[];
}

/**
 * Find the message a screen shows for an outcome.
 * Messages that name the outcome win; otherwise fall back to wording and say so.
 */
export function findMessage(
  messages: LocatedRow[],
  { eventName, outcome, phrases = [] }: MessageQuery
): FoundMessage | undefined {
  const candidates = messages.filter(({ row }) => {
    const event = text(row, 'eventName');
    return (
      text(row, 'messageText') && (!event || normalizeName(event) === normalizeName(eventName))
    );
  });
  // A message written for this event is a better answer than a shared one.
  candidates.sort((a, b) => Number(!text(a.row, 'eventName')) - Number(!text(b.row, 'eventName')));

  const found = (item: LocatedRow, inferred: boolean): FoundMessage => ({
    type: text(item.row, 'messageType') || 'info',
    text: text(item.row, 'messageText'),
    source: item.source,
    inferred,
  });

  const stated = candidates.find(({ row }) =>
    text(row, 'outcome')
      .split(/[\s,、/]+/)
      .some((token) => token.toLowerCase() === outcome.toLowerCase())
  );
  if (stated) return found(stated, false);

  const guessed = candidates.find(({ row }) => {
    if (text(row, 'outcome')) return false;
    const isConfirm = text(row, 'messageType') === 'confirm';
    if (isConfirm !== (outcome === 'confirm')) return false;
    const wording = `${text(row, 'condition')} ${text(row, 'messageText')}`;
    if (WORDING[outcome]?.test(wording)) return true;
    const normalized = normalizeName(wording);
    return phrases.some((phrase) => {
      const key = normalizeName(phrase);
      return key.length >= 2 && normalized.includes(key);
    });
  });
  return guessed && found(guessed, true);
}

export function nextMessageId(messages: LocatedRow[]): string {
  const numbers = messages.map(({ row }) =>
    Number(/(\d+)$/.exec(text(row, 'messageId'))?.[1] ?? 0)
  );
  return `MSG-${String(Math.max(0, ...numbers) + 1).padStart(3, '0')}`;
}

import type { PathStatus, Station, ValueOrigin } from '@specforge/spec-runtime';

export const STATION_LABELS: Record<Station, string> = {
  screen: '画面',
  check: '検査',
  api: 'API',
  data: 'データ',
  result: '表示',
};

export const STATUS_LABELS: Record<PathStatus, string> = {
  through: '最後まで通る',
  blocked: '途中で止まる',
  waived: '扱わないと決めた',
};

/** What a value is, given what the user typed on the screen. */
export function describeOrigin(origin: ValueOrigin, inputs: Record<string, string>): string {
  switch (origin.kind) {
    case 'input':
      return inputs[origin.fieldKey] || '（未入力）';
    case 'response':
      return `${origin.api}の応答 ${origin.key}`;
    case 'stated':
    case 'generated':
      return origin.text;
  }
}

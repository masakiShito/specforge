import { normalizeName, tableRows, text, type LocatedRow } from './read';
import type { RuntimeDocument, ScreenField, Suggestion } from './types';

interface ApiValues {
  title: string;
  parameters: LocatedRow[];
  responses: LocatedRow[];
}

export interface SourceMaterial {
  /** Name of the value being looked for. */
  target: { key: string; label: string };
  fields?: ScreenField[];
  /** APIs whose answers are at hand when the value is needed. */
  called?: ApiValues[];
  otherApis?: ApiValues[];
  /** The API that stores the value: what it receives can be stored. */
  receiver?: ApiValues;
  entities?: { title: string; physicalName: string; attributes: LocatedRow[] }[];
  /** Ways of filling a value that need no source. */
  fixed?: string[];
  /** The value is shown, not sent: what the user has just typed is an unlikely source. */
  isShown?: boolean;
}

const CLOSE = '名前が近いもの';

const plain = (name: string) => normalizeName(name).replace(/(id|番号)$/, '');

function isClose(target: SourceMaterial['target'], key: string, label: string): boolean {
  if (normalizeName(key) === normalizeName(target.key)) return true;
  const [a, b] = [plain(target.label), plain(label)];
  return a.length >= 2 && b.length >= 2 && (a.includes(b) || b.includes(a));
}

/** Everything the documents already name that a value could come from, likely ones first. */
export function suggestSources({
  target,
  fields = [],
  called = [],
  otherApis = [],
  receiver,
  entities = [],
  fixed = [],
  isShown = false,
}: SourceMaterial): Suggestion[] {
  const close: Suggestion[] = [];
  const rest: Suggestion[] = [];
  const add = (key: string, label: string, suggestion: Suggestion) => {
    if (isClose(target, key, label)) close.push({ ...suggestion, group: CLOSE });
    else rest.push(suggestion);
  };
  const named = ({ row }: LocatedRow) => {
    const key = text(row, 'parameterKey') || text(row, 'parameterName');
    return { key, label: text(row, 'parameterName') || key };
  };
  const addResponses = (apis: ApiValues[], group: string) => {
    for (const api of apis) {
      for (const response of api.responses) {
        const { key, label } = named(response);
        if (!key) continue;
        const value = `${api.title}の応答 ${key}`;
        add(key, label, { value, label, detail: value, group });
      }
    }
  };

  const addInputs = () => {
    for (const field of fields) {
      if (!field.editable) continue;
      const value = `画面の入力「${field.name}」`;
      add(field.key, field.name, { value, label: field.name, detail: value, group: '画面の入力' });
    }
  };

  if (!isShown) addInputs();
  for (const parameter of receiver?.parameters ?? []) {
    const { key, label } = named(parameter);
    if (!key) continue;
    const value = `${receiver!.title}が受け取る「${label}」`;
    add(key, label, { value, label, detail: value, group: 'APIが受け取る値' });
  }
  addResponses(called, '先に呼ぶAPIの応答');
  addResponses(otherApis, 'ほかのAPIの応答');
  for (const entity of entities) {
    for (const { row } of entity.attributes) {
      const key = text(row, 'physicalName') || text(row, 'attributeName');
      const label = text(row, 'attributeName') || key;
      if (!key) continue;
      const value = `保存済みの${entity.title}の${label}`;
      add(key, label, { value, label, detail: value, group: '保存済みのデータ' });
    }
  }
  if (isShown) addInputs();
  for (const value of fixed) rest.push({ value, label: value, group: '決まった入れ方' });
  return unique([...close, ...rest]);
}

/** Wordings already used for the same outcome, then an example to start from. */
export function suggestMessages(
  screens: RuntimeDocument[],
  outcome: string,
  apiMessage: string,
  example: string
): Suggestion[] {
  const used = screens.flatMap((screen) =>
    tableRows(screen, 'messages/messages')
      .filter(({ row }) =>
        text(row, 'outcome')
          .split(/[\s,、/]+/)
          .includes(outcome)
      )
      .map(({ row }) => ({ wording: text(row, 'messageText'), detail: screen.title }))
  );
  const suggestion = (value: string, group: string, detail?: string): Suggestion => ({
    value,
    label: value,
    group,
    detail,
  });
  return unique(
    [
      suggestion(apiMessage, 'APIが返す文言'),
      ...used.map(({ wording, detail }) => suggestion(wording, 'ほかで使っている文言', detail)),
      suggestion(example, '文例'),
    ].filter(({ value }) => value)
  );
}

const unique = (suggestions: Suggestion[]) =>
  [...new Map([...suggestions].reverse().map((item) => [item.value, item])).values()].reverse();

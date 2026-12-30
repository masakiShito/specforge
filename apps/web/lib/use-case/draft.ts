import type { Project } from '@specforge/document-schema';
import { sameName, type EntityModel, type ScreenModel } from '@specforge/spec-runtime';

import type {
  DocumentEditorState,
  FieldValue,
  TableRowValue,
} from '../document-editor/create-document-state';
import { isReferenceValue } from '../reference/model';

export type ConditionKind = 'screen' | 'field' | 'data';

/** One row of the form. Screens are held by title, since they need not exist yet. */
export interface ConditionDraft {
  id: number;
  kind: ConditionKind;
  screen: string;
  fieldKey: string;
  entityName: string;
  operation: string;
  column: string;
  value: string;
}

export interface FailureDraft {
  id: number;
  situation: string;
  screen: string;
}

export interface UseCaseDraft {
  role: string;
  login: string;
  goal: string;
  start: string;
  precondition: string;
  conditions: ConditionDraft[];
  failures: FailureDraft[];
}

export const OPERATION_LABELS: Record<string, string> = {
  INSERT: '登録',
  UPDATE: '更新',
  DELETE: '削除',
};

let rowId = 0;
const nextId = () => (rowId += 1);

export const newCondition = (kind: ConditionKind = 'screen'): ConditionDraft => ({
  id: nextId(),
  kind,
  screen: '',
  fieldKey: '',
  entityName: '',
  operation: 'INSERT',
  column: '',
  value: '',
});

export const newFailure = (): FailureDraft => ({ id: nextId(), situation: '', screen: '' });

export const newDraft = (): UseCaseDraft => ({
  role: '',
  login: 'yes',
  goal: '',
  start: '',
  precondition: '',
  conditions: [newCondition()],
  failures: [],
});

const asText = (value: unknown): string => (typeof value === 'string' ? value : '');

/** Read a stored use case into the form. */
export function toDraft(project: Project, state: DocumentEditorState): UseCaseDraft {
  const { document, fieldValues } = state;
  const valueOf = (key: string) => fieldValues[`${document.id}/${key}`];
  const rowsOf = (key: string): TableRowValue[] => {
    const value = valueOf(key);
    return Array.isArray(value) ? value : [];
  };
  const screenTitle = (reference: unknown, name: unknown) => {
    const linked = isReferenceValue(reference)
      ? project.documents.find((item) => item.id === reference.documentId)?.title
      : undefined;
    return linked ?? asText(name);
  };

  const conditions = rowsOf('success/conditions').map((row) => ({
    id: nextId(),
    kind: (asText(row['kind']) || 'screen') as ConditionKind,
    screen: screenTitle(row['screen'], row['screenName']),
    fieldKey: asText(row['fieldKey']),
    entityName: asText(row['entityName']),
    operation: asText(row['operation']) || 'INSERT',
    column: asText(row['column']),
    value: asText(row['value']),
  }));
  return {
    role: asText(valueOf('actor/role')),
    login: asText(valueOf('actor/login')) || 'yes',
    goal: document.title,
    start: screenTitle(valueOf('start/screen'), valueOf('start/screenName')),
    precondition: asText(valueOf('start/precondition')),
    conditions: conditions.length > 0 ? conditions : [newCondition()],
    failures: rowsOf('failures/failures').map((row) => ({
      id: nextId(),
      situation: asText(row['situation']),
      screen: screenTitle(row['screen'], row['screenName']),
    })),
  };
}

/** The screen specification a typed name stands for, if there is one. */
export function findScreen(screens: ScreenModel[], title: string): ScreenModel | undefined {
  return screens.find((screen) => sameName(screen.title, title));
}

/** Values to store, keyed by "sectionKey/fieldKey". */
export function fromDraft(draft: UseCaseDraft, screens: ScreenModel[]): Record<string, FieldValue> {
  const link = (title: string) => {
    const screen = findScreen(screens, title);
    return screen
      ? {
          screen: { refId: screen.id, kind: 'document' as const, documentId: screen.id },
          screenName: undefined,
        }
      : { screen: undefined, screenName: title.trim() };
  };
  const start = link(draft.start);

  return {
    'actor/role': draft.role.trim(),
    'actor/login': draft.login,
    'start/screen': start.screen,
    'start/screenName': start.screenName,
    'start/precondition': draft.precondition.trim(),
    'success/conditions': draft.conditions.map((item): TableRowValue => {
      if (item.kind === 'screen') return { kind: item.kind, ...link(item.screen) };
      if (item.kind === 'field') {
        return { kind: item.kind, ...link(item.screen), fieldKey: item.fieldKey };
      }
      return {
        kind: item.kind,
        entityName: item.entityName,
        operation: item.operation,
        ...(item.operation !== 'DELETE' && item.column
          ? { column: item.column, value: item.value.trim() }
          : {}),
      };
    }),
    'failures/failures': draft.failures.map((item) => ({
      situation: item.situation.trim(),
      ...link(item.screen),
    })),
  };
}

/** The use case as one passage, to read back what the form says. */
export function describeDraft(
  draft: UseCaseDraft,
  screens: ScreenModel[],
  entities: EntityModel[]
): string {
  const or = (value: string, fallback: string) => value.trim() || fallback;
  const conditions = draft.conditions.map((item) => {
    if (item.kind === 'screen') return `${or(item.screen, '（画面）')}に着く`;
    if (item.kind === 'field') {
      const field = findScreen(screens, item.screen)?.fields.find(
        ({ key }) => key === item.fieldKey
      );
      return `${field?.name ?? or(item.fieldKey, '（項目）')}が見える`;
    }
    const entity = entities.find(({ physicalName }) => physicalName === item.entityName);
    const change = `${OPERATION_LABELS[item.operation]}される`;
    const title = entity?.title ?? or(item.entityName, '（データ）');
    const column = entity?.columns.find(({ key }) => key === item.column)?.label ?? item.column;
    return column && item.operation !== 'DELETE'
      ? `${title}が${column}${item.value.trim() && `「${item.value.trim()}」`}で${change}`
      : `${title}が${change}`;
  });
  const failures = draft.failures
    .filter((item) => item.situation.trim())
    .map((item) => `${item.situation.trim()}なら${or(item.screen, '（画面）')}へ`);
  return [
    `${or(draft.role, '（誰か）')}が、${or(draft.goal, '（したいこと）')}。`,
    `${or(draft.start, '（画面）')}から始めて、次がそろえば成功: ${conditions.join('、')}。`,
    failures.length > 0 ? `${failures.join('、')}移る。` : '',
  ].join('');
}

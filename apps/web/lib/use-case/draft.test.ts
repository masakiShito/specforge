import { createSampleProject } from '@specforge/document-schema';
import { compileSpec } from '@specforge/spec-runtime';
import { describe, expect, it } from 'vitest';

import { createFilledDocument } from '../document-editor/create-document';
import type { DocumentEditorState } from '../document-editor/create-document-state';
import { toRuntimeDocuments } from '../runtime/to-runtime';
import { describeDraft, fromDraft, newDraft, toDraft, type UseCaseDraft } from './draft';

const withoutIds = ({ conditions, failures, ...rest }: UseCaseDraft) => ({
  ...rest,
  conditions: conditions.map((item) => ({ ...item, id: 0 })),
  failures: failures.map((item) => ({ ...item, id: 0 })),
});

describe('use case draft', () => {
  const { project, values } = createSampleProject();
  const states = Object.fromEntries(
    project.documents.map((document) => [
      document.id,
      { document, fieldValues: values[document.id] } as DocumentEditorState,
    ])
  );
  const { screens, entities } = compileSpec(toRuntimeDocuments(project, states));

  it('keeps every sample use case the same through saving and reading', () => {
    const useCases = project.documents.filter(({ kind }) => kind === 'use-case');
    expect(useCases).toHaveLength(3);
    for (const document of useCases) {
      const draft = toDraft(project, states[document.id]!);
      const saved = createFilledDocument('use-case', [], draft.goal, fromDraft(draft, screens));
      expect(withoutIds(toDraft(project, saved))).toEqual(withoutIds(draft));
    }
  });

  it('links a screen that has a specification and keeps the name of one that has none', () => {
    const values = fromDraft({ ...newDraft(), start: ' 注文確認画面 ' }, screens);
    expect(values['start/screen']).toMatchObject({ kind: 'document' });
    expect(values['start/screenName']).toBeUndefined();
    const unknown = fromDraft({ ...newDraft(), start: '会員画面' }, screens);
    expect(unknown['start/screen']).toBeUndefined();
    expect(unknown['start/screenName']).toBe('会員画面');
  });

  it('reads back what has been written, with gaps in place of blanks', () => {
    expect(describeDraft(newDraft(), screens, entities)).toBe(
      '（誰か）が、（したいこと）。（画面）から始めて、次がそろえば成功: （画面）に着く。'
    );
  });
});

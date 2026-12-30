import { describe, expect, it } from 'vitest';
import { instantiateDocument, type DocumentKind } from '@specforge/document-schema';

import { apiDocumentToEditorState } from '../api/converters';
import { adoptDocuments } from './adopt-documents';
import { recoverLegacyContent, stateToContent } from './content';

const load = (content: Record<string, unknown>, kind: DocumentKind = 'screen-spec') =>
  apiDocumentToEditorState({
    id: 'doc-1',
    project_id: 'p',
    revision: 'r1',
    title: 'T',
    key: 't',
    kind,
    version: '1.0.0',
    order: 0,
    content,
    description: null,
  });

const PURPOSE = 'doc-1/overview/purpose';
const FIELDS = 'doc-1/screen-fields/screen-fields';

describe('saving and loading', () => {
  it('reads back what was saved, however often the document is loaded', () => {
    const state = load({});
    state.fieldValues[PURPOSE] = '目的';
    state.fieldValues[FIELDS] = [{ name: '氏名' }];
    const again = load(stateToContent(load(stateToContent(state))));
    expect(again.fieldValues).toMatchObject({ [PURPOSE]: '目的', [FIELDS]: [{ name: '氏名' }] });
  });

  it('keeps entries it does not recognize', () => {
    expect(stateToContent(load({ mystery: 1 }))).toMatchObject({ mystery: 1 });
  });
});

describe('content saved under generated ids', () => {
  // As written by the old version: the template numbered from 100, then again from 300.
  const legacy = {
    'fld-1000-102': '前の目的',
    'fld-1000-106': [{ name: '氏名' }],
    'fld-1001-126': [],
    'fld-1001-138': [],
    'fld-1001-150': [],
    'fld-90000-302': '新しい目的',
    'fld-90000-306': [],
    'fld-90000-326': [{ eventName: '送信' }],
  };

  it('is matched back to its fields, newest text first, without losing rows', () => {
    expect(load(legacy).fieldValues).toMatchObject({
      [PURPOSE]: '新しい目的',
      [FIELDS]: [{ name: '氏名' }],
      'doc-1/events/events': [{ eventName: '送信' }],
    });
  });

  it('is not guessed at when more than one field fits', () => {
    const document = instantiateDocument('screen-spec', 'doc-1');
    expect(recoverLegacyContent(document, { 'fld-1000-102': 'どれか' })).toEqual({});
  });

  it('does not come back after the field has been cleared', () => {
    const state = load(legacy);
    state.fieldValues[PURPOSE] = undefined;
    expect(load(stateToContent(state)).fieldValues[PURPOSE]).toBeUndefined();
  });
});

describe('adoptDocuments', () => {
  it('points references at the new ids', () => {
    const screen = load({
      'events/events': [
        { eventName: '送信', apiRef: { refId: 'api', kind: 'document', documentId: 'api' } },
        { eventName: '外部', apiRef: { refId: 'gone', kind: 'document', documentId: 'gone' } },
      ],
    });
    const api = { document: instantiateDocument('api-spec', 'api'), fieldValues: {} };
    const [adopted] = adoptDocuments([screen, api], (_, index) => `new-${index}`);
    expect(adopted!.fieldValues['new-0/events/events']).toMatchObject([
      { apiRef: { refId: 'new-1', documentId: 'new-1' } },
      { apiRef: { refId: 'gone' } },
    ]);
  });
});

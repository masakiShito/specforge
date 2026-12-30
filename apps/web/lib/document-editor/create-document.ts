import type { Document, DocumentKind } from '@specforge/document-schema';
import { instantiateDocument } from '@specforge/document-schema';

import {
  createDocumentState,
  type DocumentEditorState,
  type FieldValue,
} from './create-document-state';

/** Kinds offered in the document list. Use cases have a view of their own. */
export const creatableKinds: { kind: DocumentKind; label: string }[] = [
  { kind: 'screen-spec', label: '画面仕様書' },
  { kind: 'api-spec', label: 'API仕様書' },
  { kind: 'er-spec', label: 'ER設計書' },
  { kind: 'business-rule', label: '業務ルール' },
];

let idCounter = 0;

export function newDocumentId(): string {
  idCounter += 1;
  return `doc-${Date.now()}-${idCounter}`;
}

const DEFAULT_TITLES: Record<string, string> = {
  'screen-spec': '新しい画面仕様書',
  'api-spec': '新しいAPI仕様書',
  'er-spec': '新しいER設計書',
  'business-rule': '新しい業務ルール',
  'use-case': '新しいユースケース',
};

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function ensureUniqueTitle(baseTitle: string, existingDocs: Document[]): string {
  const used = new Set(existingDocs.map((doc) => doc.title));
  if (!used.has(baseTitle)) return baseTitle;

  let suffix = 2;
  while (used.has(`${baseTitle} ${suffix}`)) {
    suffix += 1;
  }
  return `${baseTitle} ${suffix}`;
}

function ensureUniqueKey(baseKey: string, existingDocs: Document[]): string {
  const used = new Set(existingDocs.map((doc) => doc.key));
  if (!used.has(baseKey)) return baseKey;

  let suffix = 2;
  while (used.has(`${baseKey}-${suffix}`)) {
    suffix += 1;
  }
  return `${baseKey}-${suffix}`;
}

/**
 * Create a new Document from a preset template.
 * Returns a document with unique IDs and a default title.
 */
export function createDocument(
  kind: DocumentKind,
  existingDocs: Document[] = [],
  title?: string
): Document {
  const docId = newDocumentId();
  const doc = instantiateDocument(kind, docId);
  const baseTitle = title?.trim() || DEFAULT_TITLES[kind] || `新しい${kind}`;
  doc.title = ensureUniqueTitle(baseTitle, existingDocs);
  doc.key = ensureUniqueKey(slugify(doc.title) || `${kind}-doc`, existingDocs);
  doc.version = '0.1.0';
  doc.required = true;

  return doc;
}

/** A new document with some values filled in, keyed by "sectionKey/fieldKey". */
export function createFilledDocument(
  kind: DocumentKind,
  existingDocs: Document[],
  title: string,
  values: Record<string, unknown>
): DocumentEditorState {
  const state = createDocumentState(createDocument(kind, existingDocs, title));
  for (const [key, value] of Object.entries(values)) {
    state.fieldValues[`${state.document.id}/${key}`] = value as FieldValue;
  }
  return state;
}

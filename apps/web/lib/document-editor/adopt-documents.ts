import {
  documentPresets,
  fieldStorageKey,
  instantiateDocument,
  type Document,
} from '@specforge/document-schema';

import { isReferenceValue, type ReferenceValue } from '../reference/model';
import {
  createDocumentState,
  type DocumentEditorState,
  type FieldValue,
} from './create-document-state';

/**
 * Bring imported documents onto the current templates under new ids.
 *
 * Values are matched by section and field key, and references between the
 * imported documents are pointed at the new ids.
 */
export function adoptDocuments(
  states: DocumentEditorState[],
  assignId: (document: Document, index: number) => string
): DocumentEditorState[] {
  const known = states.filter((state) => state.document.kind in documentPresets);
  const ids = new Map(
    known.map((state, index) => [state.document.id, assignId(state.document, index)])
  );

  return known.map((state) => {
    const source = state.document;
    const values = new Map<string, FieldValue>();
    for (const section of source.sections) {
      for (const field of section.fields) {
        values.set(fieldStorageKey(section.key, field.key), state.fieldValues[field.id]);
      }
    }

    const document: Document = {
      ...instantiateDocument(source.kind, ids.get(source.id)!),
      key: source.key,
      title: source.title,
      version: source.version,
    };
    const adopted = createDocumentState(document);
    for (const section of document.sections) {
      for (const field of section.fields) {
        const value = values.get(fieldStorageKey(section.key, field.key));
        if (value !== undefined && value !== null) {
          adopted.fieldValues[field.id] = remapReferences(value, ids);
        }
      }
    }
    return adopted;
  });
}

function remapReferences(value: FieldValue, ids: Map<string, string>): FieldValue {
  if (isReferenceValue(value)) return remapReference(value, ids);
  if (!Array.isArray(value)) return value;
  return value.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([key, cell]) => [
        key,
        isReferenceValue(cell) ? remapReference(cell, ids) : cell,
      ])
    )
  );
}

function remapReference(reference: ReferenceValue, ids: Map<string, string>): ReferenceValue {
  const documentId = ids.get(reference.documentId);
  if (!documentId) return reference;
  return {
    kind: reference.kind,
    rowKey: reference.rowKey,
    documentId,
    // Row references are "<document id>:<kind>:<row key>".
    refId: documentId + reference.refId.slice(reference.documentId.length),
  };
}

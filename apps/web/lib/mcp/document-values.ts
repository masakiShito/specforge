import {
  documentPresets,
  fieldStorageKey,
  type Document,
  type DocumentKind,
  type Field,
} from '@specforge/document-schema';

import type { DocumentEditorState } from '../document-editor/create-document-state';
import { isReferenceValue } from '../reference/model';

/** Something the caller wrote cannot be stored. The message says how to put it right. */
export class InvalidValueError extends Error {}

export const documentReference = (documentId: string) => ({
  refId: documentId,
  kind: 'document' as const,
  documentId,
});

/** What can be written in one kind of document, keyed the way values are read and written. */
export function describeTemplate(kind: DocumentKind) {
  return documentPresets[kind].sections.flatMap((section) =>
    section.fields.map((field) => ({
      key: fieldStorageKey(section.key, field.key),
      section: section.title,
      ...describeField(field),
    }))
  );
}

function describeField(field: Field): Record<string, unknown> {
  return {
    label: field.label,
    type: field.valueType,
    required: field.required,
    description: field.description,
    example: field.placeholder,
    options: field.options?.map(({ value, label }) => (value === label ? value : { value, label })),
    refersTo: field.reference?.constraint?.documentKinds,
    columns: field.table?.columns.map((column) => ({
      key: column.key,
      ...describeField(column),
    })),
  };
}

/** The filled-in values of a document. A reference to a document reads as that document's id. */
export function readValues({ document, fieldValues }: DocumentEditorState) {
  const plain = (value: unknown) => (isReferenceValue(value) ? value.documentId : value);
  return Object.fromEntries(
    document.sections.flatMap((section) =>
      section.fields.flatMap((field) => {
        const value = fieldValues[field.id];
        if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) {
          return [];
        }
        const rows = Array.isArray(value)
          ? value.map((row) =>
              Object.fromEntries(Object.entries(row).map(([key, cell]) => [key, plain(cell)]))
            )
          : plain(value);
        return [[fieldStorageKey(section.key, field.key), rows]];
      })
    )
  );
}

/** Check values against the template and turn them into what is stored. */
export function toContent(
  kind: DocumentKind,
  values: Record<string, unknown>,
  documents: Document[]
): Record<string, unknown> {
  const fields = fieldsByKey(kind);
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => {
      const field = fields.get(key);
      if (!field) throw unknownKey('項目', key, [...fields.keys()]);
      return [key, toStored(field, value, key, documents)];
    })
  );
}

function fieldsByKey(kind: DocumentKind): Map<string, Field> {
  return new Map(
    documentPresets[kind].sections.flatMap((section) =>
      section.fields.map((field) => [fieldStorageKey(section.key, field.key), field] as const)
    )
  );
}

const unknownKey = (what: string, key: string, known: string[]) =>
  new InvalidValueError(`${what}「${key}」はありません。使えるのは ${known.join(', ')} です`);

function toStored(field: Field, value: unknown, at: string, documents: Document[]): unknown {
  if (value === null || value === undefined || value === '') return null;
  const expect = (isValid: boolean, expected: string) => {
    if (!isValid) throw new InvalidValueError(`「${at}」には${expected}を入れてください`);
    return value;
  };

  switch (field.valueType) {
    case 'table':
      expect(Array.isArray(value), '行の配列');
      return (value as unknown[]).map((row, index) =>
        toStoredRow(field, row, `${at} ${index + 1}行目`, documents)
      );
    case 'number':
      return expect(typeof value === 'number', '数値');
    case 'boolean':
      return expect(typeof value === 'boolean', ' true か false ');
    case 'enum': {
      const options = field.options?.map((option) => option.value) ?? [];
      return expect(options.includes(value as string), ` ${options.join(', ')} のどれか`);
    }
    case 'reference': {
      const kinds = field.reference?.constraint?.documentKinds;
      const candidates = documents.filter((item) => !kinds || kinds.includes(item.kind));
      const target =
        candidates.find((item) => item.id === value) ??
        candidates.find((item) => item.title === value);
      if (!target) {
        throw new InvalidValueError(
          `「${at}」の「${String(value)}」にあたる設計書（${kinds?.join(', ') ?? '全種類'}）がありません。設計書のidか題名を入れてください`
        );
      }
      return documentReference(target.id);
    }
    default:
      return expect(typeof value === 'string', '文字列');
  }
}

function toStoredRow(field: Field, row: unknown, at: string, documents: Document[]) {
  if (typeof row !== 'object' || row === null || Array.isArray(row)) {
    throw new InvalidValueError(`「${at}」には、列の名前と値の組を入れてください`);
  }
  const columns = new Map(field.table?.columns.map((column) => [column.key, column]));
  return Object.fromEntries(
    Object.entries(row).flatMap(([key, cell]) => {
      const column = columns.get(key);
      if (!column) throw unknownKey(`${at}の列`, key, [...columns.keys()]);
      const stored = toStored(column, cell, `${at} ${key}`, documents);
      return stored === null ? [] : [[key, stored]];
    })
  );
}

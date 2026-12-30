import { fieldStorageKey, type Document, type DocumentKind } from '@specforge/document-schema';

import type { DocumentEditorState, FieldValue } from './create-document-state';

type Content = Record<string, unknown>;

/**
 * Position of each field in the ids that earlier versions generated
 * ("fld-<time>-<counter>"). Those ids were new on every load, so values saved
 * under them could no longer be found. The counter ran through a template in a
 * fixed order, which lets us work out which field a value belonged to.
 *
 * These numbers describe the old templates. Do not update them.
 */
const LEGACY_POSITIONS: Partial<Record<DocumentKind, Record<string, number>>> = {
  'screen-spec': {
    'overview/purpose': 2,
    'usage-scenario/main-scenario': 4,
    'screen-fields/screen-fields': 6,
    'events/events': 26,
    'messages/messages': 38,
    'api-connections/api-connections': 50,
  },
  'api-spec': {
    'overview/purpose': 2,
    'endpoint-basic/endpoint': 4,
    'endpoint-basic/httpMethod': 5,
    'endpoint-basic/authRequired': 11,
    'endpoint-basic/summary': 12,
    'request-parameters/request-parameters': 14,
    'response-parameters/response-parameters': 28,
    'error-responses/error-responses': 41,
    'processing-flow/processingFlow': 49,
  },
  'er-spec': {
    'overview/purpose': 2,
    'overview/scope': 3,
    'entities/entities': 5,
    'attributes/attributes': 17,
    'relationships/relationships': 38,
    'indexes/indexes': 56,
  },
  'business-rule': {
    'overview/purpose': 2,
    'overview/scope': 3,
    'overview/stakeholders': 4,
    'conditions/conditions': 6,
    'rules/rules': 14,
    'exceptions/exceptions': 35,
    'validations/validations': 45,
  },
};

const LEGACY_ID = /^fld-(\d+)-(\d+)$/;

/**
 * Match values saved under generated ids to fields.
 *
 * Each load numbered the whole template afresh, so values saved in one session
 * share a starting number. A group is recovered only when exactly one starting
 * number fits; anything ambiguous is left alone rather than guessed.
 */
export function recoverLegacyContent(document: Document, content: Content): Content {
  const positions = Object.entries(LEGACY_POSITIONS[document.kind] ?? {});
  const span = Math.max(0, ...positions.map(([, position]) => position));
  const isTable = new Map(
    document.sections.flatMap((section) =>
      section.fields.map(
        (field) => [fieldStorageKey(section.key, field.key), field.valueType === 'table'] as const
      )
    )
  );

  const entries = Object.entries(content)
    .flatMap(([id, value]) => {
      const match = LEGACY_ID.exec(id);
      return match ? [{ time: Number(match[1]), counter: Number(match[2]), value }] : [];
    })
    .sort((a, b) => a.time - b.time || a.counter - b.counter);

  const groups: (typeof entries)[] = [];
  for (const entry of entries) {
    const group = groups.at(-1);
    const first = group?.[0];
    const isSameLoad =
      first && entry.time - first.time < 1000 && Math.abs(entry.counter - first.counter) <= span;
    if (isSameLoad) group!.push(entry);
    else groups.push([entry]);
  }

  const recovered: Content = {};
  for (const group of groups) {
    const fits = positions
      .map(([, position]) => group[0]!.counter - position)
      .map((start) =>
        group.map((entry) => {
          const key = positions.find(([, position]) => start + position === entry.counter)?.[0];
          return key && isTable.get(key) === Array.isArray(entry.value)
            ? ([key, entry.value] as const)
            : undefined;
        })
      )
      .filter((candidate) => candidate.every((item) => item !== undefined));
    if (fits.length !== 1) continue;
    for (const [key, value] of fits[0] as (readonly [string, unknown])[]) {
      // An empty table is only a default; it must not hide rows from another session.
      if (Array.isArray(value) && value.length === 0 && key in recovered) continue;
      recovered[key] = value;
    }
  }
  return recovered;
}

/** Stored content → field values keyed by the ids of this document. */
export function contentToFieldValues(
  document: Document,
  content: Content
): Record<string, FieldValue> {
  const recovered = recoverLegacyContent(document, content);
  const values: Record<string, FieldValue> = {};
  for (const section of document.sections) {
    for (const field of section.fields) {
      const key = fieldStorageKey(section.key, field.key);
      // Once saved under its own key, a field no longer falls back: null means "cleared".
      const value = key in content ? content[key] : recovered[key];
      if (value !== undefined && value !== null) values[field.id] = value as FieldValue;
    }
  }
  return values;
}

/** Editor state → stored content, keyed so that it can be read back at any time. */
export function stateToContent({
  document,
  fieldValues,
  extraContent,
}: DocumentEditorState): Content {
  const content: Content = { ...extraContent };
  for (const section of document.sections) {
    for (const field of section.fields) {
      content[fieldStorageKey(section.key, field.key)] = fieldValues[field.id] ?? null;
    }
  }
  return content;
}

/** The stored form of only the given fields. */
export function changedContent(state: DocumentEditorState, fieldIds: Set<string>): Content {
  return Object.fromEntries(
    state.document.sections.flatMap((section) =>
      section.fields
        .filter((field) => fieldIds.has(field.id))
        .map((field) => [
          fieldStorageKey(section.key, field.key),
          state.fieldValues[field.id] ?? null,
        ])
    )
  );
}

/** Stored entries that belong to no known field. Kept as they are when saving. */
export function unknownContent(document: Document, content: Content): Content {
  const known = new Set(
    document.sections.flatMap((section) =>
      section.fields.map((field) => fieldStorageKey(section.key, field.key))
    )
  );
  return Object.fromEntries(Object.entries(content).filter(([key]) => !known.has(key)));
}

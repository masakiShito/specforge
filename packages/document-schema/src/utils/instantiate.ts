import type { Document } from '../core/document';
import type { DocumentKind } from '../enums/document-kind';
import { apiSpecPreset } from '../presets/api-spec';
import { businessRulePreset } from '../presets/business-rule';
import { erSpecPreset } from '../presets/er-spec';
import { screenSpecPreset } from '../presets/screen-spec';
import { useCasePreset } from '../presets/use-case';

export const documentPresets: Record<DocumentKind, Document> = {
  'screen-spec': screenSpecPreset,
  'api-spec': apiSpecPreset,
  'er-spec': erSpecPreset,
  'business-rule': businessRulePreset,
  'use-case': useCasePreset,
};

/**
 * Build a document from its preset.
 *
 * Every id is derived from the document id and the schema keys. Field values are
 * looked up by field id, so ids must come out the same each time a document is
 * loaded. Random ids here would orphan everything the user has saved.
 */
export function instantiateDocument(kind: DocumentKind, documentId: string): Document {
  const preset = documentPresets[kind];
  if (!preset) throw new Error(`Unknown document kind: ${kind}`);

  return {
    ...preset,
    id: documentId,
    key: `${preset.key}-${documentId}`,
    sections: preset.sections.map((section) => {
      const sectionId = `${documentId}/${section.key}`;
      return {
        ...section,
        id: sectionId,
        fields: section.fields.map((field) => {
          const fieldId = `${sectionId}/${field.key}`;
          return {
            ...field,
            id: fieldId,
            table: field.table && {
              ...field.table,
              id: `${fieldId}/table`,
              columns: field.table.columns.map((column) => ({
                ...column,
                id: `${fieldId}/${column.key}`,
              })),
              defaultRows: [],
            },
          };
        }),
      };
    }),
  };
}

/** Storage key of a field: independent of the document id. */
export function fieldStorageKey(sectionKey: string, fieldKey: string): string {
  return `${sectionKey}/${fieldKey}`;
}

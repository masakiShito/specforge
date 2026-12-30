import {
  createSampleProject,
  instantiateDocument,
  type Document,
} from '@specforge/document-schema';

import { applyFix, documentFromFix } from './apply-fix';
import type { Fix, Row, RuntimeDocument } from './types';

/** The bundled sample, in the shape the runtime reads. For tests. */
export function sampleDocuments(): RuntimeDocument[] {
  const { project, values } = createSampleProject();
  return project.documents.map((document) => flatten(document, values[document.id] ?? {}));
}

function flatten(document: Document, values: Record<string, unknown>): RuntimeDocument {
  return {
    id: document.id,
    kind: document.kind,
    title: document.title,
    fields: document.sections.flatMap((section) =>
      section.fields.map((field) => ({
        sectionId: section.id,
        sectionKey: section.key,
        fieldId: field.id,
        fieldKey: field.key,
        value: values[field.id],
      }))
    ),
  };
}

/** Set one value, addressed as "documentId/sectionKey/fieldKey". */
export function setValue(
  documents: RuntimeDocument[],
  fieldId: string,
  value: unknown
): RuntimeDocument[] {
  return documents.map((document) => ({
    ...document,
    fields: document.fields.map((field) =>
      field.fieldId === fieldId ? { ...field, value } : field
    ),
  }));
}

export function editRows(
  documents: RuntimeDocument[],
  fieldId: string,
  edit: (rows: Row[]) => Row[]
): RuntimeDocument[] {
  return documents.map((document) => ({
    ...document,
    fields: document.fields.map((field) =>
      field.fieldId === fieldId ? { ...field, value: edit((field.value as Row[]) ?? []) } : field
    ),
  }));
}

export function answer(
  documents: RuntimeDocument[],
  fix: Fix,
  answers: Record<string, string>
): RuntimeDocument[] {
  if (!fix.creates) {
    return editRows(documents, fix.fieldId, (rows) => applyFix(rows, fix, answers));
  }
  const { kind, title, values } = documentFromFix(fix.creates, answers);
  const id = `created-${documents.length}`;
  const created = flatten(
    { ...instantiateDocument(kind, id), title },
    Object.fromEntries(Object.entries(values).map(([key, value]) => [`${id}/${key}`, value]))
  );
  return editRows([...documents, created], fix.fieldId, (rows) => applyFix(rows, fix, answers, id));
}

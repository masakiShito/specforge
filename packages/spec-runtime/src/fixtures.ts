import { createSampleProject } from '@specforge/document-schema';

import { applyFix } from './apply-fix';
import type { Fix, Row, RuntimeDocument } from './types';

/** The bundled sample, in the shape the runtime reads. For tests. */
export function sampleDocuments(): RuntimeDocument[] {
  const { project, values } = createSampleProject();
  return project.documents.map((document) => ({
    id: document.id,
    kind: document.kind,
    title: document.title,
    fields: document.sections.flatMap((section) =>
      section.fields.map((field) => ({
        sectionId: section.id,
        sectionKey: section.key,
        fieldId: field.id,
        fieldKey: field.key,
        value: values[document.id]?.[field.id],
      }))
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
  return editRows(documents, fix.fieldId, (rows) => applyFix(rows, fix, answers));
}

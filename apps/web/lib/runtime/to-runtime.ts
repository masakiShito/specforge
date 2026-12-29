import type { Project } from '@specforge/document-schema';
import type { RuntimeDocument } from '@specforge/spec-runtime';

import type { DocumentEditorState } from '../document-editor/create-document-state';

/** Flatten the project into what the runtime executes. */
export function toRuntimeDocuments(
  project: Project,
  states: Record<string, DocumentEditorState>
): RuntimeDocument[] {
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
        value: states[document.id]?.fieldValues[field.id],
      }))
    ),
  }));
}

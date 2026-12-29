import { createSampleProject } from '@specforge/document-schema';
import { compileSpec } from '@specforge/spec-runtime';
import { describe, expect, it } from 'vitest';

import { exportProjectToJson } from '../export/json-export';
import { importProjectFromJson } from '../export/json-import';
import { toRuntimeDocuments } from '../runtime/to-runtime';
import { adoptDocuments } from './adopt-documents';
import type { DocumentEditorState, FieldValue } from './create-document-state';

describe('adoptDocuments', () => {
  it('points references at the new documents after an export and import', () => {
    const { project, values } = createSampleProject();
    const states: Record<string, DocumentEditorState> = Object.fromEntries(
      project.documents.map((document) => [
        document.id,
        { document, fieldValues: values[document.id] as Record<string, FieldValue> },
      ])
    );
    const exported = exportProjectToJson(project, Object.values(states));
    if (!exported.success) throw new Error(exported.error);
    const imported = importProjectFromJson(exported.data);
    if (!imported.success) throw new Error(imported.error);

    const adopted = adoptDocuments(imported.data.documentStates, (_, index) => `new-${index}`);

    const oldIds = project.documents.map((document) => document.id);
    const text = JSON.stringify(adopted);
    expect(oldIds.filter((id) => text.includes(id))).toEqual([]);
    const adoptedProject = { ...project, documents: adopted.map((state) => state.document) };
    const adoptedStates = Object.fromEntries(adopted.map((state) => [state.document.id, state]));
    expect(compileSpec(toRuntimeDocuments(adoptedProject, adoptedStates)).coverage).toEqual(
      compileSpec(toRuntimeDocuments(project, states)).coverage
    );
  });
});

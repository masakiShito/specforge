export type { Project } from './core/project';
export type { Document } from './core/document';
export type { Section } from './core/section';
export type { Field, FieldOption } from './core/field';
export type { Table, TableRowValue } from './core/table';
export type { Reference } from './core/reference';

export { documentKinds } from './enums/document-kind';
export type { DocumentKind } from './enums/document-kind';
export { fieldValueTypes } from './enums/field-value-type';
export type { FieldValueType } from './enums/field-value-type';
export { referenceKinds } from './enums/reference-kind';
export type { ReferenceKind } from './enums/reference-kind';

export { screenSpecPreset } from './presets/screen-spec';
export { apiSpecPreset } from './presets/api-spec';
export { erSpecPreset } from './presets/er-spec';
export { businessRulePreset } from './presets/business-rule';
export { useCasePreset } from './presets/use-case';

export { documentPresets, instantiateDocument, fieldStorageKey } from './utils/instantiate';
export { createSampleProject } from './samples/sample-order-project';
export type { SampleProject } from './samples/sample-order-project';

export {
  isProject,
  isDocument,
  normalizeProjectData,
  safeNormalizeProjectData,
} from './utils/normalize';
export type { NormalizeError } from './utils/normalize';

// Result type utilities
export { ok, err, isOk, isErr, unwrap, unwrapOr, map, mapErr, andThen } from './utils/result';
export type { Result, Ok, Err } from './utils/result';

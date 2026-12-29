import type { Project, Document } from '@specforge/document-schema';
import { isProject, isDocument } from '@specforge/document-schema';
import type { DocumentEditorState, FieldValue } from '../document-editor/create-document-state';
import type { ProjectExportData, DocumentExportData, ImportResponse } from './types';

const SUPPORTED_VERSIONS = ['1.0.0'];

/**
 * Import project from JSON string
 */
export function importProjectFromJson(
  jsonString: string
): ImportResponse<{ project: Project; documentStates: DocumentEditorState[] }> {
  try {
    const parsed = JSON.parse(jsonString);
    const validation = validateProjectImportData(parsed);

    if (!validation.valid) {
      return {
        success: false,
        error: 'Invalid project data',
        details: validation.errors,
      };
    }

    const exportData = parsed as ProjectExportData;

    // The ids stay as they are: whoever adds these to a project assigns new ones and
    // points the references between the documents at them (see adoptDocuments).
    return {
      success: true,
      data: { project: exportData.project, documentStates: exportData.documentStates },
    };
  } catch (error) {
    return {
      success: false,
      error: `Failed to parse JSON: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/**
 * Import single document from JSON string
 */
export function importDocumentFromJson(
  jsonString: string
): ImportResponse<{ document: Document; fieldValues: Record<string, FieldValue> }> {
  try {
    const parsed = JSON.parse(jsonString);
    const validation = validateDocumentImportData(parsed);

    if (!validation.valid) {
      return {
        success: false,
        error: 'Invalid document data',
        details: validation.errors,
      };
    }

    const exportData = parsed as DocumentExportData;

    return {
      success: true,
      data: { document: exportData.document, fieldValues: exportData.fieldValues ?? {} },
    };
  } catch (error) {
    return {
      success: false,
      error: `Failed to parse JSON: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validate import data structure
 */
export function validateImportData(data: unknown): ValidationResult {
  const errors: string[] = [];

  if (!data || typeof data !== 'object') {
    return { valid: false, errors: ['Data must be an object'] };
  }

  const obj = data as Record<string, unknown>;

  // Check version
  if (!obj.version || typeof obj.version !== 'string') {
    errors.push('Missing or invalid version');
  } else if (!SUPPORTED_VERSIONS.includes(obj.version)) {
    errors.push(`Unsupported version: ${obj.version}. Supported: ${SUPPORTED_VERSIONS.join(', ')}`);
  }

  // Check if it's a project or document export
  if ('project' in obj) {
    return validateProjectImportData(data);
  } else if ('document' in obj) {
    return validateDocumentImportData(data);
  }

  errors.push("Data must contain either 'project' or 'document'");
  return { valid: false, errors };
}

function validateProjectImportData(data: unknown): ValidationResult {
  const errors: string[] = [];

  if (!data || typeof data !== 'object') {
    return { valid: false, errors: ['Data must be an object'] };
  }

  const obj = data as Record<string, unknown>;

  // Check version
  if (!obj.version || typeof obj.version !== 'string') {
    errors.push('Missing or invalid version');
  } else if (!SUPPORTED_VERSIONS.includes(obj.version)) {
    errors.push(`Unsupported version: ${obj.version}`);
  }

  // Check project
  if (!obj.project) {
    errors.push('Missing project data');
  } else if (!isProject(obj.project)) {
    errors.push('Invalid project structure');
  }

  // Check documentStates
  if (!Array.isArray(obj.documentStates)) {
    errors.push('Missing or invalid documentStates array');
  } else {
    for (let i = 0; i < obj.documentStates.length; i++) {
      const state = obj.documentStates[i];
      if (!state || typeof state !== 'object') {
        errors.push(`documentStates[${i}] is not an object`);
      } else if (!isDocument((state as Record<string, unknown>).document)) {
        errors.push(`documentStates[${i}].document is invalid`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

function validateDocumentImportData(data: unknown): ValidationResult {
  const errors: string[] = [];

  if (!data || typeof data !== 'object') {
    return { valid: false, errors: ['Data must be an object'] };
  }

  const obj = data as Record<string, unknown>;

  // Check version
  if (!obj.version || typeof obj.version !== 'string') {
    errors.push('Missing or invalid version');
  } else if (!SUPPORTED_VERSIONS.includes(obj.version)) {
    errors.push(`Unsupported version: ${obj.version}`);
  }

  // Check document
  if (!obj.document) {
    errors.push('Missing document data');
  } else if (!isDocument(obj.document)) {
    errors.push('Invalid document structure');
  }

  // Check fieldValues
  if (obj.fieldValues && typeof obj.fieldValues !== 'object') {
    errors.push('Invalid fieldValues structure');
  }

  return { valid: errors.length === 0, errors };
}

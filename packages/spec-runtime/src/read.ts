import type { Row, RuntimeDocument, SourceRef } from './types';

/** A table row together with its position in the document it came from. */
export interface LocatedRow {
  row: Row;
  source: SourceRef;
}

export function text(row: Row, key: string): string {
  const value = row[key];
  if (typeof value === 'string') return value.trim();
  return typeof value === 'number' ? String(value) : '';
}

export function referenceId(row: Row, key: string): string | undefined {
  const value = row[key];
  if (typeof value !== 'object' || value === null) return undefined;
  const id = (value as Record<string, unknown>)['documentId'];
  return typeof id === 'string' && id ? id : undefined;
}

export function fieldSource(document: RuntimeDocument, key: string): SourceRef {
  const field = document.fields.find((item) => `${item.sectionKey}/${item.fieldKey}` === key);
  return {
    documentId: document.id,
    sectionId: field?.sectionId ?? '',
    fieldId: field?.fieldId ?? '',
  };
}

export function fieldText(document: RuntimeDocument, key: string): string {
  const field = document.fields.find((item) => `${item.sectionKey}/${item.fieldKey}` === key);
  return typeof field?.value === 'string' ? field.value.trim() : '';
}

export function fieldReference(document: RuntimeDocument, key: string): string | undefined {
  const field = document.fields.find((item) => `${item.sectionKey}/${item.fieldKey}` === key);
  return referenceId({ value: field?.value }, 'value');
}

export function fieldFlag(document: RuntimeDocument, key: string): boolean {
  return (
    document.fields.find((item) => `${item.sectionKey}/${item.fieldKey}` === key)?.value === true
  );
}

/** Rows of a table, skipping blank ones but keeping their original positions. */
export function tableRows(document: RuntimeDocument, key: string): LocatedRow[] {
  const field = document.fields.find((item) => `${item.sectionKey}/${item.fieldKey}` === key);
  if (!field || !Array.isArray(field.value)) return [];
  const source = fieldSource(document, key);
  return (field.value as Row[]).flatMap((row, rowIndex) => {
    const blank = Object.values(row ?? {}).every(
      (cell) => cell === undefined || cell === null || cell === ''
    );
    return blank ? [] : [{ row, source: { ...source, rowIndex } }];
  });
}

/** Compare names across conventions: totalAmount, total_amount and Total-Amount are one name. */
export function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[\s_\-./]/g, '');
}

export function sameName(a: string, b: string): boolean {
  const left = normalizeName(a);
  return left !== '' && left === normalizeName(b);
}

/** Parse "status = 'confirmed'; total = sum" into a name → meaning map. */
export function parseMapping(value: string): Map<string, string> {
  const result = new Map<string, string>();
  for (const part of value.split(/[;；\n]/)) {
    const separator = part.search(/[=＝]/);
    if (separator < 1) continue;
    const meaning = part.slice(separator + 1).trim();
    if (meaning) result.set(normalizeName(part.slice(0, separator)), meaning);
  }
  return result;
}

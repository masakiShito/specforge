import type { Fix, Hole, NewDocument, Row } from './types';

const documentReference = (documentId: string) => ({
  refId: documentId,
  kind: 'document',
  documentId,
});

/** Write an answer into the rows of the table the fix points at. */
export function applyFix(
  rows: Row[],
  fix: Fix,
  answers: Record<string, string>,
  createdDocumentId?: string
): Row[] {
  const { write, creates } = fix;
  if (!write) return rows;
  if (write.op === 'append-row') {
    const row: Row = { ...write.row };
    for (const input of fix.inputs) {
      const value = (answers[input.key] ?? '').trim();
      if (creates?.inputs.some((item) => item.input === input.key)) continue;
      row[input.key] = input.type === 'reference' ? documentReference(value) : value;
    }
    if (creates?.linkColumn && createdDocumentId) {
      row[creates.linkColumn] = documentReference(createdDocumentId);
    }
    return [...rows, row];
  }

  const answer = (answers['value'] ?? '').trim();
  return rows.map((row, index) => {
    if (index !== write.rowIndex) return row;
    if (write.op === 'add-mapping') {
      const current = typeof row[write.columnKey] === 'string' ? String(row[write.columnKey]) : '';
      const addition = `${write.name} = ${answer.replace(/[;；\n]/g, '、')}`;
      return {
        ...row,
        [write.columnKey]: current.trim() ? `${current.trim()}; ${addition}` : addition,
      };
    }
    const isReference = fix.inputs[0]?.type === 'reference';
    return {
      ...row,
      [write.columnKey]: isReference ? documentReference(answer) : answer,
    };
  });
}

/** Whether every input of a fix has been answered. */
export function isAnswered(fix: Fix, answers: Record<string, string>): boolean {
  return fix.inputs.every((input) => (answers[input.key] ?? '').trim() !== '');
}

/** Record that a question is deliberately left out, with the reason. */
export function waiveHole(decisions: Row[], hole: Hole, reason: string): Row[] {
  return [
    ...decisions.filter((row) => row['holeId'] !== hole.id),
    { question: hole.question, reason: reason.trim(), holeId: hole.id },
  ];
}

/** The document an answer adds: its kind, title and values keyed by "sectionKey/fieldKey". */
export function documentFromFix(
  creates: NewDocument,
  answers: Record<string, string>
): Pick<NewDocument, 'kind' | 'title' | 'values'> {
  const given = (key: string) => (answers[key] ?? '').trim();
  return {
    kind: creates.kind,
    title: creates.title.replace(/\{(\w+)\}/g, (_, key: string) => given(key)),
    values: {
      ...creates.values,
      ...Object.fromEntries(
        creates.inputs.flatMap(({ input, field }) => (field ? [[field, given(input)]] : []))
      ),
    },
  };
}

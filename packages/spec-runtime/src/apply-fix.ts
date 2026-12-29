import type { Fix, Hole, Row } from './types';

/** Write an answer into the rows of the table the fix points at. */
export function applyFix(rows: Row[], fix: Fix, answers: Record<string, string>): Row[] {
  const { write } = fix;
  if (write.op === 'append-row') return [...rows, { ...write.row, ...trimmed(answers) }];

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
      [write.columnKey]: isReference
        ? { refId: answer, kind: 'document', documentId: answer }
        : answer,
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

function trimmed(answers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(answers).map(([key, value]) => [key, value.trim()]));
}

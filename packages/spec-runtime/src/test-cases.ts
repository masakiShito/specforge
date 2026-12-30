import { describeRule } from './rules';
import type { SpecModel, SpecPath } from './types';

export interface TestCase {
  number: number;
  screen: string;
  operation: string;
  situation: string;
  dataCheck: string;
  expected: string;
  state: '確定' | '未確定' | '対象外';
  note: string;
}

const STATES = { through: '確定', blocked: '未確定', waived: '対象外' } as const;

/** Every path is one integration test. Paths with open questions are listed as undecided. */
export function toTestCases(model: SpecModel): TestCase[] {
  return model.paths.map((path, index) => {
    const open = path.holes.filter((hole) => hole.waivedReason === undefined);
    const waived = path.holes.filter((hole) => hole.waivedReason !== undefined);
    return {
      number: index + 1,
      screen: path.screenTitle,
      operation: path.eventName,
      situation: situationOf(model, path),
      dataCheck: path.steps
        .flatMap(({ change }) =>
          change && change.operation !== 'SELECT'
            ? [
                `${change.entity}: ${change.operation}${change.columns.length ? ` (${change.columns.map((column) => column.key).join(', ')})` : ''}`,
              ]
            : []
        )
        .join('\n'),
      expected: path.steps
        .filter((step) => !step.hole)
        .flatMap((step) => {
          if (step.message) return [`「${step.message.text}」と表示`];
          return step.station === 'result' ? [step.title] : [];
        })
        .join('\n'),
      state: STATES[path.status],
      note: [
        ...open.map((hole) => `未決: ${hole.question}`),
        ...waived.map((hole) => `扱わない: ${hole.question}（${hole.waivedReason}）`),
      ].join('\n'),
    };
  });
}

function situationOf(model: SpecModel, path: SpecPath): string {
  if (path.outcome.kind !== 'invalid') return path.outcome.label;
  const screen = model.screens.find((item) => item.id === path.screenId);
  const rules = (screen?.constraints ?? []).map(
    (constraint) => `${constraint.fieldName}: ${describeRule(constraint.rule)}`
  );
  return `${path.outcome.label}\n${[...new Set(rules)].join('\n')}`;
}

export function testCasesToCsv(cases: TestCase[]): string {
  const header = ['No', '画面', '操作', '状況', 'データの確認', '期待結果', '状態', '備考'];
  const rows = cases.map((item) => [
    String(item.number),
    item.screen,
    item.operation,
    item.situation,
    item.dataCheck,
    item.expected,
    item.state,
    item.note,
  ]);
  return [header, ...rows].map((row) => row.map(escapeCell).join(',')).join('\r\n');
}

function escapeCell(value: string): string {
  // Spreadsheets run cells that start with these characters as formulas.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

import { describe, expect, it } from 'vitest';

import { waiveHole } from './apply-fix';
import { compileSpec } from './compile';
import { answer, editRows, sampleDocuments } from './fixtures';
import { openQuestions } from './questions';
import { testCasesToCsv, toTestCases } from './test-cases';
import type { RuntimeDocument, SpecModel } from './types';

const SUBMIT = '注文を確定する';

function pathOf(model: SpecModel, event: string, outcome: string) {
  const path = model.paths.find((item) => item.eventName === event && item.outcome.key === outcome);
  if (!path) throw new Error(`no path: ${event} / ${outcome}`);
  return path;
}

function holesOf(model: SpecModel, event: string, outcome: string) {
  return pathOf(model, event, outcome).holes.map((hole) => hole.id);
}

const without = (documents: RuntimeDocument[], kind: string) =>
  documents.filter((document) => document.kind !== kind);

describe('compileSpec', () => {
  it('plays every event to every ending the documents describe', () => {
    const model = compileSpec(sampleDocuments());
    const outcomes = model.paths
      .filter((path) => path.eventName === SUBMIT)
      .map((path) => path.outcome.key);
    expect(outcomes).toEqual([
      'success',
      'invalid',
      '400',
      '402',
      '409',
      'network',
      'expired',
      'double',
    ]);
    expect(model.coverage.total).toBe(model.paths.length);
  });

  it('follows a stated link to its message', () => {
    const path = pathOf(compileSpec(sampleDocuments()), SUBMIT, '409');
    expect(path.status).toBe('through');
    expect(path.steps.at(-1)).toMatchObject({ inferred: false, message: { type: 'error' } });
  });

  it('marks a link guessed from wording as inferred', () => {
    const path = pathOf(compileSpec(sampleDocuments()), SUBMIT, 'invalid');
    const card = path.steps.find((step) => step.title.startsWith('カード番号'));
    expect(card?.inferred).toBe(true);
  });

  it('asks where a required parameter comes from, unless a prior response supplies it', () => {
    const holes = holesOf(compileSpec(sampleDocuments()), SUBMIT, 'success');
    expect(holes).toContain('sample-order-api|param|addressId');
    expect(holes).not.toContain('sample-order-api|param|cartId');
  });

  it('asks for NOT NULL columns nothing fills, but not for keys, defaults, parents or the user', () => {
    const holes = holesOf(compileSpec(sampleDocuments()), SUBMIT, 'success');
    expect(holes.filter((id) => id.includes('|column|'))).toEqual([
      'sample-order-api|column|orders.total_amount',
    ]);
  });

  it('asks about displayed values with no source, also on a screen with no load event', () => {
    const model = compileSpec(sampleDocuments());
    expect(holesOf(model, '初期表示', 'success')).toEqual(['field|deliveryDate']);
    // orderId is carried over from the screen before.
    expect(holesOf(model, '画面を開く', 'success')).toEqual(['field|earnedPoints']);
  });

  it('skips data questions when there is no ER document', () => {
    const documents = editRows(
      without(sampleDocuments(), 'er-spec'),
      'sample-order-api/data-access/data-access',
      () => []
    );
    const holes = holesOf(compileSpec(documents), SUBMIT, 'success');
    expect(holes).toEqual(['sample-order-api|param|addressId']);
  });

  it('asks which API to call when the target is unknown', () => {
    const model = compileSpec(without(sampleDocuments(), 'api-spec'));
    expect(pathOf(model, SUBMIT, 'success').holes[0]?.kind).toBe('api-undecided');
  });

  it('flags a placeholder that nothing fills', () => {
    const documents = editRows(
      sampleDocuments(),
      'sample-order-confirm/messages/messages',
      (rows) => [
        ...rows,
        {
          messageType: 'info',
          eventName: SUBMIT,
          outcome: 'success',
          messageText: '{orderId} {pointz}',
        },
      ]
    );
    const holes = holesOf(compileSpec(documents), SUBMIT, 'success');
    expect(holes.filter((id) => id.includes('placeholder'))).toEqual([
      `${SUBMIT}|placeholder|pointz`,
    ]);
  });

  it('copes with an empty project and blank documents', () => {
    expect(compileSpec([]).coverage).toEqual({ total: 0, through: 0, blocked: 0, waived: 0 });
    const blank = sampleDocuments().map((document) => ({
      ...document,
      fields: document.fields.map((field) => ({ ...field, value: undefined })),
    }));
    expect(compileSpec(blank).paths).toEqual([]);
  });
});

describe('closing holes', () => {
  it('reaches full coverage by answering every question once', () => {
    let documents = sampleDocuments();
    const total = compileSpec(documents).coverage.total;
    for (let guard = 0; guard < 50; guard += 1) {
      const [next] = compileSpec(documents).holes;
      if (!next) break;
      const fix = next.hole.fixes[0]!;
      const answers = Object.fromEntries(
        fix.inputs.map((input) => [input.key, input.options?.[0]?.value ?? '決めた内容'])
      );
      documents = answer(documents, fix, answers);
      const after = compileSpec(documents);
      expect(
        after.holes.some(
          (entry) => entry.hole.id === next.hole.id && entry.screenId === next.screenId
        )
      ).toBe(false);
    }
    expect(compileSpec(documents).coverage).toEqual({
      total,
      through: total,
      blocked: 0,
      waived: 0,
    });
  });

  it('answers a lost connection once for every event on the screen', () => {
    const documents = sampleDocuments();
    const hole = pathOf(compileSpec(documents), SUBMIT, 'network').holes[0]!;
    const model = compileSpec(answer(documents, hole.fixes[0]!, { messageText: '通信できません' }));
    expect(pathOf(model, SUBMIT, 'network').status).toBe('through');
    expect(pathOf(model, '初期表示', 'network').status).toBe('through');
  });

  it('keeps what a mapping cell already says', () => {
    const documents = sampleDocuments();
    const hole = pathOf(compileSpec(documents), SUBMIT, 'success').holes.find(
      (item) => item.kind === 'column-unsourced'
    )!;
    const model = compileSpec(answer(documents, hole.fixes[0]!, { value: 'a; b' }));
    const change = pathOf(model, SUBMIT, 'success').steps.find((step) => step.change)?.change;
    expect(change?.columns.map(({ key, origin }) => [key, origin])).toEqual(
      expect.arrayContaining([
        ['status', { kind: 'stated', text: "'confirmed'" }],
        ['total_amount', { kind: 'stated', text: 'a、 b' }],
      ])
    );
  });

  it('counts a waived question separately from an answered one', () => {
    const documents = sampleDocuments();
    const hole = pathOf(compileSpec(documents), SUBMIT, 'double').holes[0]!;
    const model = compileSpec(
      editRows(documents, 'sample-order-confirm/decisions/decisions', (rows) =>
        waiveHole(rows, hole, '共通部品で防ぐ')
      )
    );
    expect(pathOf(model, SUBMIT, 'double').status).toBe('waived');
    expect(model.coverage.waived).toBe(1);
  });
});

describe('a question shared by a whole screen', () => {
  const setAside = (holeId: string) =>
    compileSpec(
      editRows(sampleDocuments(), 'sample-order-confirm/decisions/decisions', () => [
        { question: '通信', reason: '共通部品', holeId },
      ])
    );

  it('is asked once, and set aside once', () => {
    const { holes } = compileSpec(sampleDocuments());
    const lost = holes.filter(({ hole }) => hole.id.includes('|network|'));
    expect(lost.map(({ paths }) => paths.length)).toEqual([2]);
    const model = setAside(lost[0]!.hole.id);
    expect(pathOf(model, SUBMIT, 'network').status).toBe('waived');
    expect(pathOf(model, '初期表示', 'network').status).toBe('waived');
  });

  it('keeps a decision recorded for one event only', () => {
    const model = setAside(`${SUBMIT}|network|message`);
    expect(pathOf(model, SUBMIT, 'network').status).toBe('waived');
    expect(pathOf(model, '初期表示', 'network').status).toBe('blocked');
  });
});

describe('test cases', () => {
  it('turns each path into a row and lists open questions as undecided', () => {
    const cases = toTestCases(compileSpec(sampleDocuments()));
    const stock = cases.find((item) => item.situation.includes('409'))!;
    expect(stock.state).toBe('確定');
    expect(stock.expected).toContain('在庫が足りない');
    expect(cases.find((item) => item.situation.includes('402'))).toMatchObject({
      state: '未確定',
      note: expect.stringContaining('未決'),
    });
  });

  it('escapes cells, including ones a spreadsheet would run', () => {
    const csv = testCasesToCsv([
      {
        number: 1,
        screen: '=1+1',
        operation: 'a,b',
        situation: 'x"y',
        preparation: '',
        dataCheck: '',
        expected: '',
        state: '確定',
        note: '',
      },
    ]);
    expect(csv.split('\r\n')[1]).toBe(`1,'=1+1,"a,b","x""y",,,,確定,`);
  });
});

describe('answers to pick from', () => {
  const inputOf = (event: string, outcome: string, id: string) =>
    pathOf(compileSpec(sampleDocuments()), event, outcome).holes.find((hole) => hole.id === id)!
      .fixes[0]!.inputs[0]!;

  it('lists what the documents already name, a matching name first', () => {
    const { suggestions } = inputOf(
      SUBMIT,
      'success',
      'sample-order-api|column|orders.total_amount'
    );
    expect(suggestions?.[0]).toMatchObject({
      value: 'カート取得APIの応答 totalAmount',
      group: '名前が近いもの',
    });
    expect(new Set(suggestions?.map((item) => item.value)).size).toBe(suggestions?.length);
  });

  it('does not take a shared "ID" for a similar name', () => {
    const { suggestions } = inputOf(SUBMIT, 'success', 'sample-order-api|param|addressId');
    expect(suggestions?.map((item) => item.group)).not.toContain('名前が近いもの');
    expect(suggestions?.map((item) => item.value)).toContain('画面の入力「配送メモ」');
  });

  it('does not call an API "first" when a button calls it later', () => {
    const { suggestions } = inputOf('初期表示', 'success', 'field|deliveryDate');
    const groupOf = (value: string) => suggestions?.find((item) => item.value === value)?.group;
    expect(groupOf('カート取得APIの応答 cartId')).toBe('先に呼ぶAPIの応答');
    expect(groupOf('注文確定APIの応答 orderId')).toBe('ほかのAPIの応答');
  });

  it('offers the wording of the API for its own error', () => {
    const { suggestions } = inputOf(SUBMIT, '402', `${SUBMIT}|402|message`);
    expect(suggestions?.map((item) => item.value)).toEqual(['決済に失敗しました']);
  });
});

describe('openQuestions', () => {
  it('joins operations and use cases, and puts the question holding up most first', () => {
    const model = compileSpec(sampleDocuments());
    const questions = openQuestions(model);
    const weights = questions.map(({ paths, plays }) => paths.length + plays.length);
    expect(weights).toEqual([...weights].sort((a, b) => b - a));
    expect(questions.length).toBeGreaterThan(model.holes.length);
    const keys = questions.map(({ ownerId, hole }) => `${ownerId}|${hole.id}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

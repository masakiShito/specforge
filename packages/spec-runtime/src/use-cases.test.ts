import { describe, expect, it } from 'vitest';

import { waiveHole } from './apply-fix';
import { compileSpec } from './compile';
import { answer, editRows, sampleDocuments, setValue } from './fixtures';
import { toTestCases } from './test-cases';
import type { Fix, Hole, RuntimeDocument, UseCaseModel, UseCasePlay } from './types';

const ORDER = 'sample-use-case-order';
const CANCEL = 'sample-use-case-cancel';
const PAYMENT = 'sample-use-case-payment';
const CONFIRM = 'sample-order-confirm';
const COMPLETE = 'sample-order-complete';
const ORDER_API = 'sample-order-api';

const screenRef = (id: string) => ({ refId: id, kind: 'document', documentId: id });

function useCase(documents: RuntimeDocument[], id: string): UseCaseModel {
  return compileSpec(documents).useCases.find((item) => item.id === id)!;
}

const openHole = (play: UseCasePlay): Hole | undefined =>
  play.holes.find(({ hole }) => hole.waivedReason === undefined)?.hole;

const fixOf = (hole: Hole | undefined, id: string): Fix =>
  hole!.fixes.find((fix) => fix.id === id)!;

/** The order use case after somebody wrote the cart screen and linked it. */
function withCartScreen(): RuntimeDocument[] {
  let documents = sampleDocuments();
  documents = answer(documents, fixOf(openHole(useCase(documents, ORDER).success), 'screen'), {
    purpose: 'カートの中身を確かめる',
  });
  return answer(documents, fixOf(openHole(useCase(documents, ORDER).success), 'event'), {
    eventName: '注文へ進む',
    nextScreen: CONFIRM,
  });
}

/** Statuses and values of the orders the submit API is documented to write. */
const setStatusMapping = (documents: RuntimeDocument[], mapping: string) =>
  editRows(documents, `${ORDER_API}/data-access/data-access`, (rows) =>
    rows.map((row) => (row['entityName'] === 'orders' ? { ...row, mapping } : row))
  );

describe('finding the way to the goal', () => {
  it('stops at a screen nobody has specified', () => {
    const { success, route, status } = useCase(sampleDocuments(), ORDER);
    expect(openHole(success)?.kind).toBe('screen-missing');
    expect(openHole(success)?.question).toContain('カート画面');
    expect(route).toBeUndefined();
    expect(status).toBe('blocked');
  });

  it('then asks for the missing link and names the screen that already leads on', () => {
    const before = sampleDocuments();
    const documents = answer(before, fixOf(openHole(useCase(before, ORDER).success), 'screen'), {
      purpose: 'カートの中身を確かめる',
    });
    const hole = openHole(useCase(documents, ORDER).success)!;
    expect(hole.kind).toBe('no-route');
    expect(hole.why).toContain('注文確認画面からの道はあります');
    const next = fixOf(hole, 'event').inputs.find((input) => input.key === 'nextScreen');
    expect(next?.initial).toBe(CONFIRM);
  });

  it('strings the screens together once they are linked', () => {
    const { route, success, metAt } = useCase(withCartScreen(), ORDER);
    expect(route?.map((screen) => screen.title)).toEqual([
      'カート画面',
      '注文確認画面',
      '注文完了画面',
    ]);
    expect(openHole(success)?.id).toBe('field|deliveryDate');
    expect(metAt.every((index) => index !== undefined)).toBe(true);
  });

  it('meets every question on the way, and only those', () => {
    const { success } = useCase(sampleDocuments(), PAYMENT);
    expect(success.holes.map(({ hole }) => hole.id)).toEqual([
      'field|deliveryDate',
      'sample-order-api|param|addressId',
      'sample-order-api|column|orders.total_amount',
      'field|earnedPoints',
    ]);
  });

  it('offers to finish an operation that says it moves on but not where', () => {
    const documents = setValue(
      setValue(sampleDocuments(), `${PAYMENT}/start/screen`, screenRef(COMPLETE)),
      `${PAYMENT}/success/conditions`,
      [{ kind: 'screen', screen: screenRef(CONFIRM) }]
    );
    const fix = fixOf(openHole(useCase(documents, PAYMENT).success), 'event-買い物を続ける');
    const linked = useCase(answer(documents, fix, { value: CONFIRM }), PAYMENT);
    expect(linked.route?.map((screen) => screen.id)).toEqual([COMPLETE, CONFIRM]);
  });

  it('can put a new screen on the way', () => {
    const before = sampleDocuments();
    const documents = answer(before, fixOf(openHole(useCase(before, ORDER).success), 'screen'), {
      purpose: '確認',
    });
    const after = answer(
      documents,
      fixOf(openHole(useCase(documents, ORDER).success), 'new-screen'),
      { eventName: '進む', title: 'お届け先入力画面' }
    );
    // The way now goes on from the new screen.
    expect(openHole(useCase(after, ORDER).success)?.question).toContain('お届け先入力画面');
  });
});

describe('changes to data', () => {
  it('asks for an operation when nothing makes the change', () => {
    const { success, failures } = useCase(sampleDocuments(), CANCEL);
    expect(openHole(success)).toMatchObject({ kind: 'no-data-change' });
    expect(failures[0]?.status).toBe('waiting');
  });

  it('goes on once the operation and its API exist', () => {
    const before = sampleDocuments();
    const documents = answer(
      before,
      fixOf(openHole(useCase(before, CANCEL).success), 'operation'),
      { eventName: '注文を取り消す', endpoint: '/api/v1/orders/cancel' }
    );
    const after = useCase(documents, CANCEL);
    expect(after.route).toHaveLength(1);
    expect(after.metAt[0]).toBeDefined();
    expect(documents.at(-1)?.title).toBe('注文を取り消すAPI');
    // The failure can be tried now, and the new API says nothing about it.
    expect(openHole(after.failures[0]!)?.kind).toBe('no-error-response');
  });

  it('does not take any update for the wanted one', () => {
    const documents = setStatusMapping(
      setValue(sampleDocuments(), `${PAYMENT}/success/conditions`, [
        {
          kind: 'data',
          entityName: 'orders',
          operation: 'INSERT',
          column: 'status',
          value: '取消',
        },
      ]),
      "status = 'confirmed'"
    );
    const { success } = useCase(documents, PAYMENT);
    expect(openHole(success)?.kind).toBe('no-data-change');
    expect(openHole(success)?.why).toContain('とは書かれていません');
  });

  it('offers to complete an operation that leaves the value open', () => {
    const documents = setStatusMapping(
      setValue(sampleDocuments(), `${PAYMENT}/success/conditions`, [
        {
          kind: 'data',
          entityName: '注文',
          operation: 'INSERT',
          column: '状態',
          value: 'confirmed',
        },
      ]),
      ''
    );
    const fix = fixOf(openHole(useCase(documents, PAYMENT).success), 'mapping');
    const after = useCase(answer(documents, fix, { value: 'confirmed' }), PAYMENT);
    expect(after.metAt[0]).toBeDefined();
  });
});

describe('failures', () => {
  it('notices a message that sends the user where no operation leads', () => {
    const play = useCase(withCartScreen(), ORDER).failures[0]!;
    const hole = openHole(play)!;
    expect(hole.kind).toBe('no-route');
    expect(hole.why).toContain('カートに戻って数量を変更してください');
  });

  it('does not use the operation that failed as the way back', () => {
    const documents = setValue(sampleDocuments(), `${PAYMENT}/failures/failures`, [
      { situation: '在庫不足', screen: screenRef(COMPLETE) },
    ]);
    expect(openHole(useCase(documents, PAYMENT).failures[0]!)?.kind).toBe('no-route');
  });

  it('accepts staying on the same screen, once the message is written', () => {
    const play = useCase(withCartScreen(), ORDER).failures[1]!;
    expect(play.holes.map(({ hole }) => hole.kind)).toEqual(['no-message']);
    expect(play.steps.at(-1)?.title).toBe('注文確認画面に残る');
  });
});

describe('login', () => {
  it('stops someone without a login at an API that needs one', () => {
    const documents = setValue(sampleDocuments(), `${PAYMENT}/actor/login`, 'no');
    expect(openHole(useCase(documents, PAYMENT).success)).toBeDefined();
    expect(useCase(documents, PAYMENT).success.holes.map(({ hole }) => hole.kind)).toContain(
      'login-required'
    );
  });
});

describe('unfinished use cases', () => {
  it('asks for what is missing instead of failing', () => {
    const blank = sampleDocuments().map((document) => ({
      ...document,
      fields: document.fields.map((field) => ({ ...field, value: undefined })),
    }));
    expect(compileSpec(blank).useCases.map(({ success }) => success.holes[0]?.hole.kind)).toEqual([
      'use-case-blank',
      'use-case-blank',
      'use-case-blank',
    ]);
  });
});

describe('answering', () => {
  it('brings every use case to its goal by answering one question at a time', () => {
    let documents = sampleDocuments();
    const next = () =>
      compileSpec(documents)
        .useCases.flatMap((item) => [item.success, ...item.failures])
        .flatMap((play) => openHole(play) ?? [])[0];
    for (let guard = 0, hole = next(); hole && guard < 60; guard += 1, hole = next()) {
      const fix = hole.fixes[0]!;
      documents = answer(
        documents,
        fix,
        Object.fromEntries(
          fix.inputs.map((input) => [
            input.key,
            input.initial ?? input.options?.[0]?.value ?? `答え${guard}`,
          ])
        )
      );
      expect(next()?.id).not.toBe(hole.id);
    }
    expect(compileSpec(documents).useCases.map((item) => item.status)).toEqual([
      'through',
      'through',
      'through',
    ]);
  });

  it('keeps a waived question apart from an answered one', () => {
    const documents = sampleDocuments();
    const hole = openHole(useCase(documents, CANCEL).success)!;
    const after = useCase(
      editRows(documents, `${CANCEL}/decisions/decisions`, (rows) =>
        waiveHole(rows, hole, '電話で受け付ける')
      ),
      CANCEL
    );
    expect(after.success.status).toBe('waived');
    expect(after.route).toBeUndefined();
  });
});

describe('test cases', () => {
  it('adds one scenario per ending, with what to prepare', () => {
    const cases = toTestCases(compileSpec(sampleDocuments())).filter(
      (item) => item.operation === 'カートに入れた本を注文する'
    );
    expect(cases.map((item) => item.situation)).toEqual(['成功', '在庫不足', '決済に失敗']);
    expect(cases[0]).toMatchObject({
      screen: 'カート画面',
      preparation: 'ログインしている会員\nカートに本が1冊以上ある',
      state: '未確定',
    });
  });
});

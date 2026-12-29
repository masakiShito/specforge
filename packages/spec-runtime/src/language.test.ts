import { describe, expect, it } from 'vitest';

import { evaluateCondition } from './condition';
import { parseRules, violates } from './rules';
import { sampleFromPattern, sampleValue } from './sample-value';
import type { ScreenField } from './types';

describe('evaluateCondition', () => {
  const values = { pay: 'credit', total: '10', agreed: 'true', empty: '' };
  it.each([
    ["pay === 'credit'", true],
    ["pay !== 'credit'", false],
    ["pay == 'bank' || total >= 10", true],
    ["(pay == 'bank' || agreed) && total < 5", false],
    ['agreed', true],
    ['empty', false],
  ])('%s', (text, expected) => expect(evaluateCondition(text, values)).toBe(expected));

  it.each(['', 'クレジット選択時', "unknown === 'x'", 'pay ===', 'pay pay', 'constructor'])(
    'cannot judge %j',
    (text) => expect(evaluateCondition(text, values)).toBeUndefined()
  );
});

describe('parseRules', () => {
  it('splits rules and keeps parentheses inside patterns', () => {
    expect(parseRules('minLength(2), pattern(^(0[1-9]|1[0-2])/[0-9]{2}$)')).toEqual([
      { type: 'minLength', limit: 2 },
      { type: 'pattern', pattern: '^(0[1-9]|1[0-2])/[0-9]{2}$' },
    ]);
    expect(parseRules('range(1, 100)')).toEqual([
      { type: 'min', limit: 1 },
      { type: 'max', limit: 100 },
    ]);
  });

  it.each(['半角英数字のみ', 'pattern([)', 'maxLength()', 'range(1)', 'pattern(abc'])(
    'keeps %j as unknown instead of failing',
    (text) => expect(parseRules(text)).toEqual([{ type: 'unknown', text }])
  );
});

describe('violates', () => {
  it('leaves empty optional values alone', () => {
    expect(violates({ type: 'minLength', limit: 3 }, '')).toBe(false);
    expect(violates({ type: 'required' }, ' ')).toBe(true);
    expect(violates({ type: 'max', limit: 5 }, 'abc')).toBe(true);
  });
});

describe('sample values', () => {
  it.each(['^[0-9]{16}$', '^(0[1-9]|1[0-2])/[0-9]{2}$', '^\\d{3}-\\d{4}$', '^[\\w]+@x\\.jp$'])(
    'makes a string matching %s',
    (pattern) => expect(sampleFromPattern(pattern)).toMatch(new RegExp(pattern))
  );

  it('gives up rather than returning something invalid', () => {
    expect(sampleFromPattern('^(?=.*[A-Z])x$')).toBeUndefined();
    const field = { inputType: 'text', options: [] } as unknown as ScreenField;
    expect(sampleValue(field, parseRules('pattern(^(?=.*[A-Z])x$)'))).toBe('');
    expect(sampleValue(field, parseRules('minLength(8)'))).toHaveLength(8);
  });
});

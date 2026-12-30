import { violates } from './rules';
import type { ParsedRule, ScreenField } from './types';

/** Build one string for a simple regular expression, or undefined when it is not simple. */
export function sampleFromPattern(pattern: string): string | undefined {
  let index = 0;

  const alternatives = (): string => {
    let first: string | undefined;
    let current = '';
    while (index < pattern.length && pattern[index] !== ')') {
      if (pattern[index] === '|') {
        first ??= current;
        current = '';
        index += 1;
      } else {
        current += repeated();
      }
    }
    return first ?? current;
  };

  const repeated = (): string => {
    const unit = atom();
    const quantifier = /^(?:\{(\d+)(?:,\d*)?\}|[*+?])/.exec(pattern.slice(index));
    if (!quantifier) return unit;
    index += quantifier[0].length;
    const count = quantifier[1] ? Math.min(Number(quantifier[1]), 200) : 1;
    return unit.repeat(count);
  };

  const atom = (): string => {
    const char = pattern[index++]!;
    if (char === '^' || char === '$') return '';
    if (char === '.') return 'a';
    if (char === '(') {
      if (pattern.startsWith('?:', index)) index += 2;
      const inner = alternatives();
      index += 1;
      return inner;
    }
    if (char === '[') {
      const end = pattern.indexOf(']', index + 1);
      const body = pattern.slice(index, end);
      index = end < 0 ? pattern.length : end + 1;
      return body.startsWith('\\') ? escaped(body[1]!) : body[0]!;
    }
    if (char === '\\') return escaped(pattern[index++] ?? '');
    return char;
  };

  const escaped = (char: string): string =>
    ({ d: '1', w: 'a', s: ' ' })[char as 'd' | 'w' | 's'] ?? char;

  const candidate = alternatives();
  return new RegExp(pattern).test(candidate) ? candidate : undefined;
}

/** A value that satisfies every rule on a field, or '' when none could be made. */
export function sampleValue(field: ScreenField, rules: ParsedRule[]): string {
  const candidates: string[] = [];
  if (field.inputType === 'checkbox') return 'true';
  if (field.options.length > 0) return field.options[0]!.value;
  if (field.inputType === 'date') return '2030-01-15';

  for (const rule of rules) {
    if (rule.type === 'pattern') candidates.push(sampleFromPattern(rule.pattern) ?? '');
    if (rule.type === 'email') candidates.push('hanako@example.com');
    if (rule.type === 'min' || rule.type === 'max') candidates.push(String(rule.limit));
    if (rule.type === 'minLength') candidates.push('あ'.repeat(rule.limit));
  }
  candidates.push(field.inputType === 'number' ? '1' : '入力例', 'あ');
  return candidates.find((value) => value && !rules.some((rule) => violates(rule, value))) ?? '';
}

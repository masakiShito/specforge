import type { ParsedRule } from './types';

const CALL = /^\s*[,、;]?\s*([A-Za-z]+)\s*(\()?/;

/**
 * Parse a constraint such as "minLength(2), pattern(^[0-9]{16}$)".
 * Parentheses are matched by depth because patterns contain them.
 */
export function parseRules(text: string): ParsedRule[] {
  const rules: ParsedRule[] = [];
  let rest = text.trim();

  while (rest) {
    const match = CALL.exec(rest);
    if (!match) return [...rules, { type: 'unknown', text: rest }];

    const name = match[1]!.toLowerCase();
    let argument = '';
    let end = match[0].length;
    if (match[2]) {
      let depth = 1;
      while (end < rest.length && depth > 0) {
        const char = rest[end]!;
        if (char === '\\') end += 1;
        else if (char === '(') depth += 1;
        else if (char === ')') depth -= 1;
        end += 1;
      }
      if (depth > 0) return [...rules, { type: 'unknown', text: rest }];
      argument = rest.slice(match[0].length, end - 1).trim();
    }

    const parsed = toRules(name, argument);
    if (!parsed) return [...rules, { type: 'unknown', text: rest }];
    rules.push(...parsed);
    rest = rest.slice(end).trim();
  }
  return rules;
}

function toRules(name: string, argument: string): ParsedRule[] | undefined {
  const limit = Number(argument);
  const hasLimit = argument !== '' && Number.isFinite(limit);
  switch (name) {
    case 'required':
      return [{ type: 'required' }];
    case 'email':
      return [{ type: 'email' }];
    case 'maxlength':
      return hasLimit ? [{ type: 'maxLength', limit }] : undefined;
    case 'minlength':
      return hasLimit ? [{ type: 'minLength', limit }] : undefined;
    case 'max':
      return hasLimit ? [{ type: 'max', limit }] : undefined;
    case 'min':
      return hasLimit ? [{ type: 'min', limit }] : undefined;
    case 'range': {
      const [low, high] = argument.split(',').map((part) => (part.trim() ? Number(part) : NaN));
      if (!Number.isFinite(low) || !Number.isFinite(high)) return undefined;
      return [
        { type: 'min', limit: low! },
        { type: 'max', limit: high! },
      ];
    }
    case 'pattern':
      try {
        new RegExp(argument);
        return argument ? [{ type: 'pattern', pattern: argument }] : undefined;
      } catch {
        return undefined;
      }
    default:
      return undefined;
  }
}

/** Whether a value breaks a rule. Rules that could not be parsed never fail. */
export function violates(rule: ParsedRule, value: string): boolean {
  if (rule.type === 'required') return value.trim() === '';
  if (value === '') return false;
  switch (rule.type) {
    case 'minLength':
      return [...value].length < rule.limit;
    case 'maxLength':
      return [...value].length > rule.limit;
    case 'min':
      return !(Number(value) >= rule.limit);
    case 'max':
      return !(Number(value) <= rule.limit);
    case 'pattern':
      return !new RegExp(rule.pattern).test(value);
    case 'email':
      return !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    default:
      return false;
  }
}

export function describeRule(rule: ParsedRule): string {
  switch (rule.type) {
    case 'required':
      return '必須';
    case 'minLength':
      return `${rule.limit}文字以上`;
    case 'maxLength':
      return `${rule.limit}文字以内`;
    case 'min':
      return `${rule.limit}以上`;
    case 'max':
      return `${rule.limit}以下`;
    case 'pattern':
      return `形式 ${rule.pattern}`;
    case 'email':
      return 'メールアドレス形式';
    case 'unknown':
      return rule.text;
  }
}

const TOKEN = /\s*(===|!==|==|!=|>=|<=|&&|\|\||>|<|\(|\)|'[^']*'|"[^"]*"|[^\s=!<>&|()'"]+)/y;

function tokenize(text: string): string[] | undefined {
  const tokens: string[] = [];
  let position = 0;
  const source = text.trim();
  while (position < source.length) {
    TOKEN.lastIndex = position;
    const match = TOKEN.exec(source);
    if (!match) return undefined;
    tokens.push(match[1]!);
    position = TOKEN.lastIndex;
  }
  return tokens;
}

/**
 * Evaluate a display condition such as "paymentMethod === 'credit' && total > 0".
 *
 * Returns undefined when the text is prose or refers to a field that does not
 * exist, so that callers can tell "false" apart from "cannot be judged".
 */
export function evaluateCondition(
  text: string,
  values: Record<string, string>
): boolean | undefined {
  const tokens = tokenize(text);
  if (!tokens?.length) return undefined;
  let index = 0;
  let failed = false;

  const operand = (): string => {
    const token = tokens[index++];
    if (token === undefined) {
      failed = true;
      return '';
    }
    if (/^['"]/.test(token)) return token.slice(1, -1);
    if (/^-?\d+(\.\d+)?$/.test(token) || token === 'true' || token === 'false') return token;
    if (Object.hasOwn(values, token)) return values[token]!;
    failed = true;
    return '';
  };

  const comparison = (): boolean => {
    if (tokens[index] === '(') {
      index += 1;
      const inner = or();
      if (tokens[index++] !== ')') failed = true;
      return inner;
    }
    const left = operand();
    const operator = tokens[index];
    if (!operator || !/^([=!]==?|[<>]=?)$/.test(operator)) {
      return left !== '' && left !== 'false';
    }
    index += 1;
    const right = operand();
    if (operator.startsWith('!')) return left !== right;
    if (operator.startsWith('=')) return left === right;
    const [a, b] = [Number(left), Number(right)];
    if (operator === '>') return a > b;
    if (operator === '<') return a < b;
    return operator === '>=' ? a >= b : a <= b;
  };

  const and = (): boolean => {
    let result = comparison();
    while (tokens[index] === '&&') {
      index += 1;
      result = comparison() && result;
    }
    return result;
  };

  const or = (): boolean => {
    let result = and();
    while (tokens[index] === '||') {
      index += 1;
      result = and() || result;
    }
    return result;
  };

  const result = or();
  return failed || index !== tokens.length ? undefined : result;
}

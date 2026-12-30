export const documentKinds = [
  'screen-spec',
  'api-spec',
  'er-spec',
  'business-rule',
  'use-case',
] as const;

export type DocumentKind = (typeof documentKinds)[number];

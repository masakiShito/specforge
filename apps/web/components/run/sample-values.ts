import { sampleValue, type ScreenModel } from '@specforge/spec-runtime';

/** An example that satisfies the rules, for every field that can be filled in. */
export function sampleValues(screen: ScreenModel): Record<string, string> {
  return Object.fromEntries(
    screen.fields
      .filter((field) => field.editable)
      .map((field) => [
        field.key,
        sampleValue(
          field,
          screen.constraints.filter((item) => item.fieldKey === field.key).map((item) => item.rule)
        ),
      ])
  );
}

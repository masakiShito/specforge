'use client';

import {
  evaluateCondition,
  type ScreenEvent,
  type ScreenField,
  type ScreenModel,
  type Step,
  type ValueFlow,
} from '@specforge/spec-runtime';

import { describeOrigin, readableValues } from './labels';
import styles from './ScreenStage.module.css';

interface ScreenStageProps {
  screen: ScreenModel;
  values: Record<string, string>;
  /** Steps that have already been played. */
  played: Step[];
  /** Fields whose current value breaks a rule. Empty when the ending was picked by hand. */
  brokenFields: Set<string>;
  isDouble: boolean;
  /** Absent when the screen is only shown, not operated. */
  onChange?: (fieldKey: string, value: string) => void;
  onEvent?: (event: ScreenEvent) => void;
  onClear?: () => void;
  onFillSamples?: () => void;
}

export function isFieldVisible(field: ScreenField, values: Record<string, string>): boolean {
  // A condition that cannot be read is no reason to hide the field.
  return !field.visibleCondition || evaluateCondition(field.visibleCondition, values) !== false;
}

/** The screen as its specification describes it, working well enough to be operated. */
export function ScreenStage({
  screen,
  values,
  played,
  brokenFields,
  isDouble,
  onChange,
  onEvent,
  onClear,
  onFillSamples,
}: ScreenStageProps) {
  const checks = new Map(
    played.flatMap((step) =>
      step.station === 'check' && step.message && step.fieldKey
        ? [[step.fieldKey, step.message.text] as const]
        : []
    )
  );
  const messages = played.flatMap((step) => (step.message && !step.fieldKey ? [step.message] : []));
  const loaded = new Map(
    [
      ...screen.events
        .filter((event) => event.trigger === 'onLoad')
        .flatMap(
          (event) => event.paths.find((path) => path.outcome.key === 'success')?.steps ?? []
        ),
    ]
      .flatMap((step): ValueFlow[] => (step.station === 'result' ? (step.flows ?? []) : []))
      .map((flow) => [flow.key, flow.origin])
  );
  const readable = readableValues(screen, values);
  const buttons = screen.events.filter((event) => /^(onClick|onSubmit)$/.test(event.trigger));
  const hasInputs = screen.fields.some((field) => field.editable);

  const isBroken = (field: ScreenField) => brokenFields.size === 0 || brokenFields.has(field.key);

  return (
    <div className={styles.stage}>
      <div className={styles.title}>
        <h3>{screen.title}</h3>
        {hasInputs && onClear && (
          <div>
            <button type="button" className="link" onClick={onFillSamples}>
              入力例を入れる
            </button>
            <button type="button" className="link" onClick={onClear}>
              空にする
            </button>
          </div>
        )}
      </div>

      <div className={styles.messages} aria-live="polite">
        {messages.map((message, index) => (
          <p key={index} data-type={message.type}>
            {message.text}
          </p>
        ))}
      </div>

      {screen.fields.length === 0 && (
        <p className={styles.blank}>画面項目がまだ書かれていません。</p>
      )}

      <div className={styles.fields}>
        {screen.fields
          .filter((field) => field.inputType !== 'button' && isFieldVisible(field, values))
          .map((field) => {
            const id = `stage-${screen.id}-${field.key}`;
            if (!field.editable) {
              const origin = loaded.get(field.key);
              return (
                <div key={field.key} className={styles.output}>
                  <span>{field.name}</span>
                  {origin ? (
                    <span className={styles.known}>{describeOrigin(origin, readable)}</span>
                  ) : (
                    <span className={styles.unknown}>まだ決まっていません</span>
                  )}
                </div>
              );
            }
            const error = isBroken(field) ? checks.get(field.key) : undefined;
            return (
              <div key={field.key} className={styles.field}>
                <label htmlFor={id}>
                  {field.name}
                  {field.required && <span className={styles.required}>必須</span>}
                </label>
                <Control
                  id={id}
                  field={field}
                  value={values[field.key] ?? ''}
                  isInvalid={error !== undefined}
                  onChange={(value) => {
                    onChange?.(field.key, value);
                  }}
                />
                {error && (
                  <p id={`${id}-error`} className={styles.error}>
                    {error}
                  </p>
                )}
                {!error && field.note && <p className={styles.note}>{field.note}</p>}
              </div>
            );
          })}
      </div>

      {buttons.length > 0 && (
        <div className={styles.buttons}>
          {buttons.map((event) => (
            <button
              key={event.name}
              type="button"
              className={event.trigger === 'onSubmit' ? 'btn btn-primary' : 'btn'}
              data-double={isDouble && event.trigger === 'onSubmit'}
              onClick={() => onEvent?.(event)}
            >
              {event.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Control({
  id,
  field,
  value,
  isInvalid,
  onChange,
}: {
  id: string;
  field: ScreenField;
  value: string;
  isInvalid: boolean;
  onChange: (value: string) => void;
}) {
  const shared = {
    id,
    className: 'input',
    value,
    'aria-invalid': isInvalid,
    'aria-describedby': isInvalid ? `${id}-error` : undefined,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  };

  if (field.inputType === 'checkbox') {
    return (
      <input
        id={id}
        type="checkbox"
        className={styles.checkbox}
        checked={value === 'true'}
        aria-invalid={isInvalid}
        onChange={(event) => onChange(event.target.checked ? 'true' : '')}
      />
    );
  }
  if (field.inputType === 'select' || field.inputType === 'radio') {
    return (
      <select {...shared}>
        <option value="">選択してください</option>
        {field.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }
  if (field.inputType === 'textarea') return <textarea rows={2} {...shared} />;
  const type =
    field.inputType === 'date' || field.inputType === 'number' ? field.inputType : 'text';
  return <input type={type} autoComplete="off" {...shared} />;
}

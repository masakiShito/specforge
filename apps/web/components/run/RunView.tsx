'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  sampleValue,
  violates,
  type Fix,
  type Hole,
  type ScreenEvent,
  type ScreenModel,
  type SourceRef,
  type SpecModel,
  type SpecPath,
  type Step,
} from '@specforge/spec-runtime';

import { HoleCard } from './HoleCard';
import { describeOrigin, STATION_LABELS, STATUS_LABELS } from './labels';
import { isFieldVisible, ScreenStage } from './ScreenStage';
import styles from './RunView.module.css';

/** Pause between steps, long enough to follow the run by eye. */
const STEP_DELAY = 280;

interface RunViewProps {
  model: SpecModel;
  pathId: string | undefined;
  onSelectPath: (pathId: string) => void;
  onAnswer: (fix: Fix, answers: Record<string, string>) => () => void;
  onWaive: (screenId: string, hole: Hole, reason: string) => (() => void) | undefined;
  onOpenSource: (source: SourceRef) => void;
  onOpenEditor: () => void;
  onOpenMap: () => void;
}

function sampleValues(screen: ScreenModel): Record<string, string> {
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

function brokenFieldsOf(screen: ScreenModel, values: Record<string, string>): Set<string> {
  const visible = new Set(
    screen.fields.filter((field) => isFieldVisible(field, values)).map((field) => field.key)
  );
  return new Set(
    screen.constraints
      .filter(
        ({ fieldKey, rule }) => visible.has(fieldKey) && violates(rule, values[fieldKey] ?? '')
      )
      .map((constraint) => constraint.fieldKey)
  );
}

const isOpen = (step: Step) => step.hole !== undefined && step.hole.waivedReason === undefined;

/** Operate the specified screen and watch the design documents carry the run, or fail to. */
export function RunView({
  model,
  pathId,
  onSelectPath,
  onAnswer,
  onWaive,
  onOpenSource,
  onOpenEditor,
  onOpenMap,
}: RunViewProps) {
  const path =
    model.paths.find((item) => item.id === pathId) ??
    model.paths.find((item) => item.status === 'blocked') ??
    model.paths[0];
  const screen = model.screens.find((item) => item.id === path?.screenId);
  const event = screen?.events.find((item) => item.name === path?.eventName);

  const [inputs, setInputs] = useState<Record<string, Record<string, string>>>({});
  const [brokenFields, setBrokenFields] = useState<Set<string>>(new Set());
  const [cursor, setCursor] = useState(1);
  const [undo, setUndo] = useState<{ text: string; run: () => void }>();

  const values = useMemo(
    () => (screen ? (inputs[screen.id] ?? sampleValues(screen)) : {}),
    [inputs, screen]
  );

  const steps = path?.steps ?? [];
  const stopIndex = steps.findIndex(isOpen);
  const end = stopIndex < 0 ? steps.length : stopIndex + 1;
  const shownCount = Math.min(cursor, end);
  const isRunning = shownCount < end;

  useEffect(() => {
    if (!isRunning) return;
    const isInstant = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => setCursor(shownCount + 1), isInstant ? 0 : STEP_DELAY);
    return () => clearTimeout(timer);
  }, [isRunning, shownCount]);

  const start = useCallback(
    (next: SpecPath, broken: Set<string> = new Set()) => {
      setCursor(1);
      setBrokenFields(broken);
      setUndo(undefined);
      onSelectPath(next.id);
    },
    [onSelectPath]
  );

  if (!path || !screen || !event) {
    return (
      <div className={styles.empty}>
        <h2>まだ試運転できません</h2>
        <p>画面仕様書に「画面項目」と「イベント」を書くと、その画面をここで動かせます。</p>
        <button type="button" className="btn btn-primary" onClick={onOpenEditor}>
          設計書を開く
        </button>
      </div>
    );
  }

  const fireEvent = (fired: ScreenEvent) => {
    const broken = brokenFieldsOf(screen, values);
    const invalid = fired.paths.find((item) => item.outcome.key === 'invalid');
    const success = fired.paths.find((item) => item.outcome.key === 'success');
    if (broken.size > 0 && invalid) start(invalid, broken);
    else if (success) start(success);
  };

  const changeValue = (fieldKey: string, value: string) => {
    setInputs((prev) => ({ ...prev, [screen.id]: { ...values, [fieldKey]: value } }));
    const change = screen.events.find(
      (item) => item.trigger === 'onChange' && (item.target === fieldKey || !item.target)
    );
    if (change?.paths[0] && change.paths[0].id !== path.id) start(change.paths[0]);
  };

  const openScreen = (screenId: string) => {
    const next = model.screens.find((item) => item.id === screenId);
    const first =
      next?.events.find((item) => item.trigger === 'onLoad')?.paths[0] ?? next?.events[0]?.paths[0];
    if (first) start(first);
  };

  const shown = steps.slice(0, shownCount);
  const nextScreenId = isRunning ? undefined : shown.at(-1)?.nextScreenId;
  const nextBlocked =
    model.paths.slice(model.paths.indexOf(path) + 1).find((item) => item.status === 'blocked') ??
    model.paths.find((item) => item.status === 'blocked' && item !== path);

  return (
    <div className={styles.run}>
      <section className={styles.stage} aria-label="動かす画面">
        <div className={styles.screens} role="group" aria-label="画面を選ぶ">
          {model.screens
            .filter((item) => item.events.length > 0)
            .map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={item.id === screen.id}
                onClick={() => openScreen(item.id)}
              >
                {item.title}
              </button>
            ))}
        </div>
        <ScreenStage
          screen={screen}
          values={values}
          played={shown}
          brokenFields={brokenFields}
          isDouble={path.outcome.key === 'double'}
          onChange={changeValue}
          onEvent={fireEvent}
          onClear={() =>
            setInputs((prev) => ({
              ...prev,
              [screen.id]: Object.fromEntries(Object.keys(values).map((key) => [key, ''])),
            }))
          }
          onFillSamples={() =>
            setInputs((prev) => ({ ...prev, [screen.id]: sampleValues(screen) }))
          }
        />
      </section>

      <section className={styles.trace} aria-label="試運転の記録">
        <header className={styles.chooser}>
          <label>
            <span>操作</span>
            <select
              className="input"
              value={event.name}
              onChange={(change) => {
                const next = screen.events.find((item) => item.name === change.target.value);
                if (next?.paths[0]) start(next.paths[0]);
              }}
            >
              {screen.events.map((item) => (
                <option key={item.name}>{item.name}</option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>どうなった場合を試すか</legend>
            <div className={styles.outcomes}>
              {event.paths.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-status={item.status}
                  aria-pressed={item.id === path.id}
                  onClick={() => start(item)}
                >
                  <i aria-hidden="true" />
                  {item.outcome.label}
                  <span className="visually-hidden">（{STATUS_LABELS[item.status]}）</span>
                </button>
              ))}
            </div>
          </fieldset>
        </header>

        {undo && (
          <p className={styles.written} role="status">
            {undo.text}
            <button
              type="button"
              className="link"
              onClick={() => {
                undo.run();
                setUndo(undefined);
              }}
            >
              元に戻す
            </button>
          </p>
        )}

        <ol className={styles.steps}>
          {shown.map((step, index) => (
            <li
              key={`${path.id}-${index}`}
              data-state={isOpen(step) ? 'stopped' : step.hole ? 'waived' : 'passed'}
            >
              <span className={styles.station}>{STATION_LABELS[step.station]}</span>
              {isOpen(step) ? (
                <HoleCard
                  key={step.hole!.id}
                  hole={step.hole!}
                  affected={
                    model.holes.find(
                      (item) => item.hole.id === step.hole!.id && item.screenId === screen.id
                    )?.paths.length ?? 1
                  }
                  onOpenSource={onOpenSource}
                  onAnswer={(fix, answers) =>
                    setUndo({
                      text: `「${fix.documentTitle}」に書き込みました。`,
                      run: onAnswer(fix, answers),
                    })
                  }
                  onWaive={(reason) => {
                    const run = onWaive(screen.id, step.hole!, reason);
                    if (run) setUndo({ text: '扱わない理由を「決定記録」に残しました。', run });
                  }}
                />
              ) : (
                <StepDetail step={step} values={values} onOpenSource={onOpenSource} />
              )}
            </li>
          ))}
        </ol>

        {!isRunning && stopIndex < 0 && (
          <div className={styles.arrived}>
            <h3>
              {path.status === 'waived'
                ? '扱わない範囲を除いて、最後まで通りました'
                : '最後まで通りました'}
            </h3>
            <div>
              {nextScreenId && (
                <button type="button" className="btn" onClick={() => openScreen(nextScreenId)}>
                  次の画面へ移る
                </button>
              )}
              {nextBlocked ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => start(nextBlocked)}
                >
                  次に止まる経路を試す
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={onOpenMap}>
                  路線図を見る
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function StepDetail({
  step,
  values,
  onOpenSource,
}: {
  step: Step;
  values: Record<string, string>;
  onOpenSource: (source: SourceRef) => void;
}) {
  const flows = step.change?.columns ?? step.flows ?? [];
  return (
    <div className={styles.step}>
      <p className={styles.stepTitle}>
        {step.title}
        {step.inferred && (
          <span
            className={styles.inferred}
            title="設計書に明記されていないため、文言から推測した対応です"
          >
            推測
          </span>
        )}
        {step.source && (
          <button type="button" className="link" onClick={() => onOpenSource(step.source!)}>
            設計書で見る
          </button>
        )}
      </p>
      {step.message ? (
        <p className={styles.quote}>「{step.message.text}」</p>
      ) : (
        step.detail && <p className={styles.detail}>{step.detail}</p>
      )}
      {flows.length > 0 && (
        <dl className={styles.flows}>
          {flows.map((flow) => (
            <div key={flow.key}>
              <dt>{flow.key}</dt>
              <dd>{describeOrigin(flow.origin, values)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

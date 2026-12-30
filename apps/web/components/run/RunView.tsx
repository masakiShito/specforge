'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  violates,
  type Fix,
  type Hole,
  type ScreenEvent,
  type ScreenModel,
  type SourceRef,
  type SpecModel,
  type SpecPath,
} from '@specforge/spec-runtime';

import { HoleCard } from './HoleCard';
import { readableValues, STATION_LABELS, STATUS_LABELS } from './labels';
import { isOpen, usePlayback } from './playback';
import { sampleValues } from './sample-values';
import { isFieldVisible, ScreenStage } from './ScreenStage';
import { StepDetail } from './StepDetail';
import { describeWritten, WrittenNotice, type Written } from './WrittenNotice';
import styles from './RunView.module.css';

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
  const [undo, setUndo] = useState<Written>();

  const values = useMemo(
    () => (screen ? (inputs[screen.id] ?? sampleValues(screen)) : {}),
    [inputs, screen]
  );

  const readable = useMemo(() => (screen ? readableValues(screen, values) : {}), [screen, values]);

  const { shown, isRunning, stopIndex, restart } = usePlayback(path?.steps ?? []);

  const start = useCallback(
    (next: SpecPath, broken: Set<string> = new Set()) => {
      restart();
      setBrokenFields(broken);
      setUndo(undefined);
      onSelectPath(next.id);
    },
    [onSelectPath, restart]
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

        <WrittenNotice written={undo} onUndone={() => setUndo(undefined)} />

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
                      text: describeWritten(fix),
                      run: onAnswer(fix, answers),
                    })
                  }
                  onWaive={(reason) => {
                    const run = onWaive(screen.id, step.hole!, reason);
                    if (run) setUndo({ text: '扱わない理由を「決定記録」に残しました。', run });
                  }}
                />
              ) : (
                <StepDetail step={step} values={readable} onOpenSource={onOpenSource} />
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

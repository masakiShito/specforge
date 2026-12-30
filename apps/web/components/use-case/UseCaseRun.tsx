'use client';

import { useMemo, useState } from 'react';
import type {
  Fix,
  Hole,
  ScreenModel,
  SourceRef,
  UseCaseModel,
  UseCasePlay,
} from '@specforge/spec-runtime';

import { HoleCard } from '../run/HoleCard';
import { readableValues } from '../run/labels';
import { isOpen, usePlayback } from '../run/playback';
import runStyles from '../run/RunView.module.css';
import { sampleValues } from '../run/sample-values';
import { ScreenStage } from '../run/ScreenStage';
import { StepDetail } from '../run/StepDetail';
import { describeWritten, WrittenNotice, type Written } from '../run/WrittenNotice';
import styles from './UseCaseRun.module.css';

interface UseCaseRunProps {
  useCase: UseCaseModel;
  screens: ScreenModel[];
  onAnswer: (fix: Fix, answers: Record<string, string>) => () => void;
  onWaive: (documentId: string, hole: Hole, reason: string) => (() => void) | undefined;
  onOpenSource: (source: SourceRef) => void;
  onEdit: () => void;
  onOpenList: () => void;
  onLeave: () => void;
}

const PLAY_LABELS: Record<UseCasePlay['status'], string> = {
  through: '確認できた',
  blocked: 'ここで止まる',
  waived: '扱わない',
  waiting: 'まだ',
};

/** Walk from the first screen to the goal, or stop where the documents give no way on. */
export function UseCaseRun({
  useCase,
  screens,
  onAnswer,
  onWaive,
  onOpenSource,
  onEdit,
  onOpenList,
  onLeave,
}: UseCaseRunProps) {
  const plays = [useCase.success, ...useCase.failures];
  const [playKey, setPlayKey] = useState(useCase.success.key);
  const [undo, setUndo] = useState<Written>();
  const play = plays.find((item) => item.key === playKey) ?? useCase.success;
  const { shown, isRunning, stopIndex, restart } = usePlayback(play.steps);

  const select = (next: UseCasePlay) => {
    restart();
    setUndo(undefined);
    setPlayKey(next.key);
  };

  const place = shown.at(-1)?.place ?? useCase.start;
  const screen = screens.find((item) => item.id === place.id);
  const values = useMemo(() => (screen ? sampleValues(screen) : {}), [screen]);
  const readable = useMemo(() => (screen ? readableValues(screen, values) : {}), [screen, values]);
  const played = shown.slice(shown.findLastIndex((step) => step.place.id !== place.id) + 1);

  const goalStop = useCase.success.steps.findIndex(isOpen);
  const isMet = (index: number) => {
    const at = useCase.metAt[index];
    if (at === undefined || (goalStop >= 0 && at > goalStop)) return false;
    return play !== useCase.success || at < shown.length;
  };
  const nextBlocked = plays.find((item) => item.status === 'blocked' && item !== play);

  return (
    <div>
      <section className={styles.goal} aria-label="ユースケース">
        <div>
          <p>ユースケース</p>
          <h2>{useCase.goal}</h2>
          <p>
            {useCase.actor}
            {useCase.precondition && ` · ${useCase.precondition}`}
          </p>
          <div className={styles.links}>
            <button type="button" className="link" onClick={onEdit}>
              ユースケースを直す
            </button>
            <button type="button" className="link" onClick={onLeave}>
              操作ごとに試運転する
            </button>
          </div>
        </div>
        <div>
          <h3>成功の条件</h3>
          <ul>
            {useCase.conditions.map((condition, index) => (
              <Check
                key={index}
                status={isMet(index) ? 'through' : 'waiting'}
                label={condition.label}
              />
            ))}
          </ul>
          {useCase.failures.length > 0 && (
            <>
              <h3>うまくいかないとき</h3>
              <ul>
                {useCase.failures.map((item) => (
                  <Check key={item.key} status={item.status} label={item.label} />
                ))}
              </ul>
            </>
          )}
        </div>
      </section>

      <div className={runStyles.run}>
        <section className={runStyles.stage} aria-label="いまの画面">
          {screen ? (
            // Shown to follow along. Operating it belongs to the run of single operations.
            <fieldset disabled className={styles.replay}>
              <ScreenStage
                screen={screen}
                values={values}
                played={played}
                brokenFields={NO_FIELDS}
                isDouble={false}
              />
            </fieldset>
          ) : (
            <div className={styles.unspecified}>
              <h3>{place.title || '始まる画面'}</h3>
              <p>この画面の設計書はまだありません。</p>
            </div>
          )}
        </section>

        <section className={runStyles.trace} aria-label="試運転の記録">
          {plays.length > 1 && (
            <fieldset className={styles.plays}>
              <legend>どの道を試すか</legend>
              <div className={runStyles.outcomes}>
                {plays.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    data-status={item.status}
                    aria-pressed={item === play}
                    onClick={() => select(item)}
                  >
                    <i aria-hidden="true" />
                    {item.situation}
                    <span className="visually-hidden">（{PLAY_LABELS[item.status]}）</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          <WrittenNotice written={undo} onUndone={() => setUndo(undefined)} />

          {play.status === 'waiting' ? (
            <div className={styles.waiting}>
              <p>ゴールまでの道がつながると、ここを試せます。</p>
              <button type="button" className="btn" onClick={() => select(useCase.success)}>
                成功までの道に戻る
              </button>
            </div>
          ) : (
            <ol className={runStyles.steps}>
              {shown.map((step, index) => (
                <li
                  key={`${play.key}-${index}`}
                  data-state={isOpen(step) ? 'stopped' : step.hole ? 'waived' : 'passed'}
                >
                  <span className={runStyles.station}>
                    {step.place.title !== shown[index - 1]?.place.title && step.place.title}
                  </span>
                  {isOpen(step) ? (
                    <HoleCard
                      key={step.hole!.id}
                      hole={step.hole!}
                      affected={1}
                      onOpenSource={onOpenSource}
                      onAnswer={(fix, answers) =>
                        setUndo({ text: describeWritten(fix), run: onAnswer(fix, answers) })
                      }
                      onWaive={(reason) => {
                        const run = onWaive(step.ownerId, step.hole!, reason);
                        if (run) setUndo({ text: '扱わない理由を「決定記録」に残しました。', run });
                      }}
                    />
                  ) : (
                    <StepDetail step={step} values={readable} onOpenSource={onOpenSource} />
                  )}
                </li>
              ))}
            </ol>
          )}

          {!isRunning && stopIndex < 0 && play.status !== 'waiting' && (
            <div className={runStyles.arrived}>
              <h3>{endingOf(useCase, play)}</h3>
              <div>
                {nextBlocked && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => select(nextBlocked)}
                  >
                    次に止まる道を試す
                  </button>
                )}
                <button
                  type="button"
                  className={nextBlocked ? 'btn' : 'btn btn-primary'}
                  onClick={onOpenList}
                >
                  一覧へ戻る
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

const NO_FIELDS = new Set<string>();

function endingOf(useCase: UseCaseModel, play: UseCasePlay): string {
  if (play !== useCase.success) {
    return play.status === 'waived'
      ? '扱わない範囲を除いて、行き先を確かめました'
      : `${play.returnsTo?.title ?? '行き先'}に着きました`;
  }
  if (!useCase.route) return 'ゴールまでの道は、扱わないと決めました';
  return play.status === 'waived'
    ? '扱わない範囲を除いて、ゴールに着きました'
    : 'ゴールに着きました';
}

function Check({ status, label }: { status: UseCasePlay['status']; label: string }) {
  return (
    <li data-status={status}>
      <i aria-hidden="true" />
      {label}
      <span>{PLAY_LABELS[status]}</span>
    </li>
  );
}

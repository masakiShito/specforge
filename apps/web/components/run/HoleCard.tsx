'use client';

import { useId, useState } from 'react';
import { isAnswered, type Fix, type Hole, type SourceRef } from '@specforge/spec-runtime';

import { SuggestInput } from './SuggestInput';
import styles from './HoleCard.module.css';

interface HoleCardProps {
  hole: Hole;
  /** How many paths stop at this same question. */
  affected: number;
  /** Put the cursor in the first input when the question appears. */
  autoFocus?: boolean;
  onAnswer: (fix: Fix, answers: Record<string, string>) => void;
  onWaive: (reason: string) => void;
  onOpenSource: (source: SourceRef) => void;
}

/** The run has stopped. Ask the question, and take the answer on the spot. */
export function HoleCard({
  hole,
  affected,
  autoFocus = true,
  onAnswer,
  onWaive,
  onOpenSource,
}: HoleCardProps) {
  const id = useId();
  const [mode, setMode] = useState<string>(hole.fixes[0]?.id ?? 'waive');
  const [answers, setAnswers] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      hole.fixes.flatMap((fix) =>
        fix.inputs.flatMap((input) => (input.initial ? [[input.key, input.initial]] : []))
      )
    )
  );
  const [reason, setReason] = useState('');
  const fix = hole.fixes.find((item) => item.id === mode);
  const setAnswer = (key: string, value: string) =>
    setAnswers((prev) => ({ ...prev, [key]: value }));

  return (
    <section className={styles.card} aria-labelledby={`${id}-question`}>
      <p className={styles.stopped}>
        ここから先は、設計書に書かれていません
        {affected > 1 && <span>同じ問いで{affected}本が止まっています</span>}
      </p>
      <h3 id={`${id}-question`}>{hole.question}</h3>
      <p className={styles.why}>
        {hole.why}{' '}
        <button type="button" className="link" onClick={() => onOpenSource(hole.source)}>
          設計書で見る
        </button>
      </p>

      <div className={styles.modes} role="group" aria-label="答え方">
        {hole.fixes.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={mode === item.id}
            onClick={() => setMode(item.id)}
          >
            {item.label}
          </button>
        ))}
        <button type="button" aria-pressed={mode === 'waive'} onClick={() => setMode('waive')}>
          扱わないと決める
        </button>
      </div>

      {fix && (
        <form
          key={fix.id}
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            if (isAnswered(fix, answers)) onAnswer(fix, answers);
          }}
        >
          {fix.inputs.map((input, index) => (
            <div key={input.key} className={styles.field}>
              <label htmlFor={`${id}-${input.key}`}>{input.label}</label>
              {input.type === 'text' && input.suggestions?.length ? (
                <SuggestInput
                  id={`${id}-${input.key}`}
                  value={answers[input.key] ?? ''}
                  suggestions={input.suggestions}
                  placeholder={input.placeholder}
                  autoFocus={autoFocus && index === 0}
                  onChange={(value) => setAnswer(input.key, value)}
                />
              ) : input.type === 'text' ? (
                <input
                  id={`${id}-${input.key}`}
                  className="input"
                  autoFocus={autoFocus && index === 0}
                  autoComplete="off"
                  placeholder={input.placeholder}
                  value={answers[input.key] ?? ''}
                  onChange={(event) => setAnswer(input.key, event.target.value)}
                />
              ) : (
                <select
                  id={`${id}-${input.key}`}
                  className="input"
                  value={answers[input.key] ?? ''}
                  onChange={(event) => setAnswer(input.key, event.target.value)}
                >
                  <option value="">選択してください</option>
                  {input.options?.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
          <div className={styles.submit}>
            <button type="submit" className="btn btn-primary" disabled={!isAnswered(fix, answers)}>
              書き込んで先へ進む
            </button>
            <span>{fix.effect ?? `「${fix.documentTitle}」に書き込みます`}</span>
          </div>
        </form>
      )}

      {mode === 'waive' && (
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            if (reason.trim()) onWaive(reason);
          }}
        >
          <label>
            <span>扱わない理由</span>
            <input
              className="input"
              autoFocus
              autoComplete="off"
              placeholder="例: 全画面共通の部品で対応するため"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <div className={styles.submit}>
            <button type="submit" className="btn btn-primary" disabled={!reason.trim()}>
              理由を残して先へ進む
            </button>
            <span>設計書の「決定記録」に残ります</span>
          </div>
        </form>
      )}
    </section>
  );
}

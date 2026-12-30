'use client';

import { useState } from 'react';
import {
  openQuestions,
  type Fix,
  type Hole,
  type OpenQuestion,
  type SourceRef,
  type SpecModel,
} from '@specforge/spec-runtime';

import { HoleCard } from '../run/HoleCard';
import { describeWritten, WrittenNotice, type Written } from '../run/WrittenNotice';
import styles from './HomeView.module.css';

interface HomeViewProps {
  model: SpecModel;
  documentCount: number;
  onAnswer: (fix: Fix, answers: Record<string, string>) => () => void;
  onWaive: (documentId: string, hole: Hole, reason: string) => (() => void) | undefined;
  onOpenSource: (source: SourceRef) => void;
  onRunPath: (pathId: string) => void;
  onRunUseCase: (useCaseId: string) => void;
  onOpenEditor: () => void;
  onOpenUseCases: () => void;
  onOpenMap: () => void;
}

const keyOf = ({ ownerId, hole }: OpenQuestion) => `${ownerId}\n${hole.id}`;

/** Where to start: the one question to answer next, and the way through the whole tool. */
export function HomeView({
  model,
  documentCount,
  onAnswer,
  onWaive,
  onOpenSource,
  onRunPath,
  onRunUseCase,
  onOpenEditor,
  onOpenUseCases,
  onOpenMap,
}: HomeViewProps) {
  const [postponed, setPostponed] = useState<string[]>([]);
  const [undo, setUndo] = useState<Written>();
  const [hasActed, setHasActed] = useState(false);

  const { coverage } = model;
  const questions = openQuestions(model);
  const waiting = questions.filter((item) => !postponed.includes(keyOf(item)));
  const question = waiting[0] ?? questions[0];
  const reached = model.useCases.filter((item) => item.route && item.status !== 'blocked').length;
  const hasRoutes = coverage.total > 0 || model.useCases.length > 0;

  const postpone = () => {
    if (!question) return;
    // Once every question has been put off, start over with the first.
    setPostponed(waiting.length > 1 ? [...postponed, keyOf(question)] : []);
    setUndo(undefined);
    setHasActed(true);
  };

  const steps: Step[] = [
    {
      title: '設計書を書く',
      status: `${documentCount}件あります`,
      state: hasRoutes ? 'done' : 'current',
      open: onOpenEditor,
    },
    {
      title: 'ユースケースを書く',
      status: model.useCases.length
        ? `${model.useCases.length}件のうち${reached}件がゴールに着きます`
        : 'なくても進められます',
      state: model.useCases.length ? 'done' : 'ahead',
      open: onOpenUseCases,
    },
    {
      title: '問いに答える',
      status: questions.length ? `あと${questions.length}個` : hasRoutes ? '答え終わりました' : '',
      state: !hasRoutes ? 'ahead' : questions.length ? 'current' : 'done',
    },
    {
      title: '路線図で確かめ、テスト項目表を保存する',
      status: coverage.total
        ? `${coverage.total}本のうち${coverage.through + coverage.waived}本が最後まで通ります`
        : '',
      state: hasRoutes && !questions.length ? 'current' : 'ahead',
      open: onOpenMap,
    },
  ];

  return (
    <div className={styles.home}>
      <div className={styles.main}>
        <header className={styles.head}>
          <h2>
            {question
              ? '次に答える問い'
              : hasRoutes
                ? 'すべての問いに答えました'
                : 'まず、設計書を書きます'}
          </h2>
          {question && (
            <p>
              いま分かっている問いは、あと<strong>{questions.length}個</strong>です
            </p>
          )}
        </header>

        <WrittenNotice written={undo} onUndone={() => setUndo(undefined)} />

        {question ? (
          <>
            <p className={styles.where}>
              <span>{describePlace(question)}</span>
              <button
                type="button"
                className="link"
                onClick={() => {
                  const [path] = question.paths;
                  if (path) onRunPath(path.id);
                  else onRunUseCase(question.plays[0]!.useCaseId);
                }}
              >
                試運転で流れを見る
              </button>
            </p>
            <HoleCard
              key={keyOf(question)}
              hole={question.hole}
              affected={question.paths.length + question.plays.length}
              // On the first visit, let people read before a keyboard opens.
              autoFocus={hasActed}
              onOpenSource={onOpenSource}
              onAnswer={(fix, answers) => {
                setHasActed(true);
                setUndo({ text: describeWritten(fix), run: onAnswer(fix, answers) });
              }}
              onWaive={(reason) => {
                setHasActed(true);
                const run = onWaive(question.ownerId, question.hole, reason);
                if (run) setUndo({ text: '扱わない理由を「決定記録」に残しました。', run });
              }}
            />
            {questions.length > 1 && (
              <button type="button" className="btn btn-quiet" onClick={postpone}>
                あとで答える（次の問いへ）
              </button>
            )}
          </>
        ) : (
          <div className={styles.done}>
            <p>
              {hasRoutes
                ? 'どの経路も、設計書だけで最後まで説明できます。テスト項目表を保存できます。'
                : '画面仕様書の「イベント」に1行書くと、試運転が始まり、答えの足りないところがここに問いとして出ます。'}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={hasRoutes ? onOpenMap : onOpenEditor}
            >
              {hasRoutes ? '路線図を見る' : '設計書を開く'}
            </button>
          </div>
        )}
      </div>

      <aside className={styles.side} aria-labelledby="home-steps">
        <h2 id="home-steps">進め方</h2>
        <ol>
          {steps.map((step, index) => (
            <li
              key={step.title}
              data-state={step.state}
              aria-current={step.state === 'current' ? 'step' : undefined}
            >
              <span className={styles.number} aria-hidden="true">
                {step.state === 'done' ? '✓' : index + 1}
              </span>
              <div>
                {step.open ? (
                  <button type="button" onClick={step.open}>
                    {step.title}
                  </button>
                ) : (
                  <p>{step.title}</p>
                )}
                {step.status && <p className={styles.status}>{step.status}</p>}
              </div>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}

interface Step {
  title: string;
  status: string;
  state: 'done' | 'current' | 'ahead';
  open?: () => void;
}

/** The first place a question comes up. */
function describePlace({ paths: [path], plays: [play] }: OpenQuestion): string {
  if (path) return `${path.screenTitle} ／ ${path.eventName} ／ ${path.outcome.label}`;
  return play ? `ユースケース「${play.goal}」 ／ ${play.situation}` : '';
}

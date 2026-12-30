'use client';

import type { Hole, UseCaseModel } from '@specforge/spec-runtime';

import styles from './UseCaseList.module.css';

interface UseCaseListProps {
  useCases: UseCaseModel[];
  onAdd: () => void;
  onEdit: (id: string) => void;
  onRun: (id: string) => void;
}

/** Every use case as a line of screens that ends where the design documents run out. */
export function UseCaseList({ useCases, onAdd, onEdit, onRun }: UseCaseListProps) {
  if (useCases.length === 0) {
    return (
      <div className={styles.empty}>
        <h2>ユースケースを書いてみましょう</h2>
        <p>
          誰が何をしたくて、どうなれば成功かを書くと、いまの設計書でそこまで行けるかを確かめられます。
        </p>
        <button type="button" className="btn btn-primary" onClick={onAdd}>
          ユースケースを書く
        </button>
      </div>
    );
  }

  const reached = useCases.filter((item) => item.route && item.status !== 'blocked').length;
  return (
    <div className={styles.cases}>
      <header className={styles.summary}>
        <div>
          <h2>
            {useCases.length}件のユースケースのうち、ゴールに着くのは
            <strong data-any={reached > 0}>{reached}件</strong>です
          </h2>
          <p>
            いまの設計書だけをたどって、成功の条件と、失敗したときの行き先がそろうかを確かめています。
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onAdd}>
          ユースケースを書く
        </button>
      </header>

      <ul className={styles.list}>
        {useCases.map((useCase) => (
          <li key={useCase.id}>
            <div>
              <h3>
                <button type="button" onClick={() => onEdit(useCase.id)}>
                  {useCase.goal}
                </button>
              </h3>
              <p className={styles.actor}>{useCase.actor}</p>
            </div>
            <Rail useCase={useCase} />
            <Verdict useCase={useCase} />
            <button
              type="button"
              className="btn"
              aria-label={`「${useCase.goal}」を試運転`}
              onClick={() => onRun(useCase.id)}
            >
              試運転
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const isOpen = ({ hole }: { hole: Hole }) => hole.waivedReason === undefined;

function Rail({ useCase }: { useCase: UseCaseModel }) {
  const stations = stationsOf(useCase);
  return (
    <ol
      className={styles.rail}
      style={{ gridTemplateColumns: `repeat(${stations.length}, minmax(0, 1fr))` }}
    >
      {stations.map((station, index) => (
        <li key={index} data-part={station.part}>
          <i aria-hidden="true" />
          <span>
            {station.title}
            {station.part === 'stop' && <span className="visually-hidden">（ここで止まる）</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

type Part = 'done' | 'stop' | 'ahead';

/** Screens on the way, or, while no way is known, how far it gets and where it should end. */
function stationsOf(useCase: UseCaseModel): { title: string; part: Part }[] {
  const { route, start, success, conditions } = useCase;
  const stopped = success.steps.find((step) => step.hole && isOpen({ hole: step.hole }))?.place;
  if (route) {
    const stop = stopped ? route.findIndex((screen) => screen.id === stopped.id) : route.length;
    return route.map((screen, index) => ({
      title: screen.title,
      part: index < stop ? 'done' : index === stop ? 'stop' : 'ahead',
    }));
  }

  const last = conditions.findLast((condition) => condition.kind === 'screen') ?? conditions.at(-1);
  const goal = last?.kind === 'screen' ? last.screen.title : (last?.label ?? 'ゴール');
  const at = stopped?.title ?? start.title;
  const stations: { title: string; part: Part }[] = [];
  if (start.title && start.title !== at) stations.push({ title: start.title, part: 'done' });
  stations.push({ title: at || '始まる画面', part: stopped ? 'stop' : 'done' });
  if (goal !== at) stations.push({ title: goal, part: 'ahead' });
  return stations;
}

function Verdict({ useCase }: { useCase: UseCaseModel }) {
  const { success, failures, route, status } = useCase;
  const open = [
    ...new Map(
      [success, ...failures].flatMap((play) =>
        play.holes
          .filter(isOpen)
          .map(
            ({ hole, ownerId }) =>
              [`${ownerId}\n${hole.id}`, { question: hole.question, play }] as const
          )
      )
    ).values(),
  ];
  const [first] = open;

  if (!first) {
    return (
      <p className={styles.verdict} data-status={status}>
        {status === 'waived' ? '扱わない範囲を除いて、確かめ終わりました' : 'ゴールに着きます'}
      </p>
    );
  }
  return (
    <div className={styles.verdict} data-status="blocked">
      <p>{first.question}</p>
      <p className={styles.rest}>
        {!route
          ? '道がつながると、残りの問いが分かります'
          : [
              first.play === success ? '道はあります' : 'ゴールには着きます',
              open.length > 1 ? `ほか${open.length - 1}問に答えると確かめ終わります` : '',
            ]
              .filter(Boolean)
              .join('。')}
      </p>
    </div>
  );
}

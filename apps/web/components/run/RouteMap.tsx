'use client';

import {
  describeTrigger,
  openQuestions,
  stations,
  testCasesToCsv,
  toTestCases,
  type ScreenModel,
  type OpenQuestion,
  type SpecModel,
  type SpecPath,
} from '@specforge/spec-runtime';

import { downloadAsCsv } from '../../lib/export/download';
import { STATION_LABELS, STATUS_LABELS } from './labels';
import styles from './RouteMap.module.css';

interface RouteMapProps {
  model: SpecModel;
  projectTitle: string;
  onRunPath: (pathId: string) => void;
  onOpenEditor: () => void;
}

/** Every path through the design, drawn as a line that breaks where the documents run out. */
export function RouteMap({ model, projectTitle, onRunPath, onOpenEditor }: RouteMapProps) {
  const { coverage, holes, paths } = model;

  if (coverage.total === 0) {
    return (
      <div className={styles.empty}>
        <h2>まだ走らせる経路がありません</h2>
        <p>画面仕様書の「イベント」に1行書くと、そこから先の経路がここに並びます。</p>
        <button type="button" className="btn btn-primary" onClick={onOpenEditor}>
          設計書を開く
        </button>
      </div>
    );
  }

  const next = openQuestions(model).find((question) => question.paths.length > 0);
  const downloadTestCases = () =>
    downloadAsCsv(testCasesToCsv(toTestCases(model)), `${projectTitle}_テスト項目表.csv`);

  return (
    <div className={styles.map}>
      <header className={styles.summary}>
        <div>
          <h2>
            {coverage.total}本の経路のうち、
            <strong>{coverage.through + coverage.waived}本</strong>
            が最後まで通ります
          </h2>
          <p>
            {holes.length > 0
              ? `残りは、あと${holes.length}個の問いに答えると通ります。`
              : 'どの経路も、設計書だけで最後まで説明できます。'}
          </p>
        </div>
        <div className={styles.actions}>
          <button type="button" className="btn" onClick={downloadTestCases}>
            テスト項目表をCSVで保存
          </button>
          {next && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onRunPath(next.paths[0]!.id)}
            >
              次に答える問いから試運転
            </button>
          )}
        </div>
        <div className={styles.bar} aria-hidden="true">
          {paths.map((path) => (
            <span
              key={path.id}
              data-status={path.status}
              data-next={next && stopsAtQuestion(path, next)}
            />
          ))}
        </div>
        <ul className={styles.legend}>
          {(['through', 'blocked', 'waived'] as const).map((status) => (
            <li key={status}>
              <span data-status={status} aria-hidden="true" />
              {STATUS_LABELS[status]} {coverage[status]}本
            </li>
          ))}
          {next && (
            <li>
              <span data-next aria-hidden="true" />
              次に答える問いで止まる
            </li>
          )}
        </ul>
      </header>

      {model.screens.map((screen) => (
        <ScreenRoutes key={screen.id} screen={screen} next={next} onRunPath={onRunPath} />
      ))}
    </div>
  );
}

/** Whether a path waits for this question first. */
function stopsAtQuestion(path: SpecPath, { hole, ownerId }: OpenQuestion): boolean {
  const first = path.holes.find((item) => item.waivedReason === undefined);
  return path.screenId === ownerId && first?.id === hole.id;
}

function ScreenRoutes({
  screen,
  next,
  onRunPath,
}: {
  screen: ScreenModel;
  next: OpenQuestion | undefined;
  onRunPath: (pathId: string) => void;
}) {
  return (
    <section className={styles.screen} aria-labelledby={`routes-${screen.id}`}>
      <div className={styles.columns}>
        <h3 id={`routes-${screen.id}`}>{screen.title}</h3>
        <div className={styles.stations} aria-hidden="true">
          {stations.map((station) => (
            <span key={station}>{STATION_LABELS[station]}</span>
          ))}
        </div>
      </div>
      {screen.events.length === 0 && (
        <p className={styles.noEvents}>イベントがまだ書かれていません。</p>
      )}
      {screen.events.map((event) => (
        <div key={event.name} className={styles.event}>
          <h4>
            {event.name}
            <span>{event.implicit ? '設計書に記載なし' : describeTrigger(event.trigger)}</span>
          </h4>
          <ul>
            {event.paths.map((path) => (
              <li key={path.id}>
                <Route
                  path={path}
                  isNext={next !== undefined && stopsAtQuestion(path, next)}
                  onRun={() => onRunPath(path.id)}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function Route({
  path,
  isNext,
  onRun,
}: {
  path: SpecPath;
  /** Stops at the question to answer next. */
  isNext: boolean;
  onRun: () => void;
}) {
  const visited = new Set(path.steps.map((step) => step.station));
  const stopIndex = path.stopsAt ? stations.indexOf(path.stopsAt) : stations.length;
  const open = path.holes.filter((hole) => hole.waivedReason === undefined);
  const ending = [...path.steps]
    .reverse()
    .find((step) => !step.hole && (step.message || step.station === 'result'));

  return (
    <button
      type="button"
      className={styles.route}
      data-status={path.status}
      data-next={isNext}
      onClick={onRun}
    >
      <span className={styles.outcome} data-kind={path.outcome.kind}>
        {path.outcome.label}
      </span>
      <span className={styles.rail} aria-hidden="true">
        {stations.map((station, index) => (
          <span
            key={station}
            data-part={index < stopIndex ? 'done' : index === stopIndex ? 'stop' : 'ahead'}
            data-visited={visited.has(station)}
          >
            <i />
          </span>
        ))}
      </span>
      <span className={styles.ending}>
        <span className="visually-hidden">{STATUS_LABELS[path.status]}: </span>
        {open[0]
          ? open[0].question
          : path.status === 'waived'
            ? `扱わない: ${path.holes[0]?.waivedReason}`
            : (ending?.message?.text ?? ending?.title ?? '')}
        {isNext && <strong>次に答える問い</strong>}
        {open.length > 1 && <em>ほか{open.length - 1}問</em>}
      </span>
    </button>
  );
}

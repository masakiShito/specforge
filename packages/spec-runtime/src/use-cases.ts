import {
  fieldFlag,
  fieldReference,
  fieldSource,
  fieldText,
  normalizeName,
  parseMapping,
  referenceId,
  sameName,
  tableRows,
  text,
} from './read';
import type {
  DataChange,
  EntityModel,
  Fix,
  Hole,
  PathStatus,
  RuntimeDocument,
  ScreenEvent,
  ScreenModel,
  ScreenTarget,
  SourceRef,
  SpecPath,
  Step,
  UseCaseCondition,
  UseCaseModel,
  UseCasePlay,
  UseCaseStep,
} from './types';

type DataCondition = Extract<UseCaseCondition, { kind: 'data' }>;

interface World {
  documents: Map<string, RuntimeDocument>;
  screens: ScreenModel[];
  entities: EntityModel[];
}

interface Context extends World {
  id: string;
  goal: string;
  actor: string;
  loggedIn: boolean;
  waived: Map<string, string>;
}

/** One operation on the way: the event played, and the screen the user is on afterwards. */
interface Leg {
  from: string;
  event: ScreenEvent;
  path: SpecPath;
  to: string;
}

const OPERATIONS: Record<string, { noun: string; passive: string; method: string }> = {
  INSERT: { noun: '登録', passive: '登録される', method: 'POST' },
  UPDATE: { noun: '更新', passive: '更新される', method: 'PUT' },
  DELETE: { noun: '削除', passive: '削除される', method: 'DELETE' },
};

/** Try every use case against the screens, as far as the design documents carry it. */
export function compileUseCases(
  documents: RuntimeDocument[],
  screens: ScreenModel[],
  entities: EntityModel[]
): UseCaseModel[] {
  const world: World = {
    documents: new Map(documents.map((document) => [document.id, document])),
    screens,
    entities,
  };
  return documents
    .filter((document) => document.kind === 'use-case')
    .map((document) => compileUseCase(world, document));
}

function compileUseCase(world: World, document: RuntimeDocument): UseCaseModel {
  const context: Context = {
    ...world,
    id: document.id,
    goal: document.title,
    actor: fieldText(document, 'actor/role') || '利用者',
    loggedIn: fieldText(document, 'actor/login') !== 'no',
    waived: new Map(
      tableRows(document, 'decisions/decisions').flatMap(({ row }) =>
        text(row, 'holeId') && text(row, 'reason')
          ? [[text(row, 'holeId'), text(row, 'reason')] as const]
          : []
      )
    ),
  };
  const start = resolveScreen(
    world,
    fieldReference(document, 'start/screen'),
    fieldText(document, 'start/screenName')
  );
  const conditions = readConditions(world, document);

  const { play, metAt, legs } = playGoal(context, document, start, conditions);
  const failures = tableRows(document, 'failures/failures').flatMap(({ row, source }) => {
    const situation = text(row, 'situation');
    if (!situation) return [];
    const target = resolveScreen(world, referenceId(row, 'screen'), text(row, 'screenName'));
    return [
      playFailure(context, `failure-${source.rowIndex ?? 0}`, situation, target, legs, conditions),
    ];
  });

  const plays = [play, ...failures];
  return {
    id: document.id,
    goal: document.title,
    actor: context.actor,
    loggedIn: context.loggedIn,
    precondition: fieldText(document, 'start/precondition'),
    start,
    conditions,
    metAt,
    route: legs && [
      start,
      ...legs.filter((leg) => leg.to !== leg.from).map((leg) => screenTarget(world, leg.to)),
    ],
    success: play,
    failures,
    status: plays.some((item) => item.status === 'blocked')
      ? 'blocked'
      : plays.some((item) => item.status !== 'through')
        ? 'waived'
        : 'through',
  };
}

// ---------------------------------------------------------------------------
// Reading a use case
// ---------------------------------------------------------------------------

function resolveScreen(world: World, id: string | undefined, name: string): ScreenTarget {
  const screen =
    world.screens.find((item) => item.id === id) ??
    world.screens.find((item) => sameName(item.title, name));
  return screen ? { id: screen.id, title: screen.title } : { title: name };
}

const screenTarget = (world: World, id: string): ScreenTarget => ({
  id,
  title: world.screens.find((item) => item.id === id)?.title ?? '',
});

function readConditions(world: World, document: RuntimeDocument): UseCaseCondition[] {
  return tableRows(document, 'success/conditions').flatMap(({ row }): UseCaseCondition[] => {
    const kind = text(row, 'kind');
    if (kind === 'data') {
      const name = text(row, 'entityName');
      const operation = text(row, 'operation');
      const column = text(row, 'column');
      if (!name || !OPERATIONS[operation]) return [];
      const entity = world.entities.find(
        (item) => sameName(item.physicalName, name) || sameName(item.title, name)
      );
      const condition = {
        kind: 'data' as const,
        entity: entity?.physicalName ?? name,
        operation,
        // Documents write the physical name, whichever name the use case was given.
        column:
          entity?.columns.find((item) => sameName(item.key, column) || sameName(item.label, column))
            ?.key ?? column,
        value: text(row, 'value'),
      };
      return [{ ...condition, label: describeChange(world, condition) }];
    }
    const screen = resolveScreen(world, referenceId(row, 'screen'), text(row, 'screenName'));
    if (!screen.title) return [];
    if (kind === 'screen') return [{ kind, screen, label: `${screen.title}に着く` }];
    const fieldKey = text(row, 'fieldKey');
    if (kind !== 'field' || !fieldKey) return [];
    const field = world.screens
      .find((item) => item.id === screen.id)
      ?.fields.find((item) => sameName(item.key, fieldKey));
    return [{ kind, screen, fieldKey, label: `${field?.name ?? fieldKey}が見える` }];
  });
}

function entityTitle(world: World, physicalName: string): string {
  return world.entities.find((item) => item.physicalName === physicalName)?.title ?? physicalName;
}

function columnLabel(world: World, entity: string, column: string): string {
  return (
    world.entities
      .find((item) => item.physicalName === entity)
      ?.columns.find((item) => sameName(item.key, column) || sameName(item.label, column))?.label ??
    column
  );
}

function describeChange(world: World, condition: Omit<DataCondition, 'label'>): string {
  const title = entityTitle(world, condition.entity);
  const passive = OPERATIONS[condition.operation]!.passive;
  if (!condition.column) return `${title}が${passive}`;
  const column = columnLabel(world, condition.entity, condition.column);
  if (!condition.value) return `${title}の${column}が${passive}`;
  return condition.operation === 'UPDATE'
    ? `${title}の${column}が「${condition.value}」になる`
    : `${title}が${column}「${condition.value}」で${passive}`;
}

// ---------------------------------------------------------------------------
// Finding a way
// ---------------------------------------------------------------------------

const successOf = (event: ScreenEvent): SpecPath | undefined =>
  event.paths.find((path) => path.outcome.key === 'success');

function screenOf(world: World, id: string): ScreenModel | undefined {
  return world.screens.find((screen) => screen.id === id);
}

function loadPaths(world: World, screenId: string): SpecPath[] {
  return (screenOf(world, screenId)?.events ?? [])
    .filter((event) => event.trigger === 'onLoad')
    .flatMap((event) => successOf(event) ?? []);
}

function legsFrom(world: World, screenId: string): Leg[] {
  return (screenOf(world, screenId)?.events ?? [])
    .filter((event) => event.trigger !== 'onLoad')
    .flatMap((event) => {
      const path = successOf(event);
      if (!path) return [];
      const to = path.steps.find((step) => step.nextScreenId)?.nextScreenId ?? screenId;
      return [{ from: screenId, event, path, to }];
    });
}

/** The API specification a path calls. */
function apiOf(world: World, path: SpecPath): RuntimeDocument | undefined {
  const call = path.steps.find((step) => step.station === 'api' && !step.hole);
  return call?.source && world.documents.get(call.source.documentId);
}

function needsLogin(world: World, path: SpecPath): boolean {
  const api = apiOf(world, path);
  return api !== undefined && fieldFlag(api, 'endpoint-basic/authRequired');
}

/** Drop the quotes a document may put around a literal. */
const literal = (value: string) => normalizeName(value.replace(/^['"「『]|['"」』]$/g, ''));

function achieves(world: World, change: DataChange, condition: DataCondition): boolean {
  if (change.operation !== condition.operation || !sameName(change.entity, condition.entity)) {
    return false;
  }
  if (!condition.column) return true;
  const names = [condition.column, columnLabel(world, condition.entity, condition.column)];
  const column = change.columns.find((item) =>
    names.some((name) => sameName(item.key, name) || sameName(item.label, name))
  );
  if (!column) return false;
  if (!condition.value) return true;
  return (
    column.origin.kind === 'stated' && literal(column.origin.text) === literal(condition.value)
  );
}

const pathAchieves = (world: World, path: SpecPath, condition: DataCondition): boolean =>
  path.steps.some((step) => step.change && achieves(world, step.change, condition));

/**
 * Shortest way from a screen that passes every wanted screen, makes every wanted
 * change, and ends on a wanted screen. Avoids what the user has no login for,
 * unless there is no other way.
 */
function findWay(
  context: Context,
  start: string,
  screens: string[],
  changes: DataCondition[],
  isAllowed: (leg: Leg) => boolean = () => true
): Leg[] | undefined {
  const goals = [
    ...screens.map((id) => (_paths: SpecPath[], screen: string) => screen === id),
    ...changes.map(
      (change) => (paths: SpecPath[]) => paths.some((path) => pathAchieves(context, path, change))
    ),
  ];

  const search = (isUsable: (leg: Leg) => boolean): Leg[] | undefined => {
    const advance = (done: boolean[], paths: SpecPath[], screen: string) =>
      goals.map((goal, index) => done[index] || goal(paths, screen));
    const queue = [
      {
        screen: start,
        done: advance([], loadPaths(context, start), start),
        way: [] as Leg[],
      },
    ];
    const seen = new Set<string>();
    for (let state = queue.shift(); state; state = queue.shift()) {
      const key = `${state.screen}\n${state.done.map(Number).join('')}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const isEnd = screens.length === 0 || screens.includes(state.screen);
      if (isEnd && state.done.every(Boolean)) return state.way;
      for (const leg of legsFrom(context, state.screen)) {
        if (!isUsable(leg)) continue;
        const played = leg.to === leg.from ? [leg.path] : [leg.path, ...loadPaths(context, leg.to)];
        queue.push({
          screen: leg.to,
          done: advance(state.done, played, leg.to),
          way: [...state.way, leg],
        });
      }
    }
    return undefined;
  };

  const withoutLogin = (leg: Leg) =>
    isAllowed(leg) &&
    ![leg.path, ...loadPaths(context, leg.to)].some((path) => needsLogin(context, path));
  return (context.loggedIn ? undefined : search(withoutLogin)) ?? search(isAllowed);
}

/** Screens that can be reached, nearest first. */
function reachableFrom(world: World, start: string): string[] {
  const found = [start];
  for (const screen of found) {
    for (const leg of legsFrom(world, screen)) {
      if (!found.includes(leg.to)) found.push(leg.to);
    }
  }
  return found;
}

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------

class Play {
  readonly steps: UseCaseStep[] = [];
  constructor(private readonly context: Context) {}

  step(place: ScreenTarget, step: Step): void {
    this.steps.push({ ...step, place, ownerId: this.context.id });
  }

  /** A question of the use case itself, as opposed to one met inside a screen. */
  hole(place: ScreenTarget, hole: Omit<Hole, 'waivedReason'>): void {
    const waivedReason = this.context.waived.get(hole.id);
    this.step(place, {
      station: hole.station,
      title: hole.question,
      detail: waivedReason ? `扱わないと決定: ${waivedReason}` : hole.why,
      source: hole.source,
      hole: { ...hole, waivedReason },
    });
  }

  path(place: ScreenTarget, path: SpecPath): void {
    this.steps.push(...path.steps.map((step) => ({ ...step, place, ownerId: path.screenId })));
    if (this.context.loggedIn || !needsLogin(this.context, path)) return;
    this.hole(place, {
      id: `login|${path.id}`,
      kind: 'login-required',
      station: 'api',
      question: `ログインしていない${this.context.actor}は、「${path.eventName}」でどうなりますか？`,
      why: 'このAPIはログインが必要ですが、ユースケースではログインしていないことになっています。',
      source: useCaseSource(this.context, 'actor/login'),
      fixes: [],
    });
  }

  /** Open a screen: whatever it does by itself. */
  arrive(screenId: string): void {
    for (const path of loadPaths(this.context, screenId)) {
      this.path(screenTarget(this.context, screenId), path);
    }
  }

  follow(legs: Leg[], opensLast = true): void {
    legs.forEach((leg, index) => {
      this.path(screenTarget(this.context, leg.from), leg.path);
      if (leg.to !== leg.from && (opensLast || index < legs.length - 1)) this.arrive(leg.to);
    });
  }

  finish(key: string, situation: string, label = situation, returnsTo?: ScreenTarget): UseCasePlay {
    const holes = new Map<string, UseCasePlay['holes'][number]>();
    for (const { hole, ownerId } of this.steps) {
      if (hole) holes.set(`${ownerId}\n${hole.id}`, { hole, ownerId });
    }
    const all = [...holes.values()];
    const status: PathStatus = all.some(({ hole }) => hole.waivedReason === undefined)
      ? 'blocked'
      : all.length > 0
        ? 'waived'
        : 'through';
    return { key, situation, label, returnsTo, steps: this.steps, holes: all, status };
  }
}

function useCaseSource(context: Context, key: string): SourceRef {
  return fieldSource(context.documents.get(context.id)!, key);
}

function playGoal(
  context: Context,
  document: RuntimeDocument,
  start: ScreenTarget,
  conditions: UseCaseCondition[]
): { play: UseCasePlay; metAt: (number | undefined)[]; legs?: Leg[] } {
  const play = new Play(context);
  const unmet = conditions.map(() => undefined);
  const stop = () => ({ play: play.finish('success', '成功'), metAt: unmet });

  if (!start.title || conditions.length === 0) {
    play.hole(start, {
      id: start.title ? 'blank|conditions' : 'blank|start',
      kind: 'use-case-blank',
      station: 'screen',
      question: start.title ? 'どうなれば成功ですか？' : 'どの画面から始まりますか？',
      why: 'ユースケースにまだ書かれていないので、道を探せません。',
      source: fieldSource(document, start.title ? 'success/conditions' : 'start/screen'),
      fixes: [],
    });
    return stop();
  }
  if (!start.id) {
    askForScreen(play, context, start, 'start/screen');
    return stop();
  }

  const wanted = [
    ...new Map(
      conditions.flatMap((item) =>
        item.kind === 'data' ? [] : [[normalizeName(item.screen.title), item.screen] as const]
      )
    ).values(),
  ];
  const changes = conditions.filter((item) => item.kind === 'data');
  play.step(start, {
    station: 'screen',
    title: 'ここから始める',
    detail: `ログイン${context.loggedIn ? 'している' : 'していない'}${context.actor}`,
  });

  const missing = wanted.find((screen) => !screen.id);
  if (missing) {
    askForScreen(play, context, missing, 'success/conditions');
    return stop();
  }

  const targets = wanted.map((screen) => screen.id!);
  const legs = findWay(context, start.id, targets, changes);
  if (!legs) {
    const onScreens = findWay(context, start.id, targets, []);
    if (onScreens) askForChange(play, context, start.id, onScreens, changes);
    else {
      const reachable = reachableFrom(context, start.id);
      const target = targets.find((id) => !reachable.includes(id)) ?? targets[0]!;
      const from = reachable.filter((id) => id !== target).at(-1) ?? start.id;
      askForRoute(play, context, from, screenTarget(context, target));
    }
    return stop();
  }

  play.arrive(start.id);
  play.follow(legs);
  askForMissingFields(play, context, conditions);
  return {
    play: play.finish('success', '成功'),
    metAt: conditions.map((condition) => metAt(context, play.steps, condition, start.id!)),
    legs,
  };
}

/** First step after which a condition holds. */
function metAt(
  context: Context,
  steps: UseCaseStep[],
  condition: UseCaseCondition,
  startId: string
): number | undefined {
  const find = (test: (step: UseCaseStep) => boolean) => {
    const index = steps.findIndex(test);
    return index < 0 ? undefined : index;
  };
  if (condition.kind === 'data') {
    return find((step) => step.change !== undefined && achieves(context, step.change, condition));
  }
  const arrived =
    condition.screen.id === startId ? 0 : find((step) => step.nextScreenId === condition.screen.id);
  if (condition.kind === 'screen' || arrived === undefined) return arrived;
  return (
    find(
      (step) =>
        step.place.id === condition.screen.id &&
        step.station === 'result' &&
        (step.flows ?? []).some((flow) => sameName(flow.key, condition.fieldKey))
    ) ??
    // Something to fill in is visible as soon as the screen opens.
    (screenOf(context, condition.screen.id!)?.fields.some(
      (field) => field.editable && sameName(field.key, condition.fieldKey)
    )
      ? arrived
      : undefined)
  );
}

function playFailure(
  context: Context,
  key: string,
  situation: string,
  target: ScreenTarget,
  legs: Leg[] | undefined,
  conditions: UseCaseCondition[]
): UseCasePlay {
  const label = target.title ? `「${situation}」のあと、${target.title}に着く` : situation;
  const play = new Play(context);
  if (!legs) {
    return { key, situation, label, returnsTo: target, steps: [], holes: [], status: 'waiting' };
  }

  const latest = [...legs].reverse();
  const leg = latest.find((item) => pathFor(item.event, situation));
  // The operation that matters most: the one making a wanted change, else the last one.
  const main =
    latest.find((item) =>
      conditions.some(
        (condition) => condition.kind === 'data' && pathAchieves(context, item.path, condition)
      )
    ) ?? latest.find((item) => apiOf(context, item.path));

  if (!leg) {
    const api = main && apiOf(context, main.path);
    const place = main ? screenTarget(context, main.from) : target;
    if (main) {
      play.step(place, { ...main.path.steps[0]! });
    }
    play.hole(place, {
      id: `failure|${normalizeName(situation)}`,
      kind: 'no-error-response',
      station: 'api',
      question: `「${situation}」とき、APIは何を返しますか？`,
      why: api
        ? `${api.title}のエラーに、当てはまるものがありません。`
        : 'ゴールまでの道に、APIを呼ぶ操作がありません。',
      source: api
        ? fieldSource(api, 'error-responses/error-responses')
        : useCaseSource(context, 'failures/failures'),
      fixes: api
        ? [
            {
              id: 'error',
              label: 'エラーを書く',
              documentId: api.id,
              documentTitle: api.title,
              fieldId: fieldSource(api, 'error-responses/error-responses').fieldId,
              inputs: [
                { key: 'errorCode', label: 'エラーコード', type: 'text', placeholder: '例: 409' },
                { key: 'condition', label: '発生条件', type: 'text', initial: situation },
              ],
              write: { op: 'append-row', row: {} },
            },
          ]
        : [],
    });
    return play.finish(key, situation, label, target);
  }

  const path = pathFor(leg.event, situation)!;
  const place = screenTarget(context, leg.from);
  play.path(place, path);
  if (!target.title || target.id === leg.from) {
    play.step(place, { station: 'result', title: `${place.title}に残る` });
    return play.finish(key, situation, label, target);
  }
  if (!target.id) {
    askForScreen(play, context, target, 'failures/failures');
    return play.finish(key, situation, label, target);
  }

  // The operation has just failed, so its success cannot be part of the way back.
  const way = findWay(
    context,
    leg.from,
    [target.id],
    [],
    (item) => item.from !== leg.from || item.event !== leg.event
  );
  if (way) play.follow(way, false);
  else {
    const shown = path.steps.find((step) => step.message)?.message?.text;
    askForRoute(play, context, leg.from, target, { situation, shown });
  }
  return play.finish(key, situation, label, target);
}

/** The unhappy ending of an event that a wording is about, such as "在庫不足". */
function pathFor(event: ScreenEvent, situation: string): SpecPath | undefined {
  const wanted = normalizeName(situation);
  return event.paths.find(({ outcome }) => {
    if (outcome.kind === 'success') return false;
    if (outcome.key === wanted) return true;
    const label = normalizeName(outcome.label.replace(`（${outcome.key}）`, ''));
    return label !== '' && (label.includes(wanted) || wanted.includes(label));
  });
}

// ---------------------------------------------------------------------------
// Questions
// ---------------------------------------------------------------------------

function askForScreen(play: Play, context: Context, screen: ScreenTarget, writtenIn: string): void {
  play.hole(screen, {
    id: `screen|${normalizeName(screen.title)}`,
    kind: 'screen-missing',
    station: 'screen',
    question: `「${screen.title}」は、何をする画面ですか？`,
    why: 'ユースケースに出てきますが、この画面の設計書がありません。',
    source: useCaseSource(context, writtenIn),
    fixes: [
      {
        id: 'screen',
        label: '画面仕様書を作る',
        documentId: '',
        documentTitle: screen.title,
        fieldId: '',
        effect: `「${screen.title}」の画面仕様書を作ります`,
        inputs: [
          {
            key: 'purpose',
            label: '画面の目的',
            type: 'text',
            placeholder: '例: カートの中身を確認し、数量を変える',
          },
        ],
        creates: {
          kind: 'screen-spec',
          title: screen.title,
          values: {},
          inputs: [{ input: 'purpose', field: 'overview/purpose' }],
        },
      },
    ],
  });
}

function askForRoute(
  play: Play,
  context: Context,
  fromId: string,
  target: ScreenTarget,
  failure?: { situation: string; shown?: string }
): void {
  const from = screenTarget(context, fromId);
  const events = fieldSource(context.documents.get(fromId)!, 'events/events');
  const base = { documentId: fromId, documentTitle: from.title, fieldId: events.fieldId };
  const others = context.screens.filter((screen) => screen.id !== fromId);
  // Screens that already lead to the target: linking to one of them is enough.
  const leading = others.filter(
    (screen) => screen.id !== target.id && reachableFrom(context, screen.id).includes(target.id!)
  );
  const suggested =
    failure || leading.length === 0 ? target.id : leading.length === 1 ? leading[0]!.id : undefined;
  const eventName = {
    key: 'eventName',
    label: '操作の名前',
    type: 'text' as const,
    placeholder: failure ? `例: ${target.title}に戻る` : '例: 次へ進む',
  };

  const fixes: Fix[] = [
    {
      ...base,
      id: 'event',
      label: 'この画面に操作を加える',
      inputs: [
        eventName,
        {
          key: 'nextScreen',
          label: '移る先',
          type: 'reference',
          initial: suggested,
          options: others.map((screen) => ({ value: screen.id, label: screen.title })),
        },
      ],
      write: { op: 'append-row', row: { triggerType: 'onClick', actionType: '画面遷移' } },
    },
    // Operations that already say "moves on" without saying where.
    ...legsFrom(context, fromId).flatMap(({ event, path }) =>
      path.holes
        .filter((hole) => hole.id === `${event.name}|next-screen`)
        .flatMap((hole) =>
          hole.fixes.map((fix) => ({
            ...fix,
            id: `event-${event.name}`,
            label: `「${event.name}」の行き先を決める`,
          }))
        )
    ),
  ];
  if (!failure) {
    fixes.push({
      ...base,
      id: 'new-screen',
      label: '新しい画面を作る',
      effect: `画面仕様書を1つ作り、「${from.title}」から移れるようにします`,
      inputs: [
        eventName,
        { key: 'title', label: '画面の名前', type: 'text', placeholder: '例: お届け先入力画面' },
      ],
      creates: {
        kind: 'screen-spec',
        title: '{title}',
        values: {},
        inputs: [{ input: 'title' }],
        linkColumn: 'nextScreen',
      },
      write: { op: 'append-row', row: { triggerType: 'onClick', actionType: '画面遷移' } },
    });
  }

  play.hole(from, {
    id: failure
      ? `return|${normalizeName(failure.situation)}|${fromId}|${target.id}`
      : `route|${fromId}|${target.id}`,
    kind: 'no-route',
    station: 'screen',
    question: failure
      ? `「${failure.situation}」のあと、どうやって${target.title}へ移りますか？`
      : `${context.actor}は、${from.title}からどう進みますか？`,
    why: failure?.shown
      ? `画面には「${failure.shown}」と出ますが、${target.title}へ移る操作がありません。`
      : `${from.title}から${target.title}までの道が、設計書にありません。${
          !failure && leading.length > 0
            ? `${leading.map((screen) => screen.title).join('、')}からの道はあります。`
            : ''
        }`,
    source: events,
    fixes,
  });
}

function askForChange(
  play: Play,
  context: Context,
  startId: string,
  way: Leg[],
  changes: DataCondition[]
): void {
  const change = changes.find((item) => !findWay(context, startId, [], [item])) ?? changes[0]!;
  const fromId = way.at(-1)?.from ?? startId;
  const from = screenTarget(context, fromId);
  const events = fieldSource(context.documents.get(fromId)!, 'events/events');
  const title = entityTitle(context, change.entity);
  const operation = OPERATIONS[change.operation]!;
  const column = change.column && columnLabel(context, change.entity, change.column);
  const statement = change.column && change.value ? `${change.column} = ${change.value}` : '';

  const reached = new Set(reachableFrom(context, startId));
  const near = context.screens
    .filter((screen) => reached.has(screen.id))
    .flatMap((screen) => screen.events.flatMap((event) => successOf(event) ?? []))
    .flatMap((path) => path.steps)
    .find((step) => step.change && achieves(context, step.change, { ...change, column: '' }));

  const fixes: Fix[] = [];
  if (near?.source && change.column) {
    const api = context.documents.get(near.source.documentId)!;
    const row = tableRows(api, 'data-access/data-access').find(
      (item) => item.source.rowIndex === near.source!.rowIndex
    );
    if (row && !parseMapping(text(row.row, 'mapping')).has(normalizeName(change.column))) {
      fixes.push({
        id: 'mapping',
        label: `「${api.title}」に書き足す`,
        documentId: api.id,
        documentTitle: api.title,
        fieldId: near.source.fieldId,
        inputs: [
          {
            key: 'value',
            label: `${column} =`,
            type: 'text',
            initial: change.value || undefined,
            placeholder: '例: 処理した日時',
          },
        ],
        write: {
          op: 'add-mapping',
          rowIndex: near.source.rowIndex ?? 0,
          columnKey: 'mapping',
          name: change.column,
        },
      });
    }
  }
  // An operation that calls an API which does not say yet what it changes.
  const silent = [...reached]
    .flatMap((id) => legsFrom(context, id))
    .flatMap((leg) => apiOf(context, leg.path) ?? [])
    .find(
      (api) =>
        fieldText(api, 'endpoint-basic/httpMethod') !== 'GET' &&
        tableRows(api, 'data-access/data-access').length === 0
    );
  if (silent) {
    fixes.push({
      id: 'data',
      label: `「${silent.title}」に書き足す`,
      documentId: silent.id,
      documentTitle: silent.title,
      fieldId: fieldSource(silent, 'data-access/data-access').fieldId,
      inputs: statement
        ? [{ key: 'mapping', label: '値の決め方', type: 'text', initial: statement }]
        : [],
      write: {
        op: 'append-row',
        row: { operation: change.operation, entityName: change.entity },
      },
    });
  }
  fixes.push({
    id: 'operation',
    label: 'この画面に操作を加える',
    documentId: fromId,
    documentTitle: from.title,
    fieldId: events.fieldId,
    effect: `「${from.title}」に操作を加え、API仕様書を1つ作ります`,
    inputs: [
      { key: 'eventName', label: '操作の名前', type: 'text', placeholder: '例: 注文を取り消す' },
      {
        key: 'endpoint',
        label: '呼び出すAPIのパス',
        type: 'text',
        placeholder: '例: /api/v1/orders/cancel',
      },
    ],
    creates: {
      kind: 'api-spec',
      title: '{eventName}API',
      values: {
        'endpoint-basic/httpMethod': operation.method,
        'endpoint-basic/authRequired': context.loggedIn,
        'data-access/data-access': [
          { operation: change.operation, entityName: change.entity, mapping: statement },
        ],
      },
      inputs: [{ input: 'endpoint', field: 'endpoint-basic/endpoint' }],
      linkColumn: 'apiRef',
    },
    write: { op: 'append-row', row: { triggerType: 'onClick', actionType: 'API呼出' } },
  });

  const wanted = column
    ? `「${title}」の${column}を${change.value ? `「${change.value}」にする` : '変える'}`
    : `「${title}」を${operation.noun}する`;
  play.hole(from, {
    id: `change|${change.operation}|${change.entity}|${change.column}|${change.value}`,
    kind: 'no-data-change',
    station: 'data',
    question: `「${context.goal}」は、どの操作で行いますか？`,
    why: near
      ? `「${title}」を${operation.noun}する操作はありますが、${wanted}とは書かれていません。`
      : `${wanted}操作が、${screenTarget(context, startId).title}から行ける範囲の設計書にありません。`,
    source: events,
    fixes,
  });
}

function askForMissingFields(play: Play, context: Context, conditions: UseCaseCondition[]): void {
  for (const condition of conditions) {
    if (condition.kind !== 'field') continue;
    const screen = screenOf(context, condition.screen.id!);
    if (!screen || screen.fields.some((field) => sameName(field.key, condition.fieldKey))) continue;
    const source = fieldSource(context.documents.get(screen.id)!, 'screen-fields/screen-fields');
    play.hole(condition.screen, {
      id: `field|${screen.id}|${condition.fieldKey}`,
      kind: 'field-unsourced',
      station: 'result',
      question: `${screen.title}に「${condition.fieldKey}」を出しますか？`,
      why: '成功の条件にある項目ですが、画面項目に書かれていません。',
      source,
      fixes: [
        {
          id: 'field',
          label: '画面項目に加える',
          documentId: screen.id,
          documentTitle: screen.title,
          fieldId: source.fieldId,
          inputs: [{ key: 'name', label: '項目名', type: 'text', placeholder: '例: 注文番号' }],
          write: {
            op: 'append-row',
            row: {
              fieldKey: condition.fieldKey,
              inputType: 'label',
              required: false,
              editable: false,
            },
          },
        },
      ],
    });
  }
}

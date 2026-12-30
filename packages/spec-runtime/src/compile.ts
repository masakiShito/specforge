import { findMessage, nextMessageId, type FoundMessage } from './messages';
import {
  fieldFlag,
  fieldSource,
  fieldText,
  normalizeName,
  parseMapping,
  referenceId,
  sameName,
  tableRows,
  text,
  type LocatedRow,
} from './read';
import { parseRules } from './rules';
import { suggestMessages, suggestSources } from './suggest';
import { compileUseCases } from './use-cases';
import { describeTrigger } from './words';
import type {
  Constraint,
  Fix,
  Hole,
  HoleKind,
  Outcome,
  RuntimeDocument,
  ScreenEvent,
  ScreenField,
  ScreenModel,
  SourceRef,
  SpecModel,
  SpecPath,
  Station,
  Step,
  ValueFlow,
  ValueOrigin,
} from './types';

interface Api {
  document: RuntimeDocument;
  title: string;
  endpoint: string;
  method: string;
  needsLogin: boolean;
  parameters: LocatedRow[];
  responses: LocatedRow[];
  errors: LocatedRow[];
  operations: LocatedRow[];
}

interface Entity {
  title: string;
  physicalName: string;
  source: SourceRef;
  attributes: LocatedRow[];
}

interface Catalog {
  screens: RuntimeDocument[];
  apis: Api[];
  entities: Entity[];
  relationships: LocatedRow[];
  entityDocument?: RuntimeDocument;
  validations: LocatedRow[];
  titles: Map<string, string>;
}

/** What one event is bound to, before it is played out. */
interface Binding {
  name: string;
  trigger: string;
  action: string;
  target: string;
  implicit: boolean;
  source: SourceRef;
  api?: Api;
  apiInferred: boolean;
  nextScreen?: RuntimeDocument;
  nextInferred: boolean;
}

interface Context {
  catalog: Catalog;
  document: RuntimeDocument;
  fields: ScreenField[];
  fieldRows: LocatedRow[];
  constraints: Constraint[];
  messages: LocatedRow[];
  bindings: Binding[];
  /** APIs of screens that lead here; their responses can be carried over. */
  incoming: Api[];
  waived: Map<string, string>;
}

const CALLS_API = /api|取得|検索|送信|登録|更新|削除|保存|呼出|呼び出|fetch|submit/i;
const MOVES = /遷移|移動|戻る|navigate/i;
const TIMESTAMP = /^(created|updated)_?at$/i;

/** Execute every path the design documents describe and report where they stop. */
export function compileSpec(documents: RuntimeDocument[]): SpecModel {
  const catalog = buildCatalog(documents);
  const contexts = catalog.screens.map((document) => buildContext(catalog, document));

  for (const context of contexts) {
    context.incoming = contexts.flatMap((other) =>
      other.bindings.flatMap((binding) =>
        binding.nextScreen?.id === context.document.id && binding.api ? [binding.api] : []
      )
    );
  }

  const screens = contexts.map(
    (context): ScreenModel => ({
      id: context.document.id,
      title: context.document.title,
      purpose: fieldText(context.document, 'overview/purpose'),
      fields: context.fields,
      constraints: context.constraints,
      events: context.bindings.map(
        (binding): ScreenEvent => ({
          name: binding.name,
          trigger: binding.trigger,
          implicit: binding.implicit,
          target: binding.target,
          source: binding.source,
          paths: outcomesOf(context, binding).map((outcome) => play(context, binding, outcome)),
        })
      ),
    })
  );

  const paths = screens.flatMap((screen) => screen.events.flatMap((event) => event.paths));
  const holes = new Map<string, SpecModel['holes'][number]>();
  for (const path of paths) {
    for (const hole of path.holes) {
      if (hole.waivedReason !== undefined) continue;
      const key = `${path.screenId}\n${hole.id}`;
      const entry = holes.get(key) ?? { hole, screenId: path.screenId, paths: [] };
      entry.paths.push(path);
      holes.set(key, entry);
    }
  }

  const count = (status: SpecPath['status']) =>
    paths.filter((path) => path.status === status).length;
  const entities = catalog.entities.map((entity) => ({
    title: entity.title,
    physicalName: entity.physicalName,
    columns: entity.attributes.map(({ row }) => {
      const key = text(row, 'physicalName') || text(row, 'attributeName');
      return { key, label: text(row, 'attributeName') || key };
    }),
  }));
  return {
    screens,
    paths,
    entities,
    useCases: compileUseCases(documents, screens, entities),
    holes: [...holes.values()],
    coverage: {
      total: paths.length,
      through: count('through'),
      blocked: count('blocked'),
      waived: count('waived'),
    },
  };
}

// ---------------------------------------------------------------------------
// Reading the documents
// ---------------------------------------------------------------------------

function buildCatalog(documents: RuntimeDocument[]): Catalog {
  const ofKind = (kind: string) => documents.filter((document) => document.kind === kind);
  const entityDocuments = ofKind('er-spec');
  const attributes = entityDocuments.flatMap((item) => tableRows(item, 'attributes/attributes'));

  return {
    screens: ofKind('screen-spec'),
    apis: ofKind('api-spec').map((document) => ({
      document,
      title: document.title,
      endpoint: fieldText(document, 'endpoint-basic/endpoint'),
      method: fieldText(document, 'endpoint-basic/httpMethod') || 'GET',
      needsLogin: fieldFlag(document, 'endpoint-basic/authRequired'),
      parameters: tableRows(document, 'request-parameters/request-parameters'),
      responses: tableRows(document, 'response-parameters/response-parameters'),
      errors: tableRows(document, 'error-responses/error-responses').filter(({ row }) =>
        text(row, 'errorCode')
      ),
      operations: tableRows(document, 'data-access/data-access'),
    })),
    entities: entityDocuments
      .flatMap((item) => tableRows(item, 'entities/entities'))
      .map(({ row, source }) => {
        const title = text(row, 'entityName');
        const physicalName = text(row, 'physicalName') || title;
        return {
          title: title || physicalName,
          physicalName,
          source,
          attributes: attributes.filter((attribute) => {
            const owner = text(attribute.row, 'entityName');
            return sameName(owner, title) || sameName(owner, physicalName);
          }),
        };
      }),
    relationships: entityDocuments.flatMap((item) =>
      tableRows(item, 'relationships/relationships')
    ),
    entityDocument: entityDocuments[0],
    validations: ofKind('business-rule').flatMap((item) =>
      tableRows(item, 'validations/validations')
    ),
    titles: new Map(documents.map((document) => [document.id, document.title])),
  };
}

function buildContext(catalog: Catalog, document: RuntimeDocument): Context {
  const fieldRows = tableRows(document, 'screen-fields/screen-fields');
  const fields = fieldRows.map(({ row, source }): ScreenField => {
    const inputType = text(row, 'inputType') || 'text';
    const note = text(row, 'note');
    const choices =
      text(row, 'options') ||
      (/^(select|radio)$/.test(inputType) && /[/|／]/.test(note) ? note : '');
    return {
      key: text(row, 'fieldKey') || text(row, 'name'),
      name: text(row, 'name') || text(row, 'fieldKey'),
      inputType,
      required: row['required'] === true,
      editable: row['editable'] !== false && !/^(label|button)$/.test(inputType),
      visibleCondition: text(row, 'visibleCondition'),
      options: choices
        .split(/[/|／]/)
        .map((choice) => choice.trim())
        .filter(Boolean)
        .map((choice) => {
          const [value = '', label = ''] = choice.split(/[=＝](.*)/).map((part) => part.trim());
          return { value, label: label || value };
        }),
      note,
      source,
    };
  });

  const constraints = fields.flatMap((field, index): Constraint[] => {
    if (!field.editable) return [];
    const own = [
      ...(field.required ? ([{ type: 'required' }] as const) : []),
      ...parseRules(text(fieldRows[index]!.row, 'validationRule')),
    ].map((rule) => ({
      fieldKey: field.key,
      fieldName: field.name,
      rule,
      source: field.source,
    }));
    const business = catalog.validations
      .filter(({ row }) => {
        const target = text(row, 'target');
        return sameName(target, field.key) || sameName(target, field.name);
      })
      .flatMap(({ row, source }) =>
        parseRules(text(row, 'validationType') === 'required' ? 'required' : text(row, 'rule')).map(
          (rule) => ({
            fieldKey: field.key,
            fieldName: field.name,
            rule,
            message: text(row, 'errorMessage') || undefined,
            source,
          })
        )
      );
    return [...own, ...business];
  });

  const bindings = tableRows(document, 'events/events').map((item) =>
    bindEvent(catalog, document, item)
  );
  if (!bindings.some((binding) => binding.trigger === 'onLoad')) {
    const showsValues = fields.some((field) => field.inputType === 'label');
    if (showsValues) {
      bindings.unshift({
        name: '画面を開く',
        trigger: 'onLoad',
        action: '',
        target: '',
        implicit: true,
        source: fieldSource(document, 'events/events'),
        apiInferred: false,
        nextInferred: false,
      });
    }
  }

  return {
    catalog,
    document,
    fields,
    fieldRows,
    constraints,
    messages: tableRows(document, 'messages/messages'),
    bindings,
    incoming: [],
    waived: new Map(
      tableRows(document, 'decisions/decisions').flatMap(({ row }) =>
        text(row, 'holeId') && text(row, 'reason')
          ? [[text(row, 'holeId'), text(row, 'reason')] as const]
          : []
      )
    ),
  };
}

function bindEvent(
  catalog: Catalog,
  document: RuntimeDocument,
  { row, source }: LocatedRow
): Binding {
  const name = text(row, 'eventName') || `イベント${(source.rowIndex ?? 0) + 1}`;
  const target = text(row, 'target');
  const action = text(row, 'actionType');

  const statedApi = catalog.apis.find((api) => api.document.id === referenceId(row, 'apiRef'));
  const connected = tableRows(document, 'api-connections/api-connections').find((connection) =>
    normalizeName(text(connection.row, 'timing')).includes(normalizeName(name))
  );
  const guessedApi =
    catalog.apis.find((api) => sameName(api.title, target) || sameName(api.endpoint, target)) ??
    (connected &&
      catalog.apis.find((api) => api.document.id === referenceId(connected.row, 'apiRef')));

  const statedScreen = catalog.screens.find(
    (screen) => screen.id === referenceId(row, 'nextScreen')
  );
  const guessedScreen = catalog.screens.find((screen) => sameName(screen.title, target));

  return {
    name,
    trigger: text(row, 'triggerType') || 'onClick',
    action,
    target,
    implicit: false,
    source,
    api: statedApi ?? guessedApi,
    apiInferred: !statedApi,
    nextScreen: statedScreen ?? guessedScreen,
    nextInferred: !statedScreen,
  };
}

// ---------------------------------------------------------------------------
// Outcomes
// ---------------------------------------------------------------------------

function outcomesOf(context: Context, binding: Binding): Outcome[] {
  const outcomes: Outcome[] = [{ key: 'success', label: '成功', kind: 'success' }];
  const { api } = binding;
  if (!api) return outcomes;

  const isLoad = binding.trigger === 'onLoad';
  if (/^(onSubmit|onClick)$/.test(binding.trigger) && context.constraints.length > 0) {
    outcomes.push({ key: 'invalid', label: '入力に誤り', kind: 'invalid' });
  }
  if (api.errors.length === 0) {
    outcomes.push({ key: 'error', label: 'APIが失敗', kind: 'error' });
  }
  for (const { row } of api.errors) {
    const code = text(row, 'errorCode');
    if (outcomes.some((outcome) => outcome.key === code)) continue;
    const label = text(row, 'condition') || text(row, 'errorName');
    outcomes.push({ key: code, label: label ? `${label}（${code}）` : code, kind: 'error' });
  }

  outcomes.push({ key: 'network', label: '通信が切れた', kind: 'hazard' });
  if (api.needsLogin && !api.errors.some(({ row }) => text(row, 'errorCode') === '401')) {
    outcomes.push({ key: 'expired', label: 'ログインが切れた', kind: 'hazard' });
  }
  if (api.method !== 'GET' && !isLoad) {
    outcomes.push({ key: 'double', label: '続けて2回押した', kind: 'hazard' });
  }
  if (api.method === 'GET' && api.responses.some(({ row }) => text(row, 'dataType') === 'array')) {
    outcomes.push({ key: 'empty', label: '結果が0件', kind: 'hazard' });
  }
  return outcomes;
}

// ---------------------------------------------------------------------------
// Playing one path
// ---------------------------------------------------------------------------

/** Collects steps, and turns each unanswered question into a hole. */
class Run {
  readonly steps: Step[] = [];
  constructor(private readonly context: Context) {}

  step(step: Step): void {
    this.steps.push(step);
  }

  hole(input: {
    id: string;
    /** Id under which earlier versions recorded a decision on this question. */
    formerId?: string;
    kind: HoleKind;
    station: Station;
    question: string;
    why: string;
    source: SourceRef;
    fixes?: Fix[];
  }): void {
    const { formerId, ...rest } = input;
    const hole: Hole = {
      ...rest,
      fixes: input.fixes ?? [],
      waivedReason:
        this.context.waived.get(input.id) ?? this.context.waived.get(formerId ?? input.id),
    };
    this.steps.push({
      station: hole.station,
      title: hole.question,
      detail: hole.waivedReason ? `扱わないと決定: ${hole.waivedReason}` : hole.why,
      source: hole.source,
      hole,
    });
  }
}

function play(context: Context, binding: Binding, outcome: Outcome): SpecPath {
  const run = new Run(context);
  run.step({
    station: 'screen',
    title: binding.name,
    detail: [describeTrigger(binding.trigger), binding.action].filter(Boolean).join(' · '),
    source: binding.implicit ? undefined : binding.source,
  });

  if (outcome.key === 'success') playSuccess(run, context, binding);
  else if (outcome.key === 'invalid') playInvalid(run, context, binding);
  else playFailure(run, context, binding, outcome);

  const holes = run.steps.flatMap((step) => (step.hole ? [step.hole] : []));
  const open = holes.find((hole) => hole.waivedReason === undefined);
  return {
    id: `${context.document.id}|${binding.name}|${outcome.key}`,
    screenId: context.document.id,
    screenTitle: context.document.title,
    eventName: binding.name,
    outcome,
    steps: run.steps,
    holes,
    status: open ? 'blocked' : holes.length > 0 ? 'waived' : 'through',
    stopsAt: open?.station,
  };
}

function playSuccess(run: Run, context: Context, binding: Binding): void {
  const { api } = binding;

  if (!api) {
    playLocal(run, context, binding);
    return;
  }

  const confirm = findMessage(context.messages, {
    eventName: binding.name,
    outcome: 'confirm',
    phrases: [binding.name],
  });
  if (confirm && binding.trigger !== 'onLoad') {
    run.step({ ...messageStep(confirm, 'screen'), title: '確認ダイアログを出す' });
  }
  if (/^(onSubmit|onClick)$/.test(binding.trigger) && context.constraints.length > 0) {
    run.step({
      station: 'check',
      title: '入力を検査する',
      detail: `${new Set(context.constraints.map((item) => item.fieldKey)).size}項目を検査して通過`,
      source: context.constraints[0]!.source,
    });
  }

  const flows = callApi(run, context, binding, api);
  changeData(run, context, api, flows);
  finish(run, context, binding, api);
}

/** An event that never leaves the screen. */
function playLocal(run: Run, context: Context, binding: Binding): void {
  const { document, catalog } = context;
  if (binding.implicit) {
    showFields(run, context, undefined);
    return;
  }

  if (
    !MOVES.test(binding.action) &&
    (binding.trigger === 'onSubmit' || CALLS_API.test(binding.action))
  ) {
    run.hole({
      id: `${binding.name}|api`,
      kind: 'api-undecided',
      station: 'api',
      question: `「${binding.name}」はどのAPIを呼びますか？`,
      why: binding.target
        ? `対象の「${binding.target}」に当たるAPI仕様書がありません。`
        : '処理種別からはAPIを呼ぶように読めますが、相手が書かれていません。',
      source: { ...binding.source, columnKey: 'apiRef' },
      fixes: catalog.apis.length
        ? [
            {
              id: 'api',
              label: '呼び出すAPIを決める',
              documentId: document.id,
              documentTitle: document.title,
              fieldId: binding.source.fieldId,
              inputs: [
                {
                  key: 'value',
                  label: 'API仕様書',
                  type: 'reference',
                  options: catalog.apis.map((api) => ({
                    value: api.document.id,
                    label: api.title,
                  })),
                },
              ],
              write: {
                op: 'set-cell',
                rowIndex: binding.source.rowIndex ?? 0,
                columnKey: 'apiRef',
              },
            },
          ]
        : [],
    });
    return;
  }

  if (binding.nextScreen) {
    run.step(moveStep(binding));
    return;
  }

  if (MOVES.test(binding.action)) {
    run.hole({
      id: `${binding.name}|next-screen`,
      kind: 'target-missing',
      station: 'result',
      question: `「${binding.name}」のあと、どの画面へ移りますか？`,
      why: binding.target
        ? `対象の「${binding.target}」に当たる画面仕様書がありません。`
        : '画面遷移と書かれていますが、行き先がありません。',
      source: { ...binding.source, columnKey: 'nextScreen' },
      fixes: [nextScreenFix(context, binding)],
    });
    return;
  }

  if (!binding.target) {
    run.hole({
      id: `${binding.name}|target`,
      kind: 'target-missing',
      station: 'result',
      question: `「${binding.name}」は画面の何を変えますか？`,
      why: '対象が空欄なので、何が起きるのか読み取れません。',
      source: { ...binding.source, columnKey: 'target' },
      fixes: [
        {
          id: 'target',
          label: '対象を書く',
          documentId: document.id,
          documentTitle: document.title,
          fieldId: binding.source.fieldId,
          inputs: [
            {
              key: 'value',
              label: '対象',
              type: 'text',
              placeholder: '例: 支払い方法',
              suggestions: context.fields.map((field) => ({
                value: field.key,
                label: field.name,
                group: '画面の項目',
              })),
            },
          ],
          write: {
            op: 'set-cell',
            rowIndex: binding.source.rowIndex ?? 0,
            columnKey: 'target',
          },
        },
      ],
    });
    return;
  }

  const target = context.fields.find((field) => sameName(field.key, binding.target));
  const dependents = context.fields.filter((field) =>
    field.visibleCondition.includes(binding.target)
  );
  run.step({
    station: 'result',
    title: `「${target?.name ?? binding.target}」に応じて画面を変える`,
    detail: dependents.length
      ? `表示が変わる項目: ${dependents.map((field) => field.name).join('、')}`
      : binding.action,
    source: binding.source,
  });
}

function playInvalid(run: Run, context: Context, binding: Binding): void {
  const { messages } = context;
  const byField = new Map<string, Constraint[]>();
  for (const constraint of context.constraints) {
    byField.set(constraint.fieldKey, [...(byField.get(constraint.fieldKey) ?? []), constraint]);
  }

  for (const [fieldKey, constraints] of byField) {
    const { fieldName, source } = constraints[0]!;
    const message =
      findMessage(messages, { eventName: binding.name, outcome: `invalid:${fieldKey}` }) ??
      findMessage(messages, {
        eventName: binding.name,
        outcome: 'invalid',
        phrases: [fieldName, fieldKey],
      });
    const ruled = constraints.find((constraint) => constraint.message);
    if (message || ruled) {
      run.step({
        station: 'check',
        title: `${fieldName}に誤りがあれば止める`,
        fieldKey,
        source: message?.source ?? ruled!.source,
        inferred: message?.inferred,
        message: { type: 'error', text: message?.text ?? ruled!.message! },
      });
      continue;
    }
    run.hole({
      id: `${binding.name}|invalid|${fieldKey}`,
      kind: 'no-message',
      station: 'check',
      question: `${fieldName}に誤りがあるとき、何と表示しますか？`,
      why: '検査の条件はありますが、対応するメッセージがありません。',
      source,
      fixes: [
        messageFix(context, {
          eventName: '',
          outcome: `invalid:${fieldKey}`,
          condition: `${fieldName}の入力に誤り`,
          type: 'error',
          placeholder: `例: ${fieldName}を正しく入力してください`,
        }),
      ],
    });
  }
}

const HAZARDS: Record<string, { step: string; question: string; why: string; example: string }> = {
  network: {
    step: '応答が返らない',
    question: '通信が途中で切れたとき、何と表示しますか？',
    why: '処理が終わったのかどうか、利用者には分からない状態です。',
    example: '例: 通信できませんでした。時間をおいてもう一度お試しください',
  },
  expired: {
    step: 'ログインの期限が切れている',
    question: 'ログインが切れていたとき、どう案内しますか？',
    why: 'ログインが必要なAPIですが、ログインしていないときの応答も案内もありません。',
    example: '例: ログインの有効期限が切れました。もう一度ログインしてください',
  },
  double: {
    step: '応答を待つ間にもう一度押される',
    question: '続けて2回押されたとき、どうしますか？',
    why: '同じ処理が2回走ると、データが重複するおそれがあります。',
    example: '例: 処理中です。完了までお待ちください',
  },
  empty: {
    step: '結果が0件で返る',
    question: '結果が0件のとき、何と表示しますか？',
    why: '一覧を返すAPIですが、空だったときの表示が決まっていません。',
    example: '例: カートに商品がありません',
  },
};

function playFailure(run: Run, context: Context, binding: Binding, outcome: Outcome): void {
  const api = binding.api!;
  const { document, messages } = context;
  const hazard = HAZARDS[outcome.key];

  if (outcome.key === 'error') {
    run.step({
      station: 'api',
      title: `${api.title}を呼ぶ`,
      detail: addressOf(api),
      source: apiSource(api),
    });
    run.hole({
      id: `${api.document.id}|errors`,
      kind: 'no-errors',
      station: 'api',
      question: `${api.title}は、どんなときに失敗しますか？`,
      why: '失敗したときの応答がひとつも書かれていません。',
      source: fieldSource(api.document, 'error-responses/error-responses'),
      fixes: [
        {
          id: 'error',
          label: 'エラーを書く',
          documentId: api.document.id,
          documentTitle: api.title,
          fieldId: fieldSource(api.document, 'error-responses/error-responses').fieldId,
          inputs: [
            { key: 'errorCode', label: 'エラーコード', type: 'text', placeholder: '例: 400' },
            {
              key: 'condition',
              label: '発生条件',
              type: 'text',
              placeholder: '例: 必須項目の不足',
            },
          ],
          write: { op: 'append-row', row: {} },
        },
      ],
    });
    return;
  }

  let phrases: string[] = [];
  let condition = outcome.label;
  let apiMessage = '';
  if (hazard) {
    run.step({
      station: outcome.key === 'double' ? 'screen' : 'api',
      title: hazard.step,
      detail: api.title,
      source: apiSource(api),
      inferred: true,
    });
  } else {
    const error = api.errors.find(({ row }) => text(row, 'errorCode') === outcome.key)!;
    condition = text(error.row, 'condition') || text(error.row, 'errorName') || outcome.label;
    apiMessage = text(error.row, 'message');
    phrases = [text(error.row, 'condition'), text(error.row, 'errorName'), outcome.key];
    run.step({
      station: 'api',
      title: `${api.title}が「${outcome.label}」を返す`,
      detail: addressOf(api),
      source: error.source,
      inferred: binding.apiInferred,
    });
  }

  const message = findMessage(messages, {
    eventName: binding.name,
    outcome: outcome.key,
    phrases,
  });
  if (message) {
    run.step(messageStep(message, 'result'));
    return;
  }
  // Losing the connection or the login is the same event wherever it happens, so ask once a screen.
  const isShared = /^(network|expired|401)$/.test(outcome.key);
  const ownId = `${binding.name}|${outcome.key}|message`;
  run.hole({
    id: isShared ? `|${outcome.key}|message` : ownId,
    formerId: ownId,
    kind: 'no-message',
    station: 'result',
    question: hazard?.question ?? `${outcome.label}のとき、画面には何と表示しますか？`,
    why: hazard?.why ?? 'APIはこのエラーを返しますが、画面側に受け止めるメッセージがありません。',
    source: fieldSource(document, 'messages/messages'),
    fixes: [
      messageFix(context, {
        eventName: isShared ? '' : binding.name,
        outcome: outcome.key,
        condition,
        apiMessage,
        type: outcome.key === 'empty' || outcome.key === 'double' ? 'info' : 'error',
        placeholder: hazard?.example ?? '利用者が次に何をすればよいかを書きます',
      }),
    ],
  });
}

// ---------------------------------------------------------------------------
// Stations of a successful run
// ---------------------------------------------------------------------------

function callApi(run: Run, context: Context, binding: Binding, api: Api): ValueFlow[] {
  const flows: ValueFlow[] = [];
  const missing: LocatedRow[] = [];
  // Values can come from the page load or from the screen before, not from this very call.
  const responders = [
    ...context.bindings.flatMap((other) =>
      other !== binding && other.api && other.api !== api ? [other.api] : []
    ),
    ...context.incoming.filter((other) => other !== api),
  ];

  for (const parameter of api.parameters) {
    const key = text(parameter.row, 'parameterKey') || text(parameter.row, 'parameterName');
    const label = text(parameter.row, 'parameterName') || key;
    const stated = text(parameter.row, 'source');
    const origin: ValueOrigin | undefined = stated
      ? { kind: 'stated', text: stated }
      : (inputOrigin(context, key, text(parameter.row, 'note')) ?? responseOrigin(responders, key));
    if (origin) flows.push({ key, label, origin });
    else if (parameter.row['required'] === true) missing.push(parameter);
  }

  run.step({
    station: 'api',
    title: `${api.title}を呼ぶ`,
    detail: addressOf(api),
    source: apiSource(api),
    inferred: binding.apiInferred,
    flows,
  });

  for (const { row, source } of missing) {
    const key = text(row, 'parameterKey') || text(row, 'parameterName');
    run.hole({
      id: `${api.document.id}|param|${key}`,
      kind: 'param-unsourced',
      station: 'api',
      question: `${text(row, 'parameterName') || key}（${key}）の値は、どこから来ますか？`,
      why: `${api.title}に必ず渡す値ですが、画面にも、先に呼んだAPIの応答にも見当たりません。`,
      source: { ...source, columnKey: 'source' },
      fixes: [
        {
          id: 'source',
          label: '値の出どころを書く',
          documentId: api.document.id,
          documentTitle: api.title,
          fieldId: source.fieldId,
          inputs: [
            {
              key: 'value',
              label: '値の出どころ',
              type: 'text',
              placeholder: '例: 会員情報に登録済みの住所',
              suggestions: suggestSources({
                target: { key, label: text(row, 'parameterName') || key },
                fields: context.fields,
                called: [...new Set(responders)],
                otherApis: context.catalog.apis.filter(
                  (other) => other !== api && !responders.includes(other)
                ),
                entities: context.catalog.entities,
                fixed: ['ログイン中の利用者'],
              }),
            },
          ],
          write: { op: 'set-cell', rowIndex: source.rowIndex ?? 0, columnKey: 'source' },
        },
      ],
    });
  }
  return flows;
}

function inputOrigin(context: Context, key: string, note: string): ValueOrigin | undefined {
  const inputs = context.fields.filter((field) => field.editable);
  const direct = inputs.find((field) => sameName(field.key, key));
  if (direct) return { kind: 'input', fieldKey: direct.key };
  // An object parameter lists its members in the note: "cardNumber, expiryDate".
  const members = note.split(/[^A-Za-z0-9_]+/).filter((word) => word.length > 2);
  const member = inputs.find((field) => members.some((word) => sameName(word, field.key)));
  return member && { kind: 'input', fieldKey: member.key };
}

function responseOrigin(apis: Api[], key: string): ValueOrigin | undefined {
  for (const api of apis) {
    const hit = api.responses.find(({ row }) => sameName(text(row, 'parameterKey'), key));
    if (hit) return { kind: 'response', api: api.title, key: text(hit.row, 'parameterKey') };
  }
  return undefined;
}

function changeData(run: Run, context: Context, api: Api, flows: ValueFlow[]): void {
  const { catalog } = context;
  if (api.operations.length === 0) {
    if (api.method === 'GET' || !catalog.entityDocument) return;
    const source = fieldSource(api.document, 'data-access/data-access');
    run.hole({
      id: `${api.document.id}|data`,
      kind: 'no-data-access',
      station: 'data',
      question: `${api.title}は、どのデータを変えますか？`,
      why: `${api.method} のAPIですが、どのデータを変えるかが書かれていません。`,
      source,
      fixes: catalog.entities.length
        ? [
            {
              id: 'data',
              label: '変えるデータを書く',
              documentId: api.document.id,
              documentTitle: api.title,
              fieldId: source.fieldId,
              inputs: [
                {
                  key: 'operation',
                  label: '操作',
                  type: 'select',
                  options: [
                    { value: 'INSERT', label: '登録' },
                    { value: 'UPDATE', label: '更新' },
                    { value: 'DELETE', label: '削除' },
                  ],
                },
                {
                  key: 'entityName',
                  label: 'データ',
                  type: 'select',
                  options: catalog.entities.map((entity) => ({
                    value: entity.physicalName,
                    label: entity.title,
                  })),
                },
              ],
              write: { op: 'append-row', row: {} },
            },
          ]
        : [],
    });
    return;
  }

  const inserted: Entity[] = [];
  for (const { row, source } of api.operations) {
    const operation = text(row, 'operation') || 'SELECT';
    const name = text(row, 'entityName');
    const entity = catalog.entities.find(
      (item) => sameName(item.title, name) || sameName(item.physicalName, name)
    );
    if (!entity) {
      const entities =
        catalog.entityDocument && fieldSource(catalog.entityDocument, 'entities/entities');
      run.hole({
        id: `${api.document.id}|entity|${name}`,
        kind: 'entity-missing',
        station: 'data',
        question: `「${name || '名前のないデータ'}」とは、どのデータですか？`,
        why: 'データ操作に書かれていますが、ER設計書に同じ名前のデータがありません。',
        source: { ...source, columnKey: 'entityName' },
        fixes:
          entities && name
            ? [
                {
                  id: 'entity',
                  label: 'ER設計書に加える',
                  documentId: entities.documentId,
                  documentTitle: catalog.titles.get(entities.documentId) ?? '',
                  fieldId: entities.fieldId,
                  inputs: [
                    { key: 'entityName', label: 'データの名前', type: 'text', initial: name },
                    {
                      key: 'description',
                      label: '説明',
                      type: 'text',
                      placeholder: '例: 確定した注文',
                    },
                  ],
                  write: { op: 'append-row', row: { physicalName: name } },
                },
              ]
            : [],
      });
      continue;
    }

    const mapping = parseMapping(text(row, 'mapping'));
    const columns: ValueFlow[] = [];
    const missing: LocatedRow[] = [];
    if (operation === 'INSERT') {
      for (const attribute of entity.attributes) {
        const origin = columnOrigin(
          attribute,
          mapping,
          flows,
          api,
          entity,
          inserted,
          catalog.relationships
        );
        const key = text(attribute.row, 'physicalName') || text(attribute.row, 'attributeName');
        if (origin) {
          columns.push({ key, label: text(attribute.row, 'attributeName') || key, origin });
        } else if (attribute.row['nullable'] === false) {
          missing.push(attribute);
        }
      }
      inserted.push(entity);
    } else {
      for (const [key, meaning] of mapping) {
        columns.push({ key, label: key, origin: { kind: 'stated', text: meaning } });
      }
    }

    run.step({
      station: 'data',
      title: `${entity.title}を${OPERATION_LABELS[operation] ?? operation}する`,
      detail: text(row, 'note') || entity.physicalName,
      source,
      change: {
        operation,
        entity: entity.physicalName,
        entityTitle: entity.title,
        columns,
      },
    });

    for (const attribute of missing) {
      const key = text(attribute.row, 'physicalName') || text(attribute.row, 'attributeName');
      run.hole({
        id: `${api.document.id}|column|${entity.physicalName}.${key}`,
        kind: 'column-unsourced',
        station: 'data',
        question: `${entity.title}の${text(attribute.row, 'attributeName') || key}（${key}）には、何が入りますか？`,
        why: '空のままにはできない項目ですが、入れる値を決めている記述がありません。',
        source: { ...source, columnKey: 'mapping' },
        fixes: [
          {
            id: 'mapping',
            label: '値の決め方を書く',
            documentId: api.document.id,
            documentTitle: api.title,
            fieldId: source.fieldId,
            inputs: [
              {
                key: 'value',
                label: `${text(attribute.row, 'attributeName') || key}（${key}）に入れる値`,
                type: 'text',
                placeholder: '例: 明細の合計をサーバーで計算',
                suggestions: suggestSources({
                  target: { key, label: text(attribute.row, 'attributeName') || key },
                  receiver: api,
                  otherApis: catalog.apis.filter((other) => other !== api),
                  entities: catalog.entities.filter((other) => other !== entity),
                  fixed: ['ログイン中の利用者', '処理した日時', '自動で採番'],
                }),
              },
            ],
            write: {
              op: 'add-mapping',
              rowIndex: source.rowIndex ?? 0,
              columnKey: 'mapping',
              name: key,
            },
          },
        ],
      });
    }
  }
}

const OPERATION_LABELS: Record<string, string> = {
  SELECT: '参照',
  INSERT: '登録',
  UPDATE: '更新',
  DELETE: '削除',
};

function columnOrigin(
  attribute: LocatedRow,
  mapping: Map<string, string>,
  flows: ValueFlow[],
  api: Api,
  entity: Entity,
  inserted: Entity[],
  relationships: LocatedRow[]
): ValueOrigin | undefined {
  const { row } = attribute;
  const key = text(row, 'physicalName') || text(row, 'attributeName');
  const stated = mapping.get(normalizeName(key));
  if (stated) return { kind: 'stated', text: stated };
  const flow = flows.find((item) => sameName(item.key, key));
  if (flow) return flow.origin;
  if (row['isPrimaryKey'] === true) return { kind: 'generated', text: '自動で採番' };
  const initial = text(row, 'defaultValue');
  if (initial) return { kind: 'stated', text: initial };

  const parent = relationships.find(
    (relation) =>
      sameName(text(relation.row, 'foreignKey').split('.').pop() ?? '', key) &&
      [entity.title, entity.physicalName].some((name) =>
        sameName(name, text(relation.row, 'childEntity'))
      ) &&
      inserted.some((item) =>
        [item.title, item.physicalName].some((name) =>
          sameName(name, text(relation.row, 'parentEntity'))
        )
      )
  );
  if (parent) {
    return { kind: 'generated', text: `登録した${text(parent.row, 'parentEntity')}の番号` };
  }
  if (api.needsLogin && /^userid$/.test(normalizeName(key))) {
    return { kind: 'generated', text: 'ログイン中の利用者' };
  }
  if (TIMESTAMP.test(key)) return { kind: 'generated', text: '処理した日時' };
  return undefined;
}

/** What the user sees once everything worked. */
function finish(run: Run, context: Context, binding: Binding, api: Api): void {
  const message = findMessage(context.messages, {
    eventName: binding.name,
    outcome: 'success',
  });
  const isLoad = binding.trigger === 'onLoad';
  // On load, a guessed "completed" message almost always belongs to another event.
  const shown = message && !(isLoad && message.inferred) ? message : undefined;

  if (shown) {
    run.step(messageStep(shown, 'result'));
    const known = [
      ...context.fields.map((field) => field.key),
      ...api.responses.map(({ row }) => text(row, 'parameterKey')),
    ];
    for (const match of shown.text.matchAll(/\{([^{}]+)\}/g)) {
      const name = match[1]!.trim();
      if (known.some((key) => sameName(key, name))) continue;
      run.hole({
        id: `${binding.name}|placeholder|${name}`,
        kind: 'placeholder-unknown',
        station: 'result',
        question: `メッセージの {${name}} には、何が入りますか？`,
        why: `${api.title}の応答にも画面項目にも「${name}」がありません。`,
        source: { ...shown.source, columnKey: 'messageText' },
        fixes: [
          {
            id: 'text',
            label: '文言を直す',
            documentId: context.document.id,
            documentTitle: context.document.title,
            fieldId: shown.source.fieldId,
            inputs: [{ key: 'value', label: '文言', type: 'text', initial: shown.text }],
            write: {
              op: 'set-cell',
              rowIndex: shown.source.rowIndex ?? 0,
              columnKey: 'messageText',
            },
          },
        ],
      });
    }
  }

  if (isLoad) showFields(run, context, api);
  if (binding.nextScreen) run.step(moveStep(binding));
  if (shown || binding.nextScreen) return;

  const filled = context.fields.filter(
    (field) =>
      field.inputType === 'label' &&
      api.responses.some(({ row }) => sameName(text(row, 'parameterKey'), field.key))
  );
  if (filled.length > 0) {
    if (!isLoad) {
      run.step({
        station: 'result',
        title: '応答を画面に反映する',
        detail: filled.map((field) => field.name).join('、'),
        source: filled[0]!.source,
      });
    }
    return;
  }

  run.hole({
    id: `${binding.name}|ending`,
    kind: 'no-ending',
    station: 'result',
    question: `「${binding.name}」が成功したら、画面はどうなりますか？`,
    why: 'APIは成功しますが、メッセージも遷移先も、応答を映す項目もありません。',
    source: { ...binding.source, columnKey: 'nextScreen' },
    fixes: [
      messageFix(context, {
        eventName: binding.name,
        outcome: 'success',
        condition: `${binding.name}が完了`,
        type: 'info',
        placeholder: '例: 保存しました',
      }),
      nextScreenFix(context, binding),
    ],
  });
}

/** Every value shown on the screen has to come from somewhere. */
function showFields(run: Run, context: Context, api: Api | undefined): void {
  const responders = [
    ...(api ? [api] : []),
    ...context.bindings.flatMap((binding) =>
      binding.api && binding.api !== api ? [binding.api] : []
    ),
    ...context.incoming,
  ];
  // What has answered by the time the screen opens. Its buttons call their APIs later.
  const atHand = [...new Set([...(api ? [api] : []), ...context.incoming])];
  const flows: ValueFlow[] = [];
  const missing: number[] = [];
  context.fields.forEach((field, index) => {
    if (field.inputType !== 'label') return;
    const stated = text(context.fieldRows[index]!.row, 'source');
    const origin: ValueOrigin | undefined = stated
      ? { kind: 'stated', text: stated }
      : responseOrigin(responders, field.key);
    if (origin) flows.push({ key: field.key, label: field.name, origin });
    else missing.push(index);
  });

  if (flows.length > 0) {
    run.step({
      station: 'result',
      title: '値を画面に映す',
      detail: flows.map((flow) => flow.label).join('、'),
      source: fieldSource(context.document, 'screen-fields/screen-fields'),
      flows,
    });
  }
  for (const index of missing) {
    const field = context.fields[index]!;
    run.hole({
      id: `field|${field.key}`,
      kind: 'field-unsourced',
      station: 'result',
      question: `「${field.name}」に出す値は、どこから来ますか？`,
      why: `画面に表示する項目ですが、この値（${field.key}）を返すAPIがありません。`,
      source: { ...field.source, columnKey: 'source' },
      fixes: [
        {
          id: 'source',
          label: '値の出どころを書く',
          documentId: context.document.id,
          documentTitle: context.document.title,
          fieldId: field.source.fieldId,
          inputs: [
            {
              key: 'value',
              label: '値の出どころ',
              type: 'text',
              placeholder: '例: 注文日の3営業日後を画面で計算',
              suggestions: suggestSources({
                target: { key: field.key, label: field.name },
                isShown: true,
                fields: context.fields,
                called: atHand,
                otherApis: context.catalog.apis.filter((other) => !atHand.includes(other)),
                entities: context.catalog.entities,
              }),
            },
          ],
          write: { op: 'set-cell', rowIndex: field.source.rowIndex ?? 0, columnKey: 'source' },
        },
      ],
    });
  }
}

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

/** Method and path, as developers write them. */
const addressOf = (api: Api) => [api.method, api.endpoint].filter(Boolean).join(' ');

function apiSource(api: Api): SourceRef {
  return fieldSource(api.document, 'endpoint-basic/endpoint');
}

function messageStep(message: FoundMessage, station: Station): Step {
  return {
    station,
    title: 'メッセージを出す',
    source: message.source,
    inferred: message.inferred,
    message: { type: message.type, text: message.text },
  };
}

function moveStep(binding: Binding): Step {
  return {
    station: 'result',
    title: `${binding.nextScreen!.title}へ移る`,
    source: binding.source,
    inferred: binding.nextInferred,
    nextScreenId: binding.nextScreen!.id,
  };
}

function messageFix(
  { document, messages, catalog }: Context,
  options: {
    eventName: string;
    outcome: string;
    condition: string;
    type: string;
    placeholder: string;
    /** What the API itself says about the failure. */
    apiMessage?: string;
  }
): Fix {
  return {
    id: 'message',
    label: 'メッセージを書く',
    documentId: document.id,
    documentTitle: document.title,
    fieldId: fieldSource(document, 'messages/messages').fieldId,
    inputs: [
      {
        key: 'messageText',
        label: '文言',
        type: 'text',
        placeholder: options.placeholder,
        suggestions: suggestMessages(
          catalog.screens,
          options.outcome,
          options.apiMessage ?? '',
          /^例: (.*)$/.exec(options.placeholder)?.[1] ?? ''
        ),
      },
    ],
    write: {
      op: 'append-row',
      row: {
        messageId: nextMessageId(messages),
        messageType: options.type,
        condition: options.condition,
        eventName: options.eventName,
        outcome: options.outcome,
      },
    },
  };
}

function nextScreenFix(context: Context, binding: Binding): Fix {
  return {
    id: 'next-screen',
    label: '遷移先を決める',
    documentId: context.document.id,
    documentTitle: context.document.title,
    fieldId: binding.source.fieldId,
    inputs: [
      {
        key: 'value',
        label: '画面仕様書',
        type: 'reference',
        options: context.catalog.screens
          .filter((screen) => screen.id !== context.document.id)
          .map((screen) => ({ value: screen.id, label: screen.title })),
      },
    ],
    write: { op: 'set-cell', rowIndex: binding.source.rowIndex ?? 0, columnKey: 'nextScreen' },
  };
}

'use client';

import { useId, useState, type ReactNode } from 'react';
import type { EntityModel, ScreenModel } from '@specforge/spec-runtime';

import {
  describeDraft,
  findScreen,
  newCondition,
  newFailure,
  OPERATION_LABELS,
  type ConditionDraft,
  type ConditionKind,
  type FailureDraft,
  type UseCaseDraft,
} from '../../lib/use-case/draft';
import { Dialog } from '../common/Dialog';
import styles from './UseCaseForm.module.css';

/** Something other than spaces. */
const FILLED = '.*\\S.*';

interface UseCaseFormProps {
  initial: UseCaseDraft;
  screens: ScreenModel[];
  entities: EntityModel[];
  onSave: (draft: UseCaseDraft) => void;
  onCancel: () => void;
  /** Absent while the use case has not been saved yet. */
  onDelete?: () => void;
}

/** Asks only for what the other design documents cannot tell. */
export function UseCaseForm({
  initial,
  screens,
  entities,
  onSave,
  onCancel,
  onDelete,
}: UseCaseFormProps) {
  const id = useId();
  const [draft, setDraft] = useState(initial);
  const [isDeleting, setIsDeleting] = useState(false);

  const change = (values: Partial<UseCaseDraft>) => setDraft((prev) => ({ ...prev, ...values }));
  const changeCondition = (rowId: number, values: Partial<ConditionDraft>) =>
    change({
      conditions: draft.conditions.map((item) =>
        item.id === rowId ? { ...item, ...values } : item
      ),
    });
  const changeFailure = (rowId: number, values: Partial<FailureDraft>) =>
    change({
      failures: draft.failures.map((item) => (item.id === rowId ? { ...item, ...values } : item)),
    });

  const listId = `${id}-screens`;
  const unspecified = [
    ...new Set(
      [
        draft.start,
        ...draft.conditions.filter((item) => item.kind === 'screen').map((item) => item.screen),
        ...draft.failures.map((item) => item.screen),
      ]
        .map((title) => title.trim())
        .filter((title) => title && !findScreen(screens, title))
    ),
  ];

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        onSave(draft);
      }}
    >
      <h2>ユースケースを書く</h2>
      <p className={styles.lead}>
        画面やAPIの設計書を読んでも分からないことだけを書きます。手順は試運転が設計書からたどります。
      </p>
      <datalist id={listId}>
        {screens.map((screen) => (
          <option key={screen.id} value={screen.title} />
        ))}
      </datalist>

      <div className={styles.groups}>
        <Group title="誰が" note="役割の名前で書きます">
          <label>
            役割
            <input
              className="input"
              required
              pattern={FILLED}
              autoComplete="off"
              placeholder="例: 会員"
              value={draft.role}
              onChange={(event) => change({ role: event.target.value })}
            />
          </label>
          <label>
            ログイン
            <select
              className="input"
              value={draft.login}
              onChange={(event) => change({ login: event.target.value })}
            >
              <option value="yes">している</option>
              <option value="no">していない</option>
            </select>
          </label>
        </Group>

        <Group title="したいこと" note="「〜する」の一文。一覧の見出しになります">
          <input
            className="input"
            aria-label="したいこと"
            required
            pattern={FILLED}
            autoComplete="off"
            placeholder="例: カートに入れた本を注文する"
            value={draft.goal}
            onChange={(event) => change({ goal: event.target.value })}
          />
        </Group>

        <Group title="始まるところ" note="この画面から道を探します">
          <label>
            始まる画面
            <input
              className="input"
              required
              pattern={FILLED}
              list={listId}
              autoComplete="off"
              placeholder="例: カート画面"
              value={draft.start}
              onChange={(event) => change({ start: event.target.value })}
            />
          </label>
          <label>
            始まる前の状況（任意）
            <input
              className="input"
              autoComplete="off"
              placeholder="例: カートに本が1冊以上ある"
              value={draft.precondition}
              onChange={(event) => change({ precondition: event.target.value })}
            />
          </label>
        </Group>

        <Group title="成功の条件" note="1つ以上。全部そろうとゴールです">
          {draft.conditions.map((item, index) => (
            <Row
              key={item.id}
              label={`条件${index + 1}`}
              onRemove={
                draft.conditions.length > 1
                  ? () =>
                      change({
                        conditions: draft.conditions.filter((other) => other.id !== item.id),
                      })
                  : undefined
              }
            >
              <select
                className="input"
                aria-label="条件の種類"
                value={item.kind}
                onChange={(event) =>
                  changeCondition(item.id, { kind: event.target.value as ConditionKind })
                }
              >
                <option value="screen">着く画面</option>
                <option value="field">見える項目</option>
                <option value="data">変わるデータ</option>
              </select>
              <ConditionFields
                item={item}
                draft={draft}
                screens={screens}
                entities={entities}
                listId={listId}
                onChange={(values) => changeCondition(item.id, values)}
              />
            </Row>
          ))}
          <button
            type="button"
            className="btn"
            onClick={() => change({ conditions: [...draft.conditions, newCondition()] })}
          >
            条件を足す
          </button>
        </Group>

        <Group title="うまくいかないとき（任意）" note="起きることと、そのあと着く画面を書きます">
          {draft.failures.map((item, index) => (
            <Row
              key={item.id}
              label={`うまくいかないとき${index + 1}`}
              onRemove={() =>
                change({ failures: draft.failures.filter((other) => other.id !== item.id) })
              }
            >
              <input
                className="input"
                aria-label="起きること"
                required
                pattern={FILLED}
                autoComplete="off"
                placeholder="例: 在庫不足"
                value={item.situation}
                onChange={(event) => changeFailure(item.id, { situation: event.target.value })}
              />
              <input
                className="input"
                aria-label="そのあと着く画面"
                required
                pattern={FILLED}
                list={listId}
                autoComplete="off"
                placeholder="そのあと着く画面"
                value={item.screen}
                onChange={(event) => changeFailure(item.id, { screen: event.target.value })}
              />
            </Row>
          ))}
          <button
            type="button"
            className="btn"
            onClick={() => change({ failures: [...draft.failures, newFailure()] })}
          >
            失敗を足す
          </button>
        </Group>
      </div>

      {unspecified.length > 0 && (
        <p className={styles.unspecified} role="status">
          {unspecified.map((title) => `「${title}」`).join('')}
          の設計書はまだありません。このまま保存でき、試運転はそこで止まります。
        </p>
      )}

      <div className={styles.preview}>
        <p>できあがる文</p>
        <p>{describeDraft(draft, screens, entities)}</p>
      </div>

      <div className={styles.actions}>
        <button type="submit" className="btn btn-primary">
          保存する
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          やめる
        </button>
        {onDelete && (
          <button type="button" className="btn btn-quiet" onClick={() => setIsDeleting(true)}>
            このユースケースを削除
          </button>
        )}
      </div>

      {isDeleting && onDelete && (
        <Dialog title={`「${initial.goal}」を削除しますか？`} onClose={() => setIsDeleting(false)}>
          <p>元には戻せません。</p>
          <div className={styles.actions}>
            <button type="button" className="btn" onClick={() => setIsDeleting(false)}>
              やめる
            </button>
            <button type="button" className="btn btn-danger" onClick={onDelete}>
              削除する
            </button>
          </div>
        </Dialog>
      )}
    </form>
  );
}

function Group({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <fieldset className={styles.group}>
      <legend className="visually-hidden">{title}</legend>
      <div>
        <h3 aria-hidden="true">{title}</h3>
        <p>{note}</p>
      </div>
      <div className={styles.fields}>{children}</div>
    </fieldset>
  );
}

function Row({
  label,
  onRemove,
  children,
}: {
  label: string;
  onRemove?: () => void;
  children: ReactNode;
}) {
  return (
    <div className={styles.row} role="group" aria-label={label}>
      <div>{children}</div>
      <button
        type="button"
        className="btn btn-quiet"
        aria-label={`${label}を消す`}
        disabled={!onRemove}
        onClick={onRemove}
      >
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14">
          <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="2" />
        </svg>
      </button>
    </div>
  );
}

function ConditionFields({
  item,
  draft,
  screens,
  entities,
  listId,
  onChange,
}: {
  item: ConditionDraft;
  draft: UseCaseDraft;
  screens: ScreenModel[];
  entities: EntityModel[];
  listId: string;
  onChange: (values: Partial<ConditionDraft>) => void;
}) {
  if (item.kind === 'screen') {
    return (
      <input
        className="input"
        aria-label="着く画面"
        required
        pattern={FILLED}
        list={listId}
        autoComplete="off"
        placeholder="例: 注文完了画面"
        value={item.screen}
        onChange={(event) => onChange({ screen: event.target.value })}
      />
    );
  }

  if (item.kind === 'field') {
    // What is seen at the end belongs to a screen the use case arrives at, when it names one.
    const arrived = draft.conditions
      .filter((other) => other.kind === 'screen')
      .flatMap((other) => findScreen(screens, other.screen) ?? []);
    const current = findScreen(screens, item.screen);
    const offered = [
      ...new Set([...(arrived.length > 0 ? arrived : screens), ...(current ? [current] : [])]),
    ];
    return (
      <select
        className="input"
        aria-label="見える項目"
        required
        value={item.fieldKey && current ? `${current.id}\n${item.fieldKey}` : ''}
        onChange={(event) => {
          const [screenId, fieldKey = ''] = event.target.value.split('\n');
          onChange({
            fieldKey,
            screen: screens.find((screen) => screen.id === screenId)?.title ?? '',
          });
        }}
      >
        <option value="">選択してください</option>
        {offered.map((screen) => (
          <optgroup key={screen.id} label={screen.title}>
            {screen.fields.map((field) => (
              <option key={field.key} value={`${screen.id}\n${field.key}`}>
                {field.name}
              </option>
            ))}
            {screen.id === current?.id &&
              item.fieldKey &&
              !screen.fields.some((field) => field.key === item.fieldKey) && (
                <option value={`${screen.id}\n${item.fieldKey}`}>
                  {item.fieldKey}（画面項目にありません）
                </option>
              )}
          </optgroup>
        ))}
      </select>
    );
  }

  const entity = entities.find((other) => other.physicalName === item.entityName);
  return (
    <>
      <select
        className="input"
        aria-label="データ"
        required
        value={item.entityName}
        onChange={(event) => onChange({ entityName: event.target.value, column: '', value: '' })}
      >
        <option value="">
          {entities.length > 0 ? 'データを選択' : 'ER設計書にデータがありません'}
        </option>
        {entities.map((other) => (
          <option key={other.physicalName} value={other.physicalName}>
            {other.title}
          </option>
        ))}
        {item.entityName && !entity && (
          <option value={item.entityName}>{item.entityName}（ER設計書にありません）</option>
        )}
      </select>
      <select
        className="input"
        aria-label="変化"
        value={item.operation}
        onChange={(event) => onChange({ operation: event.target.value })}
      >
        {Object.entries(OPERATION_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      {item.operation !== 'DELETE' && (
        <>
          <select
            className="input"
            aria-label="列（任意）"
            value={item.column}
            onChange={(event) => onChange({ column: event.target.value })}
          >
            <option value="">列（任意）</option>
            {(entity?.columns ?? []).map((column) => (
              <option key={column.key} value={column.key}>
                {column.label}
              </option>
            ))}
            {item.column && !entity?.columns.some((column) => column.key === item.column) && (
              <option value={item.column}>{item.column}</option>
            )}
          </select>
          <input
            className="input"
            aria-label="なる値（任意）"
            autoComplete="off"
            placeholder="なる値（任意）"
            disabled={!item.column}
            value={item.value}
            onChange={(event) => onChange({ value: event.target.value })}
          />
        </>
      )}
    </>
  );
}

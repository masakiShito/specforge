import type { Document } from '../core/document';
import type { Field } from '../core/field';

const screenReference = (id: string, label: string): Field => ({
  id,
  key: 'screen',
  label,
  required: false,
  valueType: 'reference',
  reference: {
    id: `ref-${id}`,
    key: `ref-${id}`,
    label: '画面仕様書',
    required: false,
    kind: 'document',
    constraint: { documentKinds: ['screen-spec'] },
  },
});

/** Used while the screen has no specification yet. The reference wins when both are filled. */
const screenName = (id: string): Field => ({
  id,
  key: 'screenName',
  label: '画面の名前',
  required: false,
  valueType: 'text',
  description: 'まだ画面仕様書がない画面は、名前で書きます',
});

/**
 * What someone wants to get done, and how to tell that it worked.
 * The document title is the goal itself. It holds only what the other design
 * documents cannot tell; the steps come from running them.
 */
export const useCasePreset: Document = {
  id: 'preset-use-case',
  key: 'use-case-template',
  title: 'Use Case',
  required: true,
  kind: 'use-case',
  version: '1.0.0',
  sections: [
    {
      id: 'section-uc-actor',
      key: 'actor',
      title: '誰が',
      required: true,
      fields: [
        {
          id: 'field-uc-role',
          key: 'role',
          label: '役割',
          required: true,
          valueType: 'text',
          placeholder: '例: 会員',
        },
        {
          id: 'field-uc-login',
          key: 'login',
          label: 'ログイン',
          required: false,
          valueType: 'enum',
          defaultValue: 'yes',
          options: [
            { id: 'opt-login-yes', value: 'yes', label: 'している' },
            { id: 'opt-login-no', value: 'no', label: 'していない' },
          ],
        },
      ],
    },
    {
      id: 'section-uc-start',
      key: 'start',
      title: '始まるところ',
      required: true,
      fields: [
        screenReference('field-uc-start-screen', '始まる画面'),
        screenName('field-uc-start-name'),
        {
          id: 'field-uc-precondition',
          key: 'precondition',
          label: '始まる前の状況',
          required: false,
          valueType: 'text',
          placeholder: '例: カートに本が1冊以上ある',
        },
      ],
    },
    {
      id: 'section-uc-success',
      key: 'success',
      title: '成功の条件',
      required: true,
      fields: [
        {
          id: 'field-uc-conditions',
          key: 'conditions',
          label: '成功の条件',
          required: true,
          valueType: 'table',
          description: '全部そろうとゴールです',
          table: {
            id: 'table-uc-conditions',
            key: 'conditions',
            title: '成功の条件',
            required: true,
            columns: [
              {
                id: 'col-uc-kind',
                key: 'kind',
                label: '種類',
                required: true,
                valueType: 'enum',
                options: [
                  { id: 'opt-uc-screen', value: 'screen', label: '着く画面' },
                  { id: 'opt-uc-field', value: 'field', label: '見える項目' },
                  { id: 'opt-uc-data', value: 'data', label: '変わるデータ' },
                ],
              },
              screenReference('col-uc-screen', '画面'),
              screenName('col-uc-screen-name'),
              {
                id: 'col-uc-field-key',
                key: 'fieldKey',
                label: '項目キー',
                required: false,
                valueType: 'text',
              },
              {
                id: 'col-uc-entity',
                key: 'entityName',
                label: 'データ',
                required: false,
                valueType: 'text',
              },
              {
                id: 'col-uc-operation',
                key: 'operation',
                label: '変化',
                required: false,
                valueType: 'enum',
                options: [
                  { id: 'opt-uc-insert', value: 'INSERT', label: '登録' },
                  { id: 'opt-uc-update', value: 'UPDATE', label: '更新' },
                  { id: 'opt-uc-delete', value: 'DELETE', label: '削除' },
                ],
              },
              {
                id: 'col-uc-column',
                key: 'column',
                label: '列',
                required: false,
                valueType: 'text',
              },
              {
                id: 'col-uc-value',
                key: 'value',
                label: 'なる値',
                required: false,
                valueType: 'text',
              },
            ],
          },
        },
      ],
    },
    {
      id: 'section-uc-failures',
      key: 'failures',
      title: 'うまくいかないとき',
      required: false,
      fields: [
        {
          id: 'field-uc-failures',
          key: 'failures',
          label: 'うまくいかないとき',
          required: false,
          valueType: 'table',
          description: '起きることと、そのあと着く画面',
          table: {
            id: 'table-uc-failures',
            key: 'failures',
            title: 'うまくいかないとき',
            required: false,
            columns: [
              {
                id: 'col-uc-situation',
                key: 'situation',
                label: '起きること',
                required: true,
                valueType: 'text',
              },
              screenReference('col-uc-return', 'そのあと着く画面'),
              screenName('col-uc-return-name'),
            ],
          },
        },
      ],
    },
    {
      id: 'section-uc-decisions',
      key: 'decisions',
      title: '決定記録',
      required: false,
      description: '試運転で見つかった問いのうち、扱わないと決めたもの',
      fields: [
        {
          id: 'field-uc-decisions',
          key: 'decisions',
          label: '決定一覧',
          required: false,
          valueType: 'table',
          table: {
            id: 'table-uc-decisions',
            key: 'decisions',
            title: '決定一覧',
            required: false,
            columns: [
              {
                id: 'col-uc-dec-q',
                key: 'question',
                label: '問い',
                required: true,
                valueType: 'text',
              },
              {
                id: 'col-uc-dec-r',
                key: 'reason',
                label: '扱わない理由',
                required: true,
                valueType: 'text',
              },
              {
                id: 'col-uc-dec-h',
                key: 'holeId',
                label: '穴の識別子',
                required: false,
                valueType: 'text',
              },
            ],
          },
        },
      ],
    },
  ],
};

import type { Project } from '../core/project';
import type { DocumentKind } from '../enums/document-kind';
import { instantiateDocument } from '../utils/instantiate';

export interface SampleProject {
  project: Project;
  /** Field values keyed by document id, then by field id. */
  values: Record<string, Record<string, unknown>>;
}

const documentRef = (documentId: string) => ({ refId: documentId, kind: 'document', documentId });

interface Seed {
  id: string;
  kind: DocumentKind;
  key: string;
  title: string;
  /** Values keyed by "sectionKey/fieldKey". */
  values: Record<string, unknown>;
}

const CONFIRM = 'sample-order-confirm';
const COMPLETE = 'sample-order-complete';
const CART_API = 'sample-cart-api';
const ORDER_API = 'sample-order-api';

const parameter = (
  parameterName: string,
  parameterKey: string,
  dataType: string,
  description: string
) => ({
  parameterName,
  parameterKey,
  dataType,
  description,
});

const attribute = (
  entityName: string,
  attributeName: string,
  physicalName: string,
  dataType: string,
  extra: Record<string, unknown> = {}
) => ({
  entityName,
  attributeName,
  physicalName,
  dataType,
  isPrimaryKey: false,
  nullable: false,
  ...extra,
});

/**
 * A small online bookshop. It reads like a finished set of design documents, and
 * deliberately leaves the kinds of question open that reviews tend to miss.
 */
const seeds: Seed[] = [
  {
    id: CONFIRM,
    kind: 'screen-spec',
    key: 'order-confirm',
    title: '注文確認画面',
    values: {
      'overview/purpose': 'カートの中身と支払い方法を確認し、注文を確定する。',
      'usage-scenario/main-scenario':
        'カートから遷移し、支払い方法を選んで「注文を確定する」を押す。完了すると注文完了画面へ進む。',
      'screen-fields/screen-fields': [
        {
          name: '注文合計',
          fieldKey: 'totalAmount',
          inputType: 'label',
          required: false,
          editable: false,
          note: '税込み',
        },
        {
          name: 'お届け予定日',
          fieldKey: 'deliveryDate',
          inputType: 'label',
          required: false,
          editable: false,
        },
        {
          name: '支払い方法',
          fieldKey: 'paymentMethod',
          inputType: 'select',
          required: true,
          editable: true,
          options: 'credit=クレジットカード / bank=銀行振込',
        },
        {
          name: 'カード番号',
          fieldKey: 'cardNumber',
          inputType: 'text',
          required: true,
          editable: true,
          visibleCondition: "paymentMethod === 'credit'",
          validationRule: 'pattern(^[0-9]{16}$)',
          note: 'ハイフンなし16桁',
        },
        {
          name: '有効期限',
          fieldKey: 'expiryDate',
          inputType: 'text',
          required: true,
          editable: true,
          visibleCondition: "paymentMethod === 'credit'",
          validationRule: 'pattern(^(0[1-9]|1[0-2])/[0-9]{2}$)',
          note: 'MM/YY',
        },
        {
          name: '配送メモ',
          fieldKey: 'deliveryNote',
          inputType: 'textarea',
          required: false,
          editable: true,
          validationRule: 'maxLength(200)',
        },
      ],
      'events/events': [
        {
          eventName: '初期表示',
          triggerType: 'onLoad',
          actionType: 'データ取得',
          target: 'カート取得API',
          apiRef: documentRef(CART_API),
        },
        {
          eventName: '支払い方法の変更',
          triggerType: 'onChange',
          actionType: '表示切替',
          target: 'paymentMethod',
          note: 'カード入力欄の表示を切り替える',
        },
        {
          eventName: '注文を確定する',
          triggerType: 'onSubmit',
          actionType: 'API呼出',
          target: '注文確定API',
          apiRef: documentRef(ORDER_API),
          nextScreen: documentRef(COMPLETE),
        },
      ],
      'messages/messages': [
        {
          messageId: 'MSG-001',
          messageType: 'confirm',
          condition: '確定ボタン押下時',
          eventName: '注文を確定する',
          outcome: 'confirm',
          messageText: '注文を確定してよろしいですか？',
        },
        {
          messageId: 'MSG-002',
          messageType: 'error',
          condition: 'カード番号が不正',
          messageText: 'カード番号は16桁の数字で入力してください',
        },
        {
          messageId: 'MSG-003',
          messageType: 'error',
          condition: '在庫不足',
          eventName: '注文を確定する',
          outcome: '409',
          messageText: '在庫が足りない商品があります。カートに戻って数量を変更してください',
        },
        {
          messageId: 'MSG-004',
          messageType: 'error',
          condition: 'ログインの期限切れ',
          outcome: '401 / expired',
          messageText: 'ログインの有効期限が切れました。もう一度ログインしてください',
        },
        {
          messageId: 'MSG-005',
          messageType: 'info',
          condition: 'カートが空',
          eventName: '初期表示',
          outcome: 'empty',
          messageText: 'カートに商品がありません',
        },
      ],
      'api-connections/api-connections': [
        {
          apiRef: documentRef(CART_API),
          timing: '初期表示',
          purpose: 'カートの中身と合計を取得する',
          outputSummary: 'cartId, items, totalAmount',
        },
        {
          apiRef: documentRef(ORDER_API),
          timing: '注文を確定する',
          purpose: '決済して注文を登録する',
          inputSummary: 'cartId, paymentMethod, cardNumber',
          outputSummary: 'orderId, status',
        },
      ],
    },
  },
  {
    id: COMPLETE,
    kind: 'screen-spec',
    key: 'order-complete',
    title: '注文完了画面',
    values: {
      'overview/purpose': '注文が確定したことと注文番号を伝える。',
      'usage-scenario/main-scenario': '注文確認画面から遷移し、注文番号を控える。',
      'screen-fields/screen-fields': [
        {
          name: '注文番号',
          fieldKey: 'orderId',
          inputType: 'label',
          required: false,
          editable: false,
        },
        {
          name: '獲得ポイント',
          fieldKey: 'earnedPoints',
          inputType: 'label',
          required: false,
          editable: false,
        },
      ],
      'events/events': [
        { eventName: '買い物を続ける', triggerType: 'onClick', actionType: '画面遷移', target: '' },
      ],
    },
  },
  {
    id: CART_API,
    kind: 'api-spec',
    key: 'get-cart',
    title: 'カート取得API',
    values: {
      'overview/purpose': 'ログイン中の利用者のカートを返す。',
      'endpoint-basic/endpoint': '/api/v1/cart',
      'endpoint-basic/httpMethod': 'GET',
      'endpoint-basic/authRequired': true,
      'endpoint-basic/summary': 'カートの中身と合計金額を返す',
      'response-parameters/response-parameters': [
        parameter('カートID', 'cartId', 'string', 'カートの識別子'),
        parameter('商品', 'items', 'array', 'カート内の商品'),
        parameter('合計金額', 'totalAmount', 'number', '税込みの合計'),
      ],
      'error-responses/error-responses': [
        {
          errorCode: '401',
          errorName: 'Unauthorized',
          condition: 'ログインしていない',
          message: 'ログインしてください',
        },
      ],
      'data-access/data-access': [{ operation: 'SELECT', entityName: 'carts' }],
      'processing-flow/processingFlow': '1. 認証を確認\n2. カートを取得\n3. 合計を計算して返却',
    },
  },
  {
    id: ORDER_API,
    kind: 'api-spec',
    key: 'submit-order',
    title: '注文確定API',
    values: {
      'overview/purpose': '在庫を確認し、決済して注文を登録する。',
      'endpoint-basic/endpoint': '/api/v1/orders',
      'endpoint-basic/httpMethod': 'POST',
      'endpoint-basic/authRequired': true,
      'endpoint-basic/summary': '注文の確定と決済',
      'request-parameters/request-parameters': [
        { ...parameter('カートID', 'cartId', 'string', '注文するカート'), required: true },
        {
          ...parameter('支払い方法', 'paymentMethod', 'string', 'credit または bank'),
          required: true,
        },
        {
          ...parameter('カード番号', 'cardNumber', 'string', 'credit のとき必須'),
          required: false,
        },
        { ...parameter('配送先ID', 'addressId', 'string', '届け先の住所'), required: true },
      ],
      'response-parameters/response-parameters': [
        parameter('注文ID', 'orderId', 'string', '発行した注文番号'),
        parameter('状態', 'status', 'string', 'confirmed'),
      ],
      'error-responses/error-responses': [
        {
          errorCode: '400',
          errorName: 'Bad Request',
          condition: '入力の不足',
          message: '入力内容に誤りがあります',
        },
        {
          errorCode: '402',
          errorName: 'Payment Failed',
          condition: '決済に失敗',
          message: '決済に失敗しました',
        },
        {
          errorCode: '409',
          errorName: 'Out of Stock',
          condition: '在庫不足',
          message: '在庫が不足しています',
        },
      ],
      'data-access/data-access': [
        { operation: 'INSERT', entityName: 'orders', mapping: "status = 'confirmed'" },
        {
          operation: 'INSERT',
          entityName: 'order_items',
          mapping: 'book_id = カートの商品; quantity = カートの数量',
        },
        { operation: 'DELETE', entityName: 'carts', note: '注文済みのカートを消す' },
      ],
      'processing-flow/processingFlow':
        '1. 在庫を確認\n2. 決済を実行\n3. 注文と明細を登録\n4. カートを削除\n5. 注文番号を返却',
    },
  },
  {
    id: 'sample-order-er',
    kind: 'er-spec',
    key: 'order-model',
    title: '注文データモデル',
    values: {
      'overview/purpose': '注文とカートのデータモデルを定義する。',
      'overview/scope': '注文、注文明細、カート',
      'entities/entities': [
        {
          entityName: '注文',
          physicalName: 'orders',
          description: '確定した注文',
          entityType: 'transaction',
        },
        {
          entityName: '注文明細',
          physicalName: 'order_items',
          description: '注文に含まれる本',
          entityType: 'transaction',
        },
        {
          entityName: 'カート',
          physicalName: 'carts',
          description: '注文前の買い物かご',
          entityType: 'transaction',
        },
      ],
      'attributes/attributes': [
        attribute('orders', '注文ID', 'order_id', 'BIGINT', { isPrimaryKey: true }),
        attribute('orders', '利用者ID', 'user_id', 'BIGINT'),
        attribute('orders', '支払い方法', 'payment_method', 'VARCHAR', { length: '20' }),
        attribute('orders', '状態', 'status', 'VARCHAR', { length: '20' }),
        attribute('orders', '合計金額', 'total_amount', 'DECIMAL', { length: '10' }),
        attribute('orders', '注文日時', 'ordered_at', 'TIMESTAMP', { defaultValue: '現在時刻' }),
        attribute('order_items', '明細ID', 'order_item_id', 'BIGINT', { isPrimaryKey: true }),
        attribute('order_items', '注文ID', 'order_id', 'BIGINT'),
        attribute('order_items', '本ID', 'book_id', 'BIGINT'),
        attribute('order_items', '数量', 'quantity', 'INTEGER'),
        attribute('carts', 'カートID', 'cart_id', 'BIGINT', { isPrimaryKey: true }),
        attribute('carts', '利用者ID', 'user_id', 'BIGINT'),
      ],
      'relationships/relationships': [
        {
          relationName: '注文と明細',
          parentEntity: 'orders',
          childEntity: 'order_items',
          cardinality: '1:N',
          foreignKey: 'order_id',
          constraintType: 'CASCADE',
        },
      ],
      'indexes/indexes': [
        {
          indexName: 'idx_orders_user',
          entityName: 'orders',
          columns: 'user_id',
          isUnique: false,
          purpose: '利用者ごとの注文一覧',
        },
      ],
    },
  },
  {
    id: 'sample-order-rule',
    kind: 'business-rule',
    key: 'order-rules',
    title: '注文のルール',
    values: {
      'overview/purpose': '注文確定時に守る業務ルールを定義する。',
      'conditions/conditions': [
        {
          conditionId: 'C-01',
          conditionName: 'ログイン済み',
          description: '利用者がログインしている',
        },
      ],
      'rules/rules': [
        {
          ruleId: 'R-01',
          ruleName: '在庫の確認',
          category: 'constraint',
          priority: 'critical',
          condition: '注文確定時',
          action: '在庫が足りなければ注文を中止する',
          expectedResult: '在庫不足のエラーを返す',
        },
      ],
      'validations/validations': [
        {
          validationId: 'V-01',
          target: 'deliveryNote',
          validationType: 'length',
          rule: 'maxLength(200)',
          errorMessage: '配送メモは200文字以内で入力してください',
        },
      ],
    },
  },
  {
    id: 'sample-use-case-order',
    kind: 'use-case',
    key: 'order-from-cart',
    title: 'カートに入れた本を注文する',
    values: {
      'actor/role': '会員',
      'actor/login': 'yes',
      // The cart screen has no specification, which only a use case brings to light.
      'start/screenName': 'カート画面',
      'start/precondition': 'カートに本が1冊以上ある',
      'success/conditions': [
        { kind: 'screen', screen: documentRef(COMPLETE) },
        { kind: 'field', screen: documentRef(COMPLETE), fieldKey: 'orderId' },
        {
          kind: 'data',
          entityName: 'orders',
          operation: 'INSERT',
          column: 'status',
          value: 'confirmed',
        },
      ],
      'failures/failures': [
        { situation: '在庫不足', screenName: 'カート画面' },
        { situation: '決済に失敗', screen: documentRef(CONFIRM) },
      ],
    },
  },
  {
    id: 'sample-use-case-cancel',
    kind: 'use-case',
    key: 'cancel-order',
    title: '確定した注文を取り消す',
    values: {
      'actor/role': '会員',
      'actor/login': 'yes',
      'start/screen': documentRef(COMPLETE),
      'start/precondition': '注文がまだ発送されていない',
      'success/conditions': [
        {
          kind: 'data',
          entityName: 'orders',
          operation: 'UPDATE',
          column: 'status',
          value: '取消',
        },
      ],
      'failures/failures': [{ situation: 'もう発送されていた', screen: documentRef(COMPLETE) }],
    },
  },
  {
    id: 'sample-use-case-payment',
    kind: 'use-case',
    key: 'choose-payment',
    title: '支払い方法を選んで注文する',
    values: {
      'actor/role': '会員',
      'actor/login': 'yes',
      'start/screen': documentRef(CONFIRM),
      'success/conditions': [{ kind: 'screen', screen: documentRef(COMPLETE) }],
    },
  },
];

/** Create a fresh copy of the sample project. */
export function createSampleProject(): SampleProject {
  const values: SampleProject['values'] = {};
  const documents = seeds.map((seed) => {
    const document = instantiateDocument(seed.kind, seed.id);
    const seedValues = JSON.parse(JSON.stringify(seed.values)) as Record<string, unknown>;
    const fieldValues: Record<string, unknown> = {};
    for (const section of document.sections) {
      for (const field of section.fields) {
        fieldValues[field.id] =
          seedValues[`${section.key}/${field.key}`] ??
          (field.valueType === 'table' ? [] : undefined);
      }
    }
    values[seed.id] = fieldValues;
    return { ...document, key: seed.key, title: seed.title, version: '0.1.0' };
  });

  return {
    project: {
      id: 'sample-bookshop',
      key: 'bookshop',
      title: 'オンライン書店',
      required: true,
      documents,
    },
    values,
  };
}

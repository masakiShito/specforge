/** A design document flattened to what the runtime needs to execute it. */
export interface RuntimeDocument {
  id: string;
  kind: string;
  title: string;
  fields: RuntimeField[];
}

export interface RuntimeField {
  sectionId: string;
  sectionKey: string;
  fieldId: string;
  fieldKey: string;
  value: unknown;
}

export type Row = Record<string, unknown>;

/** Where in the design documents a step comes from. */
export interface SourceRef {
  documentId: string;
  sectionId: string;
  fieldId: string;
  rowIndex?: number;
  columnKey?: string;
}

/** The five places a run can pass through, in order. */
export const stations = ['screen', 'check', 'api', 'data', 'result'] as const;
export type Station = (typeof stations)[number];

export type HoleKind =
  | 'api-undecided'
  | 'target-missing'
  | 'param-unsourced'
  | 'no-errors'
  | 'no-data-access'
  | 'entity-missing'
  | 'column-unsourced'
  | 'field-unsourced'
  | 'placeholder-unknown'
  | 'no-message'
  | 'no-ending'
  | 'screen-missing'
  | 'no-route'
  | 'no-data-change'
  | 'login-required'
  | 'no-error-response'
  | 'use-case-blank';

export interface FixInput {
  key: string;
  label: string;
  type: 'text' | 'select' | 'reference';
  placeholder?: string;
  options?: { value: string; label: string }[];
  /** Pre-filled answer. */
  initial?: string;
  /** Answers to pick from for a text input. Writing something else stays possible. */
  suggestions?: Suggestion[];
}

export interface Suggestion {
  /** What gets written into the document. */
  value: string;
  label: string;
  detail?: string;
  group: string;
}

/** How an answer given during a run is written back into a document. */
export interface Fix {
  id: string;
  label: string;
  documentId: string;
  documentTitle: string;
  fieldId: string;
  inputs: FixInput[];
  /** What answering does, where "writes into the document" does not say it. */
  effect?: string;
  /** A document to add before writing. */
  creates?: NewDocument;
  write?:
    | { op: 'append-row'; row: Row }
    | { op: 'set-cell'; rowIndex: number; columnKey: string }
    /** Adds "name = answer" to a cell holding a ;-separated list. */
    | { op: 'add-mapping'; rowIndex: number; columnKey: string; name: string };
}

/** A document that an answer adds. "{key}" in the title stands for the answer to that input. */
export interface NewDocument {
  kind: 'screen-spec' | 'api-spec';
  title: string;
  /** Values keyed by "sectionKey/fieldKey". */
  values: Record<string, unknown>;
  /** Inputs that belong to the new document, not to the row being written. */
  inputs: { input: string; field?: string }[];
  /** Column of the written row that points at the new document. */
  linkColumn?: string;
}

/** A question the design documents do not answer. */
export interface Hole {
  /** Stable while the names involved stay the same. Unique within a screen. */
  id: string;
  kind: HoleKind;
  station: Station;
  question: string;
  why: string;
  source: SourceRef;
  fixes: Fix[];
  /** Reason recorded when the team decided not to cover this. */
  waivedReason?: string;
}

export type ValueOrigin =
  | { kind: 'input'; fieldKey: string }
  | { kind: 'response'; api: string; key: string }
  | { kind: 'stated'; text: string }
  | { kind: 'generated'; text: string };

export interface ValueFlow {
  key: string;
  label: string;
  origin: ValueOrigin;
}

export interface DataChange {
  operation: string;
  entity: string;
  entityTitle: string;
  columns: ValueFlow[];
}

export interface Step {
  station: Station;
  title: string;
  detail?: string;
  /** Input field a check step is about. */
  fieldKey?: string;
  source?: SourceRef;
  /** True when the link was guessed from wording, not stated in the documents. */
  inferred?: boolean;
  flows?: ValueFlow[];
  change?: DataChange;
  message?: { type: string; text: string };
  nextScreenId?: string;
  hole?: Hole;
}

export type OutcomeKind = 'success' | 'invalid' | 'error' | 'hazard';

export interface Outcome {
  key: string;
  label: string;
  kind: OutcomeKind;
}

export type PathStatus = 'through' | 'blocked' | 'waived';

/** One event played out to one ending. */
export interface SpecPath {
  id: string;
  screenId: string;
  screenTitle: string;
  eventName: string;
  outcome: Outcome;
  steps: Step[];
  holes: Hole[];
  status: PathStatus;
  /** Station where the run stops, when blocked. */
  stopsAt?: Station;
}

export interface Constraint {
  fieldKey: string;
  fieldName: string;
  rule: ParsedRule;
  message?: string;
  source: SourceRef;
}

export type ParsedRule =
  | { type: 'required' }
  | { type: 'minLength' | 'maxLength' | 'min' | 'max'; limit: number }
  | { type: 'pattern'; pattern: string }
  | { type: 'email' }
  | { type: 'unknown'; text: string };

export interface ScreenField {
  key: string;
  name: string;
  inputType: string;
  required: boolean;
  editable: boolean;
  visibleCondition: string;
  /** Choices as stored and as shown: "credit=クレジットカード". */
  options: { value: string; label: string }[];
  note: string;
  source: SourceRef;
}

export interface ScreenEvent {
  name: string;
  trigger: string;
  /** Not written in the documents; added so that opening the screen can be run. */
  implicit: boolean;
  target: string;
  source: SourceRef;
  paths: SpecPath[];
}

export interface ScreenModel {
  id: string;
  title: string;
  purpose: string;
  fields: ScreenField[];
  constraints: Constraint[];
  events: ScreenEvent[];
}

export interface Coverage {
  total: number;
  through: number;
  blocked: number;
  waived: number;
}

export interface SpecModel {
  screens: ScreenModel[];
  paths: SpecPath[];
  /** Unanswered questions, each listed once however many paths it blocks. */
  holes: { hole: Hole; screenId: string; paths: SpecPath[] }[];
  coverage: Coverage;
  entities: EntityModel[];
  useCases: UseCaseModel[];
}

export interface EntityModel {
  title: string;
  physicalName: string;
  columns: { key: string; label: string }[];
}

/** A screen named by a use case. It has no id while nobody has specified it. */
export interface ScreenTarget {
  id?: string;
  title: string;
}

export type UseCaseCondition =
  | { kind: 'screen'; label: string; screen: ScreenTarget }
  | { kind: 'field'; label: string; screen: ScreenTarget; fieldKey: string }
  | {
      kind: 'data';
      label: string;
      entity: string;
      operation: string;
      column: string;
      value: string;
    };

export interface UseCaseStep extends Step {
  /** Screen the user is on. */
  place: ScreenTarget;
  /** Document whose decision record a hole in this step belongs to. */
  ownerId: string;
}

/** One way a use case can go: to its goal, or through one failure. */
export interface UseCasePlay {
  key: string;
  /** What happens: "成功", or the failure as the use case words it. */
  situation: string;
  label: string;
  /** Where a failure should leave the user. */
  returnsTo?: ScreenTarget;
  steps: UseCaseStep[];
  /** Questions met on the way, each once, with the document that owns its decision. */
  holes: { hole: Hole; ownerId: string }[];
  /** "waiting" while the way to the goal is unknown, so that the failure cannot be tried. */
  status: PathStatus | 'waiting';
}

export interface UseCaseModel {
  id: string;
  goal: string;
  actor: string;
  loggedIn: boolean;
  precondition: string;
  start: ScreenTarget;
  conditions: UseCaseCondition[];
  /** Step of the successful play that meets each condition. Undefined while no way is known. */
  metAt: (number | undefined)[];
  /** Screens on the way to the goal. Undefined while no way is known. */
  route?: ScreenTarget[];
  success: UseCasePlay;
  failures: UseCasePlay[];
  status: PathStatus;
}

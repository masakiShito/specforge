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
  | 'no-ending';

export interface FixInput {
  key: string;
  label: string;
  type: 'text' | 'select' | 'reference';
  placeholder?: string;
  options?: { value: string; label: string }[];
  /** Pre-filled answer. */
  initial?: string;
}

/** How an answer given during a run is written back into a document. */
export interface Fix {
  id: string;
  label: string;
  documentId: string;
  documentTitle: string;
  fieldId: string;
  inputs: FixInput[];
  write:
    | { op: 'append-row'; row: Row }
    | { op: 'set-cell'; rowIndex: number; columnKey: string }
    /** Adds "name = answer" to a cell holding a ;-separated list. */
    | { op: 'add-mapping'; rowIndex: number; columnKey: string; name: string };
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
  options: string[];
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
}

import type {
  Fix,
  Hole,
  SpecModel,
  SpecPath,
  Step,
  UseCaseModel,
  UseCasePlay,
} from '@specforge/spec-runtime';

/** A question the documents leave open, and everything that stops at it. */
export interface Question {
  id: string;
  hole: Hole;
  /** Document that records the decision when the question is set aside. */
  ownerId: string;
  blocks: string[];
}

/** Hole ids are unique only within their owner. */
const questionId = (ownerId: string, hole: Hole) => `${ownerId}::${hole.id}`;

const pathLabel = (path: SpecPath) =>
  `${path.screenTitle} / ${path.eventName} / ${path.outcome.label}`;

/** Every question of single operations and use cases, the ones that block most first. */
export function collectQuestions(model: SpecModel): Question[] {
  const questions = new Map<string, Question>();
  const add = (ownerId: string, hole: Hole, blocks: string[]) => {
    const id = questionId(ownerId, hole);
    const known = questions.get(id);
    if (known) known.blocks.push(...blocks);
    else questions.set(id, { id, hole, ownerId, blocks: [...blocks] });
  };
  // model.holes lists only open questions; paths also carry those set aside.
  for (const path of model.paths) {
    for (const hole of path.holes) add(path.screenId, hole, [pathLabel(path)]);
  }
  for (const useCase of model.useCases) {
    for (const play of [useCase.success, ...useCase.failures]) {
      for (const { hole, ownerId } of play.holes) {
        add(ownerId, hole, [`ユースケース: ${useCase.goal} / ${play.situation}`]);
      }
    }
  }
  return [...questions.values()].sort((a, b) => b.blocks.length - a.blocks.length);
}

export const isOpen = ({ hole }: Question) => hole.waivedReason === undefined;

export function describeQuestion({ id, hole, blocks }: Question) {
  return {
    question_id: id,
    question: hole.question,
    why: hole.why,
    document_id: hole.source.documentId,
    set_aside_because: hole.waivedReason,
    blocks: [...new Set(blocks)],
    ways_to_answer: hole.fixes.map(describeFix),
  };
}

function describeFix(fix: Fix) {
  return {
    fix_id: fix.id,
    label: fix.label,
    writes_to: fix.write ? fix.documentTitle : undefined,
    creates_document: fix.creates?.kind,
    effect: fix.effect,
    answers: fix.inputs.map(({ key, label, type, placeholder, options, initial }) => ({
      key,
      label,
      type,
      example: placeholder,
      options,
      suggested: initial,
    })),
  };
}

export function describePath(path: SpecPath) {
  return {
    path_id: path.id,
    screen: path.screenTitle,
    operation: path.eventName,
    outcome: path.outcome.label,
    status: path.status,
    stops_at: path.stopsAt,
  };
}

export function describeUseCase(useCase: UseCaseModel) {
  return {
    use_case_id: useCase.id,
    who: useCase.actor,
    goal: useCase.goal,
    status: useCase.status,
    route: useCase.route?.map((screen) => screen.title),
    conditions: useCase.conditions.map(({ label }, index) => ({
      label,
      met: useCase.metAt[index] !== undefined,
    })),
    situations: [useCase.success, ...useCase.failures].map((play) => ({
      situation: play.situation,
      status: play.status,
    })),
  };
}

export function describeSteps(ownerIdOf: (index: number) => string, steps: Step[]) {
  return steps.map((step, index) => ({
    station: step.station,
    title: step.title,
    detail: step.detail,
    guessed: step.inferred || undefined,
    values: step.flows?.map(describeFlow),
    data: step.change && {
      operation: step.change.operation,
      entity: step.change.entity,
      columns: step.change.columns.map(describeFlow),
    },
    message: step.message?.text,
    question_id: step.hole && questionId(ownerIdOf(index), step.hole),
    question: step.hole?.question,
  }));
}

export const describePlay = (play: UseCasePlay) => ({
  situation: play.situation,
  status: play.status,
  steps: describeSteps((index) => play.steps[index]!.ownerId, play.steps),
});

function describeFlow({ key, label, origin }: NonNullable<Step['flows']>[number]) {
  const from = {
    input: () => `入力 ${'fieldKey' in origin ? origin.fieldKey : ''}`,
    response: () => ('api' in origin ? `${origin.api} の ${origin.key}` : ''),
    stated: () => ('text' in origin ? origin.text : ''),
    generated: () => ('text' in origin ? origin.text : ''),
  }[origin.kind]();
  return { key, label, from };
}

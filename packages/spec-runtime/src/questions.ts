import type { Hole, SpecModel, SpecPath } from './types';

/** An unanswered question, with everything that waits for it. */
export interface OpenQuestion {
  hole: Hole;
  /** Document whose decision record the question belongs to. */
  ownerId: string;
  paths: SpecPath[];
  /** Plays of use cases that stop here. */
  plays: { useCaseId: string; goal: string; situation: string }[];
}

/** Every open question of single operations and use cases, the one holding up most first. */
export function openQuestions(model: SpecModel): OpenQuestion[] {
  const questions = new Map<string, OpenQuestion>();
  const entryFor = (ownerId: string, hole: Hole) => {
    const key = `${ownerId}\n${hole.id}`;
    const entry = questions.get(key) ?? { hole, ownerId, paths: [], plays: [] };
    questions.set(key, entry);
    return entry;
  };
  for (const { hole, screenId, paths } of model.holes) {
    entryFor(screenId, hole).paths.push(...paths);
  }
  for (const useCase of model.useCases) {
    for (const play of [useCase.success, ...useCase.failures]) {
      for (const { hole, ownerId } of play.holes) {
        if (hole.waivedReason !== undefined) continue;
        entryFor(ownerId, hole).plays.push({
          useCaseId: useCase.id,
          goal: useCase.goal,
          situation: play.situation,
        });
      }
    }
  }
  const weight = ({ paths, plays }: OpenQuestion) => paths.length + plays.length;
  return [...questions.values()].sort((a, b) => weight(b) - weight(a));
}

import type { Score } from './score';
import { coreScores } from './scores';
import { moreScores } from './scores-more';

/** Every page of the section, by the name of its exercise. */
export const scoreRecipes = { ...coreScores, ...moreScores } satisfies Record<string, (key: string) => Score>;
export type ScoreId = keyof typeof scoreRecipes;

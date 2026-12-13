/**
 * A running total of what the run has spent, by our own sums. Every paid
 * call is checked against it first, so the run stops at the limit even if
 * the API's own spending limit is slow to notice.
 */
export interface Budget {
  readonly limit: number;
  spent: () => number;
  left: () => number;
  isSpent: () => boolean;
  spend: (dollars: number) => void;
  /** The most a new session may spend, in whole US cents, at least one. */
  sessionLimitCents: () => number;
}

const CENTS = 100;

export const createBudget = (limit: number): Budget => {
  let spent = 0;
  const left = (): number => Math.max(0, limit - spent);

  return {
    isSpent: () => spent >= limit,
    left,
    limit,
    sessionLimitCents: () => Math.max(1, Math.ceil(left() * CENTS)),
    spend: (dollars) => {
      spent += dollars;
    },
    spent: () => spent,
  };
};

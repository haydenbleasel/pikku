import { describe, expect, it } from "bun:test";

import { createBudget } from "../../scripts/spike/budget.ts";

describe("the budget", () => {
  it("is spent once the limit is reached", () => {
    const budget = createBudget(1);
    budget.spend(0.6);

    expect(budget.isSpent()).toBeFalsy();
    expect(budget.left()).toBeCloseTo(0.4, 10);

    budget.spend(0.4);

    expect(budget.isSpent()).toBeTruthy();
    expect(budget.left()).toBe(0);
  });

  it("gives a new session what is left, in whole cents", () => {
    const budget = createBudget(2);
    budget.spend(0.755);

    expect(budget.sessionLimitCents()).toBe(125);
  });

  it("never gives a session less than a cent, the least the API allows", () => {
    const budget = createBudget(1);
    budget.spend(1.5);

    expect(budget.sessionLimitCents()).toBe(1);
  });
});

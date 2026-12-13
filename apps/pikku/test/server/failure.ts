import { TurnError } from "../../src/server/mind/mind.ts";

/**
 * How a turn failed. Work that ends well, or fails in some other way, fails
 * the test that asked.
 */
export const failureOf = async <Done>(
  work: Promise<Done>
): Promise<TurnError> => {
  try {
    await work;
  } catch (error) {
    if (error instanceof TurnError) {
      return error;
    }

    throw error;
  }

  throw new Error("The work did not fail.");
};

/**
 * What the browser keeps for the island from one visit to the next: a word
 * or two under a name, such as whether sound was wanted. Some browsers keep
 * nothing, or will not say what they kept, and there it is as if nothing
 * had been: whatever was to be remembered is asked or said again.
 */

/** What is kept under a name, or null if nothing is. */
export const kept = (name: string): string | null => {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
};

/** Keeps a word under a name, or with null lets go of what was kept there. */
export const keep = (name: string, word: string | null): void => {
  try {
    if (word === null) {
      localStorage.removeItem(name);
    } else {
      localStorage.setItem(name, word);
    }
  } catch {
    // Somewhere that keeps nothing: it is as it was before.
  }
};

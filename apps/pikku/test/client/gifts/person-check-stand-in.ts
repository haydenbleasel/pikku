import { act } from "react";

/**
 * A stand-in for Cloudflare's check that a visitor is a person. The test
 * window runs no script it is asked for, so what Cloudflare's script would
 * have put on the page is put there by the test, and taken away after it.
 * Nothing is asked of Cloudflare.
 */

/** What the script puts on the page, as the form uses it. */
type Turnstile = NonNullable<Window["turnstile"]>;

/** A check the page asked to be shown: where, and with what. */
export interface Shown {
  /** The name the check was given, which it is taken away by. */
  widget: string;
  on: HTMLElement;
  asked: Parameters<Turnstile["render"]>[1];
}

/** What the page has asked of the script since it was put there. */
export interface Checks {
  /** Every check the page asked to be shown, oldest first. */
  shown: Shown[];
  /** The checks the page asked to be taken away, by their names. */
  removed: string[];
}

/** Puts what the script would have on the page, and says what is asked of it. */
export const loadCheck = (): Checks => {
  const checks: Checks = { removed: [], shown: [] };

  window.turnstile = {
    remove: (widget) => {
      checks.removed.push(widget);
    },
    render: (on, asked) => {
      const widget = `check-${checks.shown.length + 1}`;
      checks.shown.push({ asked, on, widget });

      return widget;
    },
  };

  return checks;
};

/** Where the script is asked for from: Cloudflare's own address for it. */
const FROM_CLOUDFLARE = 'script[src^="https://challenges.cloudflare.com/"]';

/** The tags the page has asked for the script with. */
export const scriptTags = (): HTMLScriptElement[] => [
  ...document.head.querySelectorAll<HTMLScriptElement>(FROM_CLOUDFLARE),
];

/** Says the script has loaded, as the browser does once it has run. */
export const finishLoading = async (): Promise<void> => {
  await act(() => {
    for (const script of scriptTags()) {
      script.dispatchEvent(new Event("load"));
    }
  });
};

/** Says the script could not be loaded, as the browser does when it is kept out. */
export const failLoading = async (): Promise<void> => {
  await act(() => {
    for (const script of scriptTags()) {
      script.dispatchEvent(new Event("error"));
    }
  });
};

/** The check the page last asked to be shown. */
const latest = (checks: Checks): Shown => {
  const shown = checks.shown.at(-1);

  if (!shown) {
    throw new Error("The page has not asked for a check to be shown.");
  }

  return shown;
};

/** Passes the check on the page, which hands the form proof of a person. */
export const pass = async (checks: Checks, token: string): Promise<void> => {
  await act(() => {
    latest(checks).asked.callback(token);
  });
};

/** Lets the proof the form was handed run out. */
export const expire = async (checks: Checks): Promise<void> => {
  await act(() => {
    latest(checks).asked["expired-callback"]();
  });
};

/** Has the check go wrong, as when Cloudflare cannot be reached. */
export const fail = async (checks: Checks): Promise<void> => {
  await act(() => {
    latest(checks).asked["error-callback"]();
  });
};

/** Takes away what the script put on the page, and the script's own tag. */
export const unloadCheck = (): void => {
  Reflect.deleteProperty(window, "turnstile");

  for (const script of scriptTags()) {
    script.remove();
  }
};

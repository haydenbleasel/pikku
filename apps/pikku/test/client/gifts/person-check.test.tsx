import { afterEach, describe, expect, it } from "bun:test";

import { PersonCheck } from "../../../src/client/gifts/person-check.tsx";
import { draw, press, withPage } from "../page.ts";
import {
  expire,
  fail,
  failLoading,
  finishLoading,
  loadCheck,
  pass,
  scriptTags,
  unloadCheck,
} from "./person-check-stand-in.ts";

withPage();

const SITE_KEY = "a-site-key-of-the-tests";

/** What the form has been handed, latest last: proof, or word it is gone. */
const handed: (string | null)[] = [];

const onToken = (token: string | null): void => {
  handed.push(token);
};

afterEach(() => {
  unloadCheck();
  handed.length = 0;
});

describe("the check that a visitor is a person", () => {
  it("asks for Cloudflare's script once, however many times it is wanted", async () => {
    await draw(<PersonCheck onToken={onToken} siteKey={SITE_KEY} />);
    await draw(<PersonCheck onToken={onToken} siteKey={SITE_KEY} />);
    const [script, ...others] = scriptTags();

    expect(others).toHaveLength(0);
    expect(script?.src).toBe(
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
    );
    expect(script?.async).toBeTruthy();
  });

  it("is shown at once where the script has loaded already", async () => {
    const checks = loadCheck();

    const within = await draw(
      <PersonCheck onToken={onToken} siteKey={SITE_KEY} />
    );

    const [shown] = checks.shown;

    expect(checks.shown).toHaveLength(1);
    expect(within.contains(shown?.on ?? null)).toBeTruthy();
    expect(shown?.asked.sitekey).toBe(SITE_KEY);
    expect(shown?.asked.theme).toBe("light");
  });

  it("waits for the script where it has not loaded yet", async () => {
    const within = await draw(
      <PersonCheck onToken={onToken} siteKey={SITE_KEY} />
    );

    // The script comes with what it puts on the page, and then says so.
    const checks = loadCheck();
    await finishLoading();
    const [shown] = checks.shown;

    expect(checks.shown).toHaveLength(1);
    expect(within.contains(shown?.on ?? null)).toBeTruthy();
    expect(shown?.asked.sitekey).toBe(SITE_KEY);
  });

  it("shows nothing if the script loads without what it should bring", async () => {
    const within = await draw(
      <PersonCheck onToken={onToken} siteKey={SITE_KEY} />
    );

    await finishLoading();

    expect(within.textContent).toBe("");
    expect(handed).toStrictEqual([]);
  });

  it("says so when the script cannot be loaded, and takes the script that failed off the page", async () => {
    const within = await draw(
      <PersonCheck onToken={onToken} siteKey={SITE_KEY} />
    );

    await failLoading();

    expect(within.textContent).toBe(
      "The check that you are a person could not be loaded, so nothing can be left just now. Something in your browser may be keeping it out. Try again."
    );
    expect(scriptTags()).toHaveLength(0);
    expect(handed).toStrictEqual([]);
  });

  it("asks for the script afresh when asked to try again, and shows the check once it loads", async () => {
    const within = await draw(
      <PersonCheck onToken={onToken} siteKey={SITE_KEY} />
    );

    await failLoading();
    await press(within.querySelector("button") ?? within);
    const askedAgain = scriptTags().length;
    const checks = loadCheck();
    await finishLoading();

    expect(askedAgain).toBe(1);
    expect(within.textContent).toBe("");
    expect(checks.shown).toHaveLength(1);
    expect(within.contains(checks.shown[0]?.on ?? null)).toBeTruthy();
  });

  it("takes a script that failed off the page when nothing is waiting on it any more", async () => {
    const within = await draw(
      <PersonCheck onToken={onToken} siteKey={SITE_KEY} />
    );

    await draw(null, within);
    await failLoading();

    expect(scriptTags()).toHaveLength(0);
  });

  it("hands over proof of a person when the check passes", async () => {
    const checks = loadCheck();
    await draw(<PersonCheck onToken={onToken} siteKey={SITE_KEY} />);
    await pass(checks, "proof-of-a-person");

    expect(handed).toStrictEqual(["proof-of-a-person"]);
  });

  it("says the proof is gone when it runs out, and when the check goes wrong", async () => {
    const checks = loadCheck();
    await draw(<PersonCheck onToken={onToken} siteKey={SITE_KEY} />);
    await pass(checks, "proof-of-a-person");
    await expire(checks);
    await pass(checks, "more-proof");
    await fail(checks);

    expect(handed).toStrictEqual([
      "proof-of-a-person",
      null,
      "more-proof",
      null,
    ]);
  });

  it("takes its check away when it goes from the page", async () => {
    const checks = loadCheck();

    const within = await draw(
      <PersonCheck onToken={onToken} siteKey={SITE_KEY} />
    );

    await draw(null, within);

    expect(checks.removed).toStrictEqual(["check-1"]);
  });

  it("shows no check if it went from the page before the script loaded", async () => {
    const within = await draw(
      <PersonCheck onToken={onToken} siteKey={SITE_KEY} />
    );

    await draw(null, within);
    const checks = loadCheck();
    await finishLoading();

    expect(checks.shown).toStrictEqual([]);
    expect(checks.removed).toStrictEqual([]);
  });

  it("asks again when it is drawn afresh, as proof can be used only once", async () => {
    const checks = loadCheck();

    const within = await draw(
      <PersonCheck key="first" onToken={onToken} siteKey={SITE_KEY} />
    );

    await draw(
      <PersonCheck key="second" onToken={onToken} siteKey={SITE_KEY} />,
      within
    );

    expect(checks.removed).toStrictEqual(["check-1"]);
    expect(checks.shown.map((shown) => shown.widget)).toStrictEqual([
      "check-1",
      "check-2",
    ]);
  });
});

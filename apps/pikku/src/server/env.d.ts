/**
 * Settings that may be left out. `wrangler types` writes the rest of `Env`
 * from wrangler.jsonc, and these are added to it.
 */
interface Env {
  /**
   * The secret key of the Turnstile widget that checks a visitor is a
   * person. Without it, and off a developer's own machine, nothing can be
   * left for Pikku.
   */
  TURNSTILE_SECRET_KEY?: string;
  /**
   * Where word is sent when something is wrong with Pikku: the address of
   * an incoming webhook, over HTTPS. Without it nobody is told.
   */
  ALERT_WEBHOOK_URL?: string;
  /**
   * The Client ID of the app at X that Pikku posts through. Without it, and
   * the secret below, Pikku has no name on X and is offered nothing to do
   * there.
   */
  X_CLIENT_ID?: string;
  /** The Client Secret of the same app. */
  X_CLIENT_SECRET?: string;
  /**
   * The private half of the key Pikku signs its letters with, as the post
   * office's `make-key` prints it. Without it Pikku has no post: no letter
   * is collected, and Pikku is offered nobody to write to.
   */
  MAIL_KEY?: string;
}

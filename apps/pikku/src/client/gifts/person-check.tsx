import { useCallback, useEffect, useRef, useState } from "react";

/** The parts of Cloudflare Turnstile's script that are used here. */
interface Turnstile {
  render: (
    element: HTMLElement,
    options: {
      sitekey: string;
      theme: "light";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    }
  ) => string;
  remove: (widget: string) => void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** The script, added to the page the first time it is wanted. */
const scriptTag = (): HTMLScriptElement => {
  const found = document.querySelector<HTMLScriptElement>(
    `script[src="${SCRIPT}"]`
  );

  if (found) {
    return found;
  }

  const script = document.createElement("script");
  script.src = SCRIPT;
  script.async = true;
  // A script that did not load is taken off the page, so that the next try
  // adds it afresh: a browser does not load the same one twice.
  script.addEventListener(
    "error",
    () => {
      script.remove();
    },
    { once: true }
  );
  document.head.append(script);

  return script;
};

interface PersonCheckProps {
  /** The public key of the site's Turnstile widget. */
  siteKey: string;
  /** Called with proof of a person, and with null when it runs out. */
  onToken: (token: string | null) => void;
}

interface WidgetProps extends PersonCheckProps {
  /** Called if the script that draws the check does not load. */
  onMissing: () => void;
}

/** The check itself, drawn by Cloudflare's script once that has loaded. */
const Widget = ({ siteKey, onToken, onMissing }: WidgetProps) => {
  const holder = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = holder.current;
    let widget: string | null = null;
    let gone = false;

    const forget = (): void => {
      onToken(null);
    };

    const show = (): void => {
      if (gone || !element || !window.turnstile) {
        return;
      }

      widget = window.turnstile.render(element, {
        callback: onToken,
        "error-callback": forget,
        "expired-callback": forget,
        sitekey: siteKey,
        theme: "light",
      });
    };

    const script = scriptTag();

    if (window.turnstile) {
      show();
    } else {
      script.addEventListener("load", show, { once: true });
      script.addEventListener("error", onMissing, { once: true });
    }

    return () => {
      gone = true;
      script.removeEventListener("load", show);
      script.removeEventListener("error", onMissing);

      if (widget !== null) {
        window.turnstile?.remove(widget);
      }
    };
  }, [siteKey, onToken, onMissing]);

  return <div className="min-h-16.25" ref={holder} />;
};

/**
 * Cloudflare's check that a visitor is a person and not a script. Most
 * people never have to do anything: it passes on its own after a moment. A
 * proof can only be used once, so give this a new `key` to ask again.
 *
 * The check is a script of Cloudflare's, and a browser may not load it: the
 * line may be down, or something may be set to keep such scripts out. Nothing
 * can be left without it, so the page says so, and offers to try again.
 */
export const PersonCheck = ({ siteKey, onToken }: PersonCheckProps) => {
  const [missing, setMissing] = useState(false);

  const onMissing = useCallback(() => {
    setMissing(true);
  }, []);

  if (!missing) {
    return <Widget onMissing={onMissing} onToken={onToken} siteKey={siteKey} />;
  }

  return (
    <p className="text-ink text-base/7 text-pretty sm:text-sm/6">
      The check that you are a person could not be loaded, so nothing can be
      left just now. Something in your browser may be keeping it out.{" "}
      <button
        className="hover:text-ink/70 underline"
        onClick={() => {
          setMissing(false);
        }}
        type="button"
      >
        Try again.
      </button>
    </p>
  );
};

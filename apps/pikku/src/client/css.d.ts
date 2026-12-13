import "react";

declare module "react" {
  /**
   * A property of our own that an element is given for its class to read:
   * `--paper-turn`, `--held`. React's own types know only the ones a
   * browser knows.
   */
  interface CSSProperties {
    [property: `--${string}`]: string | number;
  }
}

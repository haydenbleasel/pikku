import type { ReactNode } from "react";

/**
 * What a page of the almanac is set in. The name at its top is in the
 * panel that holds it. Everything here goes down the page under that.
 */

/** The size of the words down a page. */
export const LINE = "text-base/7 text-pretty sm:text-[0.9375rem]/[1.375rem]";

/** The size of what is said under them, which is a little smaller. */
export const SMALL = "text-base/7 text-pretty sm:text-sm/5";

interface StampProps {
  /** The address of the picture. */
  src: string;
  /** How big it is, and where it goes. */
  className: string;
}

/**
 * A picture printed on the page with a rubber stamp. Each is drawn on white,
 * and the white is let go of, so that the page shows between the inks.
 */
export const Stamp = ({ src, className }: StampProps) => (
  <img
    alt=""
    className={`object-contain mix-blend-multiply ${className}`}
    src={src}
  />
);

interface IntroProps {
  /** A stamp for the words to run round, by its address, if there is one. */
  stamp: string | null;
  children: ReactNode;
}

/** A sentence or two at the top of a page on what it shows. */
export const Intro = ({ stamp, children }: IntroProps) => (
  <p className={`${LINE} text-ink/80`}>
    {stamp === null ? null : (
      <Stamp className="float-right mb-1 ml-2.5 h-18 w-20" src={stamp} />
    )}
    {children}
  </p>
);

interface HeadingProps {
  id: string;
  children: ReactNode;
}

/** The name of a part of a page, printed by hand in green. */
export const Heading = ({ id, children }: HeadingProps) => (
  <h3
    className="font-hand text-forest text-lg/[1.2] font-bold text-balance"
    id={id}
  >
    {children}
  </h3>
);

interface CountProps {
  children: ReactNode;
}

/** A number that goes with a heading, at the far end of its line. */
export const Count = ({ children }: CountProps) => (
  <span className="text-forest shrink-0 text-sm/5 font-semibold tabular-nums sm:text-[0.8125rem]/5">
    {children}
  </span>
);

/** A fine line ruled across the page. */
export const Rule = () => <hr className="border-rule border-t-[1.5px]" />;

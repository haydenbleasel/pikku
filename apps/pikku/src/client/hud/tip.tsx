import type { ReactNode } from "react";

interface TipProps {
  /** Which side of the thing it names it shows on. */
  side: "above" | "below";
  /**
   * The end of that thing it lines up with on a narrow screen, where one
   * near the edge has no room to sit in the middle. Everywhere else, and
   * left out, it sits in the middle. `page-start` and `page-end` are for
   * the first and the last thing across the page, whose tips line up with
   * that end of them on every screen.
   */
  edge?: "start" | "end" | "page-start" | "page-end";
  children: ReactNode;
}

/**
 * A name for something that is only an icon. It shows while the icon is
 * pointed at or reached by the keyboard. The thing named must sit beside it
 * in an element with the classes `group relative`, and carry its own label
 * for anyone who cannot see this. The part of the page they are both in
 * takes `TIPPED`, so that the tip shows over an open panel.
 */
export const Tip = ({ side, edge, children }: TipProps) => (
  <p
    aria-hidden="true"
    className="bg-ink text-paper-bright pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 rounded-full px-3 py-1 text-sm/5 font-semibold whitespace-nowrap tabular-nums shadow-md not-group-hover:not-group-has-focus-visible:hidden data-[edge=page-end]:right-0 data-[edge=page-end]:left-auto data-[edge=page-end]:translate-x-0 data-[edge=page-start]:left-0 data-[edge=page-start]:translate-x-0 data-[side=above]:bottom-full data-[side=above]:-translate-y-2 data-[side=below]:top-full data-[side=below]:translate-y-2 max-sm:data-[edge=end]:right-0 max-sm:data-[edge=end]:left-auto max-sm:data-[edge=end]:translate-x-0 max-sm:data-[edge=start]:left-0 max-sm:data-[edge=start]:translate-x-0"
    data-edge={edge}
    data-side={side}
  >
    {children}
  </p>
);

import { Component, useState } from "react";
import type { ReactNode } from "react";

import { Note } from "../shell.tsx";

interface CatchProps {
  /** What to show in place of the children once they have failed. */
  instead: ReactNode;
  children: ReactNode;
}

interface CatchState {
  /** Whether what is inside could not be drawn. */
  failed: boolean;
}

/**
 * Shows its children until drawing them fails, and something else from then
 * on. React only lets a class catch a failure below it, so this is one. It
 * is begun again by being given a new `key`.
 */
class Catch extends Component<CatchProps, CatchState> {
  constructor(props: CatchProps) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError(): CatchState {
    return { failed: true };
  }

  override render(): ReactNode {
    const { children, instead } = this.props;
    const { failed } = this.state;

    return failed ? instead : children;
  }
}

interface BoundaryProps {
  children: ReactNode;
}

/**
 * Holds a page's contents, and stands in for them if they cannot be drawn.
 *
 * Around a release the viewer and the world can be a version apart for a
 * moment, and a page written for one may not be able to draw what the other
 * sends. Left alone, a failure like that takes the whole viewer off the
 * screen, island and all. Here it takes the one page, and says so.
 */
export const Boundary = ({ children }: BoundaryProps) => {
  const [tries, setTries] = useState(0);

  return (
    <Catch
      instead={
        <Note>
          This page could not be shown just now.{" "}
          <button
            className="hover:text-ink underline"
            onClick={() => {
              setTries((count) => count + 1);
            }}
            type="button"
          >
            Try again.
          </button>
        </Note>
      }
      key={tries}
    >
      {children}
    </Catch>
  );
};

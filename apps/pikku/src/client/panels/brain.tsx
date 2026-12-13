import type {
  BrainPage,
  CuriousView,
  NoteView,
  SettledView,
  WonderView,
} from "../../world/pages.ts";
import { usePage } from "../live/use-page.ts";
import { Note } from "../shell.tsx";
import { Heading, Intro, SMALL } from "./page.tsx";

interface AddedProps {
  id: string;
  title: string;
  /** What to say while there is nothing. */
  none: string;
  notes: readonly NoteView[];
}

const Added = ({ id, title, none, notes }: AddedProps) => (
  <section aria-labelledby={id} className="flex flex-col gap-1.5">
    <Heading id={id}>{title}</Heading>
    {notes.length === 0 ? (
      <p className={`${SMALL} text-ink/85`}>{none}</p>
    ) : (
      <ul className="flex flex-col gap-2">
        {notes.map((note) => (
          <li
            className={`${SMALL} text-ink`}
            key={`${note.madeOn}:${note.text}`}
          >
            {note.text}
          </li>
        ))}
      </ul>
    )}
  </section>
);

interface CuriousProps {
  curious: readonly CuriousView[];
}

/** The subjects of a list, as a run of words. */
const listed = (curious: readonly CuriousView[]): string =>
  curious.map((interest) => interest.subject).join(", ");

const Curious = ({ curious }: CuriousProps) => {
  const lasting = curious.filter((interest) => interest.lasting);
  const lately = curious.filter((interest) => !interest.lasting);

  return (
    <section aria-labelledby="curious" className="flex flex-col gap-1.5">
      <Heading id="curious">What Pikku is curious about</Heading>
      {curious.length === 0 ? (
        <p className={`${SMALL} text-ink/85`}>
          Nothing has taken Pikku&rsquo;s interest yet.
        </p>
      ) : null}
      {lasting.length > 0 ? (
        <p className={`${SMALL} text-ink`}>
          <span className="text-ink/70">Keeps coming back to: </span>
          {listed(lasting)}
        </p>
      ) : null}
      {lately.length > 0 ? (
        <p className={`${SMALL} text-ink`}>
          <span className="text-ink/70">Lately: </span>
          {listed(lately)}
        </p>
      ) : null}
    </section>
  );
};

/** How far along a question is, in a word or two. */
const STAGES: Readonly<Record<WonderView["stage"], string>> = {
  carried: "Keeps coming back",
  leaning: "So far",
  passing: "Asked once",
};

interface WondersProps {
  wonders: readonly WonderView[];
}

const Wonders = ({ wonders }: WondersProps) => (
  <section aria-labelledby="wonders" className="flex flex-col gap-1.5">
    <Heading id="wonders">What Pikku wonders about</Heading>
    {wonders.length === 0 ? (
      <p className={`${SMALL} text-ink/85`}>
        Pikku has not been left wondering about anything yet.
      </p>
    ) : (
      <ul className="flex flex-col gap-2">
        {wonders.map((wonder) => (
          <li
            className={`${SMALL} text-ink flex flex-col`}
            key={`${wonder.askedOn}:${wonder.text}`}
          >
            <span>{wonder.text}</span>
            <span className="text-ink/70">
              {STAGES[wonder.stage]}
              {wonder.view === null ? null : `: ${wonder.view}`}
            </span>
          </li>
        ))}
      </ul>
    )}
  </section>
);

interface ViewsProps {
  views: readonly SettledView[];
}

const Views = ({ views }: ViewsProps) => (
  <section aria-labelledby="views" className="flex flex-col gap-1.5">
    <Heading id="views">What Pikku has come to think</Heading>
    {views.length === 0 ? (
      <p className={`${SMALL} text-ink/85`}>
        Nothing has settled yet. A view has to stand for some days first.
      </p>
    ) : (
      <ul className="flex flex-col gap-2">
        {views.map((view) => (
          <li
            className={`${SMALL} text-ink flex flex-col`}
            key={`${view.heldSince}:${view.text}`}
          >
            <span>{view.text}</span>
            <span className="text-ink/70">It began as: {view.about}</span>
          </li>
        ))}
      </ul>
    )}
  </section>
);

interface MindProps {
  page: BrainPage;
}

const Mind = ({ page }: MindProps) => (
  <div className="flex flex-col gap-5">
    <Added
      id="traits"
      none="Pikku has not changed yet. It happens slowly, a little at a time."
      notes={page.traits}
      title="What Pikku has become"
    />
    <Added
      id="skills"
      none="Pikku has not worked anything out yet."
      notes={page.skills}
      title="What Pikku has worked out"
    />
    <Curious curious={page.curious} />
    <Wonders wonders={page.wonders} />
    <Views views={page.views} />
  </div>
);

/**
 * Who Pikku is, as far as Pikku has made it so: what Pikku has added to the
 * persona it began with. The persona itself is not shown here.
 */
export const Brain = () => {
  const loaded = usePage<BrainPage>("/api/brain");

  return (
    <>
      <Intro stamp={null}>
        Nobody wrote any of this for Pikku. Pikku added it to who it began as, a
        little at a time, from what the days were like.
      </Intro>
      {loaded.status === "loading" ? <Note>Thinking&hellip;</Note> : null}
      {loaded.status === "failed" || loaded.status === "missing" ? (
        <Note>Pikku could not be reached. Try again in a moment.</Note>
      ) : null}
      {loaded.status === "ready" ? <Mind page={loaded.data} /> : null}
    </>
  );
};

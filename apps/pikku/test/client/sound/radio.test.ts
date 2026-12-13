import { describe, expect, it } from "bun:test";

import { SECONDS, renderBed } from "../../../src/client/sound/beds.ts";
import {
  BARS,
  CHANGES,
  OCTAVE,
  RADIO_SECONDS,
  TUNE,
} from "../../../src/client/sound/radio.ts";
import type { Played } from "../../../src/client/sound/radio.ts";
import { RATE, loudness } from "../../../src/client/sound/samples.ts";

const PLAYED = renderBed("radio");

const BEATS = 4;

/** The notes of the key the tune is in, F major, counted up from C. */
const IN_KEY = new Set([0, 2, 4, 5, 7, 9, 10]);

/** How many times a second a sound crosses nothing, which goes up with pitch. */
const crossings = (samples: Float32Array): number => {
  let count = 0;

  for (let index = 1; index < samples.length; index += 1) {
    if ((samples[index] ?? 0) >= 0 !== (samples[index - 1] ?? 0) >= 0) {
      count += 1;
    }
  }

  return (count * RATE) / samples.length;
};

/** How much of one pitch there is in a stretch of a sound. */
const pitchIn = (
  samples: Float32Array,
  from: number,
  to: number,
  pitch: number
): number => {
  const turn = 2 * Math.cos((2 * Math.PI * pitch) / RATE);
  let last = 0;
  let before = 0;

  for (let index = from; index < to; index += 1) {
    const next = (samples[index] ?? 0) + turn * last - before;
    before = last;
    last = next;
  }

  return last * last + before * before - turn * last * before;
};

const pitchOf = (key: number): number => 440 * 2 ** ((key - 69) / OCTAVE);

const keyOf = (note: Played): number => note[3];

describe("the tune on the radio", () => {
  it("is sixteen bars long, and comes round on the second", () => {
    expect(BARS).toBe(16);
    expect(CHANGES).toHaveLength(BARS);
    expect(RADIO_SECONDS).toBe(40);
    expect(SECONDS.radio).toBe(RADIO_SECONDS);
  });

  it("keeps to the notes of one key", () => {
    const strays = [
      ...TUNE.map(keyOf),
      ...CHANGES.flatMap((bar) =>
        bar.flatMap((chord) => [chord.root, chord.fifth, ...chord.keys])
      ),
    ].filter((key) => !IN_KEY.has(key % OCTAVE));

    expect(strays).toStrictEqual([]);
  });

  it("starts every bar on a note of the chord under it", () => {
    const off = CHANGES.map(([chord], bar) => {
      const first = TUNE.find(
        ([inBar, beat]) => inBar === bar && beat === 0
      )?.[3];

      const notes = new Set(
        [chord.root, chord.fifth, ...chord.keys].map((key) => key % OCTAVE)
      );

      return first !== undefined && notes.has(first % OCTAVE);
    });

    expect(off).toStrictEqual(CHANGES.map(() => true));
  });

  it("plays one note at a time, each inside its bar", () => {
    const ends = TUNE.map(([bar, beat, beats]) => bar * BEATS + beat + beats);
    const starts = TUNE.map(([bar, beat]) => bar * BEATS + beat);

    const overlaps = starts.filter(
      (start, index) => index > 0 && start < (ends[index - 1] ?? 0)
    );

    const overruns = TUNE.filter(
      ([bar, beat, beats]) => beat + beats > BEATS || bar >= BARS
    );

    expect(overlaps).toStrictEqual([]);
    expect(overruns).toStrictEqual([]);
  });
});

describe("the radio, as it is heard", () => {
  it("has each note of the tune in it when that note is due", () => {
    const keys = [...new Set(TUNE.map(keyOf))];
    const beat = RADIO_SECONDS / (BARS * BEATS);

    const heard = TUNE.filter(([bar, at, beats, key]) => {
      const from = Math.round((bar * BEATS + at) * beat * RATE) + 400;
      const to = from + Math.round(Math.min(beats, 1) * beat * RATE * 0.8);

      const [loudest] = keys.toSorted(
        (one, other) =>
          pitchIn(PLAYED.left, from, to, pitchOf(other)) -
          pitchIn(PLAYED.left, from, to, pitchOf(one))
      );

      return loudest === key;
    });

    expect(heard).toHaveLength(TUNE.length);
  });

  it("never falls silent, and never swells", () => {
    const seconds: number[] = [];

    for (let start = 0; start + RATE <= PLAYED.left.length; start += RATE) {
      seconds.push(loudness(PLAYED.left.subarray(start, start + RATE)));
    }

    expect(Math.min(...seconds)).toBeGreaterThan(0.04);
    expect(Math.max(...seconds)).toBeLessThan(Math.min(...seconds) * 5);
  });

  it("is the same in both ears, as one small speaker is", () => {
    expect(PLAYED.right).toStrictEqual(PLAYED.left);
  });

  it("is low and round, as a small speaker is: well under the rain", () => {
    expect(crossings(PLAYED.left)).toBeLessThan(
      crossings(renderBed("rain").left) / 2
    );
  });
});

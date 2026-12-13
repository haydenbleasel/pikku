import { TAU } from "../scene/maths.ts";
import {
  RATE,
  band,
  between,
  fitted,
  levelled,
  rolling,
  samplesIn,
} from "./samples.ts";
import type { Random, Sound } from "./samples.ts";

/**
 * The tune on the Cafe's radio. Like the rest of the island's sounds it is
 * made here and not recorded: a short piece for a vibraphone, keys, a bass
 * and a shaker, written out note by note and then played through a small
 * speaker. It is the same every time, and comes round to its start without
 * a join.
 */

/** Beats a minute, beats in a bar, and bars before it comes round again. */
const TEMPO = 96;
const BEATS = 4;
export const BARS = 16;

const SECONDS_IN_A_MINUTE = 60;
const BEAT = SECONDS_IN_A_MINUTE / TEMPO;

/** How long the tune runs before it comes round again, in seconds. */
export const RADIO_SECONDS = BARS * BEATS * BEAT;

/** A key on a piano, counted in half steps: 69 is the A above middle C. */
export type Key = number;

const CONCERT_A = 440;
const A_KEY = 69;
export const OCTAVE = 12;

/** The pitch of a key, or of anywhere between two of them. */
export const pitchOf = (key: Key): number =>
  CONCERT_A * 2 ** ((key - A_KEY) / OCTAVE);

/** A chord: the two notes the bass has under it, and what the keys play. */
export interface Chord {
  root: Key;
  fifth: Key;
  keys: readonly Key[];
}

const F_MAJOR: Chord = { fifth: 48, keys: [57, 60, 64], root: 41 };
const D_MINOR: Chord = { fifth: 45, keys: [53, 57, 60], root: 38 };
const G_MINOR: Chord = { fifth: 38, keys: [53, 58, 62], root: 43 };
const C_SEVENTH: Chord = { fifth: 43, keys: [52, 58, 62], root: 36 };
const B_FLAT: Chord = { fifth: 41, keys: [57, 62, 65], root: 46 };
const A_MINOR: Chord = { fifth: 40, keys: [55, 60, 64], root: 45 };

/** The chord under each bar: one for the whole of it, or one for each half. */
export const CHANGES: readonly (readonly [Chord, Chord])[] = [
  [F_MAJOR, F_MAJOR],
  [D_MINOR, D_MINOR],
  [G_MINOR, G_MINOR],
  [C_SEVENTH, C_SEVENTH],
  [F_MAJOR, F_MAJOR],
  [D_MINOR, D_MINOR],
  [G_MINOR, G_MINOR],
  [C_SEVENTH, C_SEVENTH],
  [B_FLAT, B_FLAT],
  [A_MINOR, A_MINOR],
  [G_MINOR, G_MINOR],
  [C_SEVENTH, C_SEVENTH],
  [A_MINOR, A_MINOR],
  [D_MINOR, D_MINOR],
  [G_MINOR, C_SEVENTH],
  [F_MAJOR, C_SEVENTH],
];

/** One note of the tune: its bar, the beat it starts on, how long, and its key. */
export type Played = readonly [
  bar: number,
  beat: number,
  beats: number,
  key: Key,
];

/** The tune itself, which is nobody's but the island's. */
export const TUNE: readonly Played[] = [
  [0, 0, 1, 69],
  [0, 1, 1, 72],
  [0, 2, 0.5, 74],
  [0, 2.5, 0.5, 72],
  [0, 3, 1, 69],
  [1, 0, 1.5, 65],
  [1, 1.5, 0.5, 67],
  [1, 2, 2, 69],
  [2, 0, 1, 70],
  [2, 1, 1, 74],
  [2, 2, 0.5, 76],
  [2, 2.5, 0.5, 74],
  [2, 3, 1, 70],
  [3, 0, 1.5, 67],
  [3, 1.5, 0.5, 69],
  [3, 2, 1, 67],
  [3, 3, 0.5, 72],
  [3, 3.5, 0.5, 74],
  [4, 0, 1, 76],
  [4, 1, 1, 77],
  [4, 2, 0.5, 76],
  [4, 2.5, 0.5, 72],
  [4, 3, 1, 69],
  [5, 0, 1.5, 74],
  [5, 1.5, 0.5, 72],
  [5, 2, 2, 69],
  [6, 0, 1, 70],
  [6, 1, 1, 74],
  [6, 2, 0.5, 77],
  [6, 2.5, 0.5, 74],
  [6, 3, 1, 70],
  [7, 0, 1, 67],
  [7, 1, 0.5, 69],
  [7, 1.5, 0.5, 67],
  [7, 2, 1.5, 64],
  [8, 0, 1.5, 74],
  [8, 1.5, 0.5, 76],
  [8, 2, 1, 77],
  [8, 3, 1, 74],
  [9, 0, 1.5, 76],
  [9, 1.5, 0.5, 74],
  [9, 2, 2, 72],
  [10, 0, 1, 70],
  [10, 1, 1, 72],
  [10, 2, 1, 74],
  [10, 3, 1, 77],
  [11, 0, 2, 76],
  [11, 2, 0.5, 74],
  [11, 2.5, 0.5, 72],
  [11, 3, 1, 70],
  [12, 0, 1, 69],
  [12, 1, 1, 72],
  [12, 2, 1.5, 76],
  [12, 3.5, 0.5, 74],
  [13, 0, 1.5, 77],
  [13, 1.5, 0.5, 74],
  [13, 2, 2, 69],
  [14, 0, 1, 70],
  [14, 1, 1, 67],
  [14, 2, 1, 70],
  [14, 3, 0.5, 67],
  [14, 3.5, 0.5, 64],
  [15, 0, 2.5, 65],
  [15, 3.5, 0.5, 67],
];

/** One of the pitches a struck note is made of. */
interface Overtone {
  /** How many times the note's own pitch it is. */
  times: number;
  level: number;
  /** How many times sooner than the note's own pitch it dies away. */
  fades: number;
}

/** How an instrument sounds when one note of it is struck. */
interface Voice {
  overtones: readonly Overtone[];
  /** How long a note takes to come in, in seconds. */
  attack: number;
  /** How long it takes to die away to about a third, held down. */
  decay: number;
  /** How long it rings on once it is let go. */
  rings: number;
  /** How much it wavers in loudness, as a vibraphone does. */
  wavers: number;
}

const VIBES: Voice = {
  attack: 0.004,
  decay: 0.9,
  overtones: [
    { fades: 1, level: 1, times: 1 },
    { fades: 3.5, level: 0.22, times: 4 },
    { fades: 9, level: 0.06, times: 10 },
  ],
  rings: 0.5,
  wavers: 0.12,
};

const KEYS: Voice = {
  attack: 0.006,
  decay: 0.5,
  overtones: [
    { fades: 1, level: 1, times: 1 },
    { fades: 1.6, level: 0.32, times: 2 },
    { fades: 2.4, level: 0.1, times: 3 },
  ],
  rings: 0.25,
  wavers: 0,
};

const BASS: Voice = {
  attack: 0.008,
  decay: 0.45,
  overtones: [
    { fades: 1, level: 1, times: 1 },
    { fades: 1.2, level: 0.7, times: 2 },
    { fades: 1.6, level: 0.45, times: 3 },
    { fades: 2, level: 0.25, times: 4 },
  ],
  rings: 0.1,
  wavers: 0,
};

/** How many times a second a vibraphone's note wavers. */
const WAVERS_AT = 4.5;

interface Struck {
  /** When it is struck, in seconds from the start of the tune. */
  at: number;
  /** How long it is held. */
  seconds: number;
  key: Key;
  level: number;
}

/** Where a moment falls in a tune that goes round, as a place in its samples. */
const wrapped = (index: number, length: number): number =>
  ((index % length) + length) % length;

/** Strikes one note. What runs past the end comes round to the start. */
const strike = (sheet: Float32Array, voice: Voice, note: Struck): void => {
  const held = samplesIn(note.seconds);
  const ringing = samplesIn(voice.rings);
  const start = samplesIn(note.at);
  const pitch = pitchOf(note.key);

  for (let index = 0; index < held + ringing; index += 1) {
    const seconds = index / RATE;
    const coming = 1 - Math.exp(-seconds / voice.attack);
    const going = index < held ? 1 : (1 - (index - held) / ringing) ** 2;
    const waver = 1 + voice.wavers * Math.sin(TAU * WAVERS_AT * seconds);
    let sample = 0;

    for (const overtone of voice.overtones) {
      sample +=
        overtone.level *
        Math.exp((-seconds * overtone.fades) / voice.decay) *
        Math.sin(TAU * pitch * overtone.times * seconds);
    }

    const where = wrapped(start + index, sheet.length);

    sheet[where] =
      (sheet[where] ?? 0) + sample * coming * going * waver * note.level;
  }
};

/** Nobody plays quite on the beat, or quite as hard each time. */
const TIMING_STRAYS = 0.004;
const LEVEL_STRAYS = 0.1;

const played = (note: Struck, random: Random): Struck => ({
  ...note,
  at: note.at + (random() * 2 - 1) * TIMING_STRAYS,
  level: note.level * (1 + (random() * 2 - 1) * LEVEL_STRAYS),
});

const barAt = (bar: number, beat = 0): number => (bar * BEATS + beat) * BEAT;

/** How loud each part is struck, before they are put together. */
const TUNE_LEVEL = 0.5;
const KEYS_LEVEL = 0.15;
const BASS_LEVEL = 0.42;
const SHAKER_LEVEL = 0.07;

/** A note of the tune is let go a little before the next. */
const HELD = 0.92;

const tune = (length: number, random: Random): Float32Array => {
  const sheet = new Float32Array(length);

  for (const [bar, beat, beats, key] of TUNE) {
    strike(
      sheet,
      VIBES,
      played(
        {
          at: barAt(bar, beat),
          key,
          level: TUNE_LEVEL,
          seconds: beats * BEAT * HELD,
        },
        random
      )
    );
  }

  return sheet;
};

/** The beats in a bar the keys come in on, and how long each chord is held. */
const COMPING: readonly number[] = [0, 1.5, 3];
const CHORD_BEATS = 0.9;

/** Each note of a chord is struck a moment after the one below it. */
const ROLLED = 0.009;

const keys = (length: number, random: Random): Float32Array => {
  const sheet = new Float32Array(length);

  for (const [bar, [first, second]] of CHANGES.entries()) {
    for (const beat of COMPING) {
      const chord = beat < BEATS / 2 ? first : second;

      for (const [index, key] of chord.keys.entries()) {
        strike(
          sheet,
          KEYS,
          played(
            {
              at: barAt(bar, beat) + index * ROLLED,
              key,
              level: KEYS_LEVEL,
              seconds: CHORD_BEATS * BEAT,
            },
            random
          )
        );
      }
    }
  }

  return sheet;
};

/** What the bass plays in a bar: the beat, how long, and which note of which half. */
const BASS_LINE: readonly (readonly [
  beat: number,
  beats: number,
  half: 0 | 1,
  note: "root" | "fifth",
])[] = [
  [0, 1.5, 0, "root"],
  [1.5, 0.5, 0, "fifth"],
  [2, 1.5, 1, "fifth"],
  [3.5, 0.5, 1, "root"],
];

const bass = (length: number, random: Random): Float32Array => {
  const sheet = new Float32Array(length);

  for (const [bar, halves] of CHANGES.entries()) {
    const [first, second] = halves;

    // Under a bar of two chords the bass keeps to the root of each.
    const split = first !== second;

    for (const [beat, beats, half, note] of BASS_LINE) {
      const chord = halves[half];

      strike(
        sheet,
        BASS,
        played(
          {
            at: barAt(bar, beat),
            key: split ? chord.root : chord[note],
            level: BASS_LEVEL,
            seconds: beats * BEAT * HELD,
          },
          random
        )
      );
    }
  }

  return sheet;
};

/** A shake is over in this long, and comes in and dies away this fast. */
const SHAKE = 0.09;
const SHAKE_IN = 0.004;
const SHAKE_FADES = 0.028;

/** The shakes off the beat are the louder ones. */
const ON_THE_BEAT = 0.55;

const shaker = (length: number, random: Random): Float32Array => {
  const hissing = band(length, 2200, 5200, random);
  const sheet = new Float32Array(length);
  const shakes = BARS * BEATS * 2;

  for (let shake = 0; shake < shakes; shake += 1) {
    const start = samplesIn((shake * BEAT) / 2);
    const level = shake % 2 === 0 ? ON_THE_BEAT : 1;

    for (let index = 0; index < samplesIn(SHAKE); index += 1) {
      const seconds = index / RATE;
      const where = wrapped(start + index, length);

      sheet[where] =
        (hissing[where] ?? 0) *
        (1 - Math.exp(-seconds / SHAKE_IN)) *
        Math.exp(-seconds / SHAKE_FADES) *
        level *
        SHAKER_LEVEL;
    }
  }

  return sheet;
};

/** A small speaker lets little through below the first pitch or above the second. */
const SPEAKER_FROM = 330;
const SPEAKER_TO = 3100;

/** How much of the end is played first, so the speaker is already going. */
const LEAD_IN = 0.5;

/** The same sound as a small speaker would play it, still going round. */
const throughSpeaker = (samples: Float32Array): Float32Array => {
  const lead = samplesIn(LEAD_IN);
  const long = new Float32Array(samples.length + lead);
  long.set(samples.subarray(samples.length - lead), 0);
  long.set(samples, lead);

  return between(long, SPEAKER_FROM, SPEAKER_TO).slice(lead);
};

/** How hard the speaker is driven: its loudest moments are rounded off. */
const DRIVEN_AT = 0.22;
const DRIVE = 1.4;

/** How much hiss there is under the music, and how far the station drifts. */
const HISS = 0.012;
const DRIFTS = 0.1;

/** How loud the whole is, to sit with the island's other sounds. */
const LEVEL = 0.14;

/** Works the radio's tune out, the same way every time. */
export const radio = (random: Random): Sound => {
  const length = samplesIn(RADIO_SECONDS);
  const parts = [tune, keys, bass, shaker].map((part) => part(length, random));
  const together = new Float32Array(length);

  for (const part of parts) {
    for (const [index, sample] of part.entries()) {
      together[index] = (together[index] ?? 0) + sample;
    }
  }

  const spoken = levelled(throughSpeaker(together), DRIVEN_AT);
  const hiss = band(length, 400, 3000, random);
  const drift = rolling(length, [1, 3], random);

  const out = spoken.map(
    (sample, index) =>
      Math.tanh(sample * DRIVE) * (1 - DRIFTS * (drift[index] ?? 0)) +
      (hiss[index] ?? 0) * HISS
  );

  // One small speaker: both ears hear the same.
  return fitted(levelled(out, LEVEL), levelled(out, LEVEL));
};

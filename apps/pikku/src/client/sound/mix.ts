/**
 * The island's sounds, and how loud each is at one moment: from 0, which is
 * not there at all, to 1, which is as loud as that sound ever gets.
 */

export const BEDS = [
  "surf",
  "leaves",
  "rain",
  "crickets",
  "frogs",
  "birds",
  "radio",
  "munching",
  "phone",
  "computer",
] as const;

export type Bed = (typeof BEDS)[number];

export type Mix = Readonly<Record<Bed, number>>;

export const SILENCE: Mix = {
  birds: 0,
  computer: 0,
  crickets: 0,
  frogs: 0,
  leaves: 0,
  munching: 0,
  phone: 0,
  radio: 0,
  rain: 0,
  surf: 0,
};

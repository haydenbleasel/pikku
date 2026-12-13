/**
 * A real PNG, 16 by 12 pixels, as a drawing program would save it: with a
 * note of the program that made it and of when, which a picture that is
 * shown should not keep.
 */
const BASE64 = [
  "iVBORw0KGgoAAAANSUhEUgAAABAAAAAMCAIAAADkharWAAAAGnRFWHRTb2Z0d2FyZQBTaGVk",
  "IFBhaW50Ym94IDEuMOWAc/IAAAAHdElNRQfqDAMXMgBYVzEvAAABVklEQVR42hXRIREFIRhF",
  "YSIgCIBEbgAEEf4ICAKsRG4ABBFOBAQBkEgCIIiwEd6+67+ZO3OUUmiFVVyKoBBFVNyKR1EV",
  "KJpiKJbiKF6FUgZtsIbLEAxiiIbb8BiqAUMzDMMyHMNrPuDQDuu4HMEhjui4HY+jOnA0x3As",
  "x3G87gMe7bGeyxM84ome2/N4qgdP8wzP8hzP6z8gaMEKlxAEEaJwC49QBYQmDGEJR3jlAwmd",
  "sIkrERKSiIk78SRqgkRLjMRKnMSbPpDRGZu5MiEjmZi5M0+mZsi0zMiszMm8+QMFXbCFqxAK",
  "UoiFu/AUaoFCK4zCKpzCWz4AGixcEP6fiXDDA5X/GgxYcOD9wqiO7tjO1Qkd6cTO3Xk6tUOn",
  "dUZndU7n7R+Y6ImdXJMwkUmc3JNnUidM2mRM1uRM3vmBjd7YzbUJG9nEzb15NnXDpm3GZm3O",
  "5t38AK0CJJAfjLb6AAAAAElFTkSuQmCC",
].join("");

export const tinyPng = (): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(BASE64), (letter) => letter.codePointAt(0) ?? 0);

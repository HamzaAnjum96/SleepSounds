// Rectangles are percentages of the painting, before CSS object-fit crops it.
// Keep the accents near the subjects. The rest of the canvas stays untouched.
type Area = [left: number, top: number, width: number, height: number];
type Light = 'beacon' | 'haze' | 'swell' | 'surf' | 'ribbon' | 'reflection'
  | 'lamp' | 'flame' | 'firelight' | 'foam' | 'shaft' | 'steam' | 'glimmer';
type Patch = [light: Light, area: Area, delay?: number];

export interface Lighting {
  wide: Patch[];
  // Most phone paintings are full-height crops of a 1536px wide canvas.
  // Keep the crop origin here, so their highlights use the same coordinates.
  cropLeft?: number;
  phone?: Patch[];
  bedsideLeft?: number;
}

export const lighting: Partial<Record<string, Lighting>> = {
  'builtin-ocean-night': {
    wide: [
      ['beacon', [68, 10, 17, 21]], ['haze', [46, 15, 32, 21], .32],
      ['swell', [1, 66, 39, 13]], ['surf', [38, 57, 39, 21], 1.35],
    ],
    phone: [
      ['beacon', [57, 20, 22, 12]], ['haze', [28, 21, 42, 14], .32],
      ['swell', [0, 44, 39, 9]], ['surf', [31, 43, 42, 10], 1.35],
    ],
  },
  'alt-ocean-night': {
    wide: [
      ['beacon', [73, 15, 12, 15]], ['haze', [58, 17, 24, 12], .32],
      ['swell', [18, 60, 41, 13]], ['surf', [55, 65, 34, 20], 1.35],
    ],
    phone: [
      ['beacon', [57, 14, 22, 14]], ['haze', [22, 16, 46, 13], .32],
      ['swell', [0, 42, 40, 10]], ['surf', [31, 41, 45, 11], 1.35],
    ],
  },
  'builtin-moonlit-lake': {
    cropLeft: 599, bedsideLeft: 498,
    wide: [
      ['ribbon', [38, 16, 28, 20]], ['ribbon', [54, 5, 25, 23], 1.85],
      ['ribbon', [69, 0, 30, 22], 3.9], ['reflection', [46, 63, 34, 20], 2.9],
    ],
  },
  'alt-northern-lights': {
    cropLeft: 544,
    wide: [
      ['ribbon', [4, 0, 27, 28]], ['ribbon', [19, 10, 30, 23], 1.7],
      ['ribbon', [31, 20, 25, 21], 3.5], ['reflection', [27, 63, 41, 20], 3.8],
    ],
  },
  'builtin-deep-rest': {
    cropLeft: 593,
    wide: [
      ['ribbon', [29, 24, 29, 22]], ['ribbon', [44, 5, 25, 30], 2.1],
      ['ribbon', [74, 3, 26, 27], 4.2],
    ],
  },
  'builtin-fireside': {
    cropLeft: 567,
    wide: [
      ['flame', [61, 35, 18, 24]], ['flame', [64, 23, 13, 19], -.87],
      ['firelight', [55, 54, 31, 21], -.17], ['firelight', [78, 47, 20, 18], -.34],
    ],
  },
  'builtin-night-train': {
    cropLeft: 604,
    wide: [
      ['lamp', [52, 32, 13, 16]], ['steam', [55, 21, 14, 14]],
      ['steam', [61, 15, 18, 14], 1.21],
    ],
  },
  'builtin-hidden-falls': {
    cropLeft: 590,
    wide: [
      ['foam', [64, 21, 14, 23]], ['foam', [55, 38, 18, 18], .82],
      ['reflection', [53, 57, 26, 18], 1.6],
    ],
  },
  'builtin-underwater': {
    cropLeft: 592,
    wide: [
      ['shaft', [42, 10, 21, 35]], ['shaft', [54, 6, 23, 40], 1.6],
      ['shaft', [65, 2, 21, 29], 3.4], ['glimmer', [47, 45, 31, 13], 1.9],
    ],
  },
  'builtin-rainfall': {
    cropLeft: 572,
    wide: [['lamp', [64, 35, 11, 13]], ['reflection', [63, 63, 23, 18], .95]],
  },
  'alt-rainfall': {
    cropLeft: 609,
    wide: [['lamp', [72, 38, 15, 13]], ['reflection', [72, 62, 21, 13], .95]],
  },
  'builtin-snowfall': {
    cropLeft: 568,
    wide: [['lamp', [67, 26, 22, 14]], ['reflection', [55, 64, 22, 17], 1.6]],
  },
  'alt-snowfall': {
    cropLeft: 625,
    wide: [['lamp', [69, 35, 28, 17]], ['reflection', [65, 66, 24, 16], 1.6]],
  },
  'cover-lagoon': {
    cropLeft: 594,
    wide: [['glimmer', [38, 52, 32, 14]], ['reflection', [55, 57, 34, 17], 1.4]],
  },
  'cover-library': {
    cropLeft: 563,
    wide: [['lamp', [59, 18, 29, 17]], ['lamp', [48, 42, 26, 13], .1]],
  },
  'cover-watermill': {
    cropLeft: 553,
    wide: [
      ['foam', [47, 39, 11, 15]], ['foam', [39, 52, 18, 11], .84],
      ['reflection', [54, 61, 22, 19], 1.7],
    ],
  },
  'cover-ice': {
    cropLeft: 639,
    wide: [['shaft', [44, 2, 26, 28]], ['glimmer', [55, 59, 32, 14], 1.45]],
  },
  'cover-courtyard': {
    cropLeft: 669,
    wide: [['lamp', [65, 13, 13, 21]], ['reflection', [64, 63, 18, 26], 1.1]],
  },
};

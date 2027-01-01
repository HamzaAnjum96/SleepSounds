// Rectangles are percentages of the painting, before CSS object-fit crops it.
// Keep the accents near the subjects. The rest of the canvas stays untouched.
type Area = [left: number, top: number, width: number, height: number];
type Light = 'beacon' | 'haze' | 'swell' | 'surf' | 'ribbon' | 'reflection'
  | 'lamp' | 'flame' | 'firelight' | 'foam' | 'shaft' | 'steam' | 'glimmer';
type Patch = [light: Light, area: Area, delay?: number];

// Point lights and meteor paths are in pixels on the original 1536 × 1024
// paintings. Keep them clear of silhouettes on the full canvas. Each phone
// crop then reveals just its own portion of the same sky.
type Point = [x: number, y: number];
export interface Lighting {
  wide?: Patch[];
  stars?: Point[];
  motes?: Point[];
  trail?: string;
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
    cropLeft: 533,
    wide: [
      ['beacon', [65, 23, 11, 15]], ['haze', [55, 27, 17, 10], .32],
      ['swell', [32, 61, 32, 14]], ['surf', [64, 52, 26, 11], 1.35],
    ],
  },
  'builtin-moonlit-lake': {
    cropLeft: 599, bedsideLeft: 498,
    stars: [
      [128, 159], [206, 285], [467, 93], [557, 141], [717, 89], [799, 59],
      [864, 121], [956, 40], [1113, 55], [1065, 251], [1224, 239], [1329, 217],
    ],
    trail: 'M1060 28 Q854 54 648 158',
    wide: [
      ['ribbon', [38, 16, 28, 20]], ['ribbon', [54, 5, 25, 23], 1.85],
      ['ribbon', [69, 0, 30, 22], 3.9], ['reflection', [46, 63, 34, 20], 2.9],
    ],
  },
  'alt-northern-lights': {
    cropLeft: 544,
    stars: [
      [117, 184], [351, 361], [549, 98], [650, 47], [821, 198],
      [874, 74], [1017, 136], [1072, 109], [1158, 60], [997, 222],
    ],
    trail: 'M1179 43 Q948 64 742 169',
    wide: [
      ['ribbon', [4, 0, 27, 28]], ['ribbon', [19, 10, 30, 23], 1.7],
      ['ribbon', [31, 20, 25, 21], 3.5], ['reflection', [27, 63, 41, 20], 3.8],
    ],
  },
  // Each Starfall trail follows the streak already in the painting.
  'builtin-starfall': {
    cropLeft: 564,
    stars: [
      [234, 118], [364, 188], [493, 263], [603, 152], [758, 229], [779, 164],
      [863, 168], [926, 242], [944, 80], [1109, 52], [1220, 142], [1399, 157],
    ],
    trail: 'M1145 104 Q1050 137 955 190',
  },
  'alt-starfall': {
    cropLeft: 629,
    stars: [
      [132, 121], [283, 185], [461, 98], [659, 134], [781, 153],
      [842, 64], [988, 113], [975, 248], [1104, 52], [1212, 95],
    ],
    trail: 'M1140 142 C1001 180.8 893 223.1 815 266',
  },
  'builtin-desert-moon': {
    cropLeft: 607,
    stars: [
      [133, 218], [338, 100], [497, 276], [630, 206], [780, 108],
      [884, 162], [973, 57], [1093, 129], [1212, 194], [1330, 145], [1436, 80],
    ],
  },
  'cover-windmill': {
    cropLeft: 632,
    stars: [
      [172, 77], [329, 110], [517, 81], [636, 169], [729, 226],
      [795, 104], [944, 64], [940, 160], [1057, 95], [1110, 42],
    ],
  },
  'builtin-deep-rest': {
    cropLeft: 593,
    stars: [
      [133, 197], [208, 293], [361, 91], [480, 238], [541, 129], [613, 162],
      [696, 195], [723, 42], [729, 100], [816, 22], [995, 86], [1070, 51],
    ],
    wide: [
      ['ribbon', [29, 24, 29, 22]], ['ribbon', [44, 5, 25, 30], 2.1],
      ['ribbon', [74, 3, 26, 27], 4.2],
    ],
  },
  // Warm motes drift in the openings between trees, beside the porch
  // chime, above the garden path and through the gaps between the arches.
  'builtin-windy-forest': {
    cropLeft: 630,
    motes: [
      [357, 506], [490, 412], [578, 486], [638, 359], [738, 397],
      [1060, 374], [1101, 439], [1158, 330], [1175, 392], [1125, 484],
    ],
  },
  'builtin-evening-porch': {
    cropLeft: 579,
    motes: [
      [411, 433], [583, 351], [713, 467], [795, 344], [875, 418],
      [928, 281], [1201, 274], [1262, 411], [1154, 463],
    ],
  },
  'cover-greenhouse': {
    cropLeft: 665,
    motes: [
      [445, 539], [621, 486], [754, 548], [892, 678], [988, 721],
      [1068, 676], [1160, 752], [1210, 693], [1311, 672],
    ],
  },
  'cover-viaduct': {
    cropLeft: 632,
    motes: [
      [413, 486], [542, 397], [900, 417], [925, 486], [1083, 522],
      [1078, 428], [1068, 633], [1215, 493], [1132, 691],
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
    cropLeft: 533,
    wide: [
      ['lamp', [54, 30, 14, 13]], ['steam', [60, 15, 13, 15]],
      ['steam', [68, 8, 22, 18], 1.21],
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
    cropLeft: 564,
    wide: [['lamp', [53, 34, 9.5, 13]], ['reflection', [51, 63, 25, 21], .95]],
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
    cropLeft: 564,
    wide: [['lamp', [54, 27, 24, 14]], ['lamp', [45, 48, 31, 16], .1]],
  },
  'cover-watermill': {
    cropLeft: 533,
    wide: [
      ['foam', [48, 39, 8, 23]], ['foam', [41, 58, 18, 12], .84],
      ['reflection', [47, 67, 23, 16], 1.7],
    ],
  },
  'cover-ice': {
    cropLeft: 639,
    wide: [['shaft', [44, 2, 26, 28]], ['glimmer', [55, 59, 32, 14], 1.45]],
  },
  'cover-courtyard': {
    cropLeft: 548,
    wide: [['lamp', [66, 17, 14, 23]], ['reflection', [58, 63, 22, 9], 1.1]],
  },
};

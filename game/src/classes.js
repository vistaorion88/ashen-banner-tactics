// Ashen Banner Tactics — unit classes, terrain and the three campaign maps.
// Everything here is data: battle-state.js turns it into a living battle.

export const GRID_W = 12;
export const GRID_H = 9;

export const TERRAIN = {
  '.': { name: 'Ember plain', moveCost: 1, defence: 0, avoid: 0, blurb: 'Open ground. No cover.' },
  F: { name: 'Cinderwood', moveCost: 2, defence: 2, avoid: 20, blurb: '+2 DEF, +20 avoid. Slow to cross.' },
  H: { name: 'Ashen hill', moveCost: 2, defence: 1, avoid: 10, blurb: '+1 DEF, +10 avoid. Archers reach +1.' },
  R: { name: 'Broken ruins', moveCost: 2, defence: 2, avoid: 15, blurb: '+2 DEF, +15 avoid among the stones.' },
  W: { name: 'Cold river', moveCost: 99, defence: 0, avoid: 0, blurb: 'Impassable. Cross at the bridge.' },
  B: { name: 'Stone bridge', moveCost: 1, defence: 0, avoid: 0, blurb: 'The only dry crossing.' },
  S: { name: 'Banner shrine', moveCost: 1, defence: 1, avoid: 10, blurb: '+1 DEF, +10 avoid. Heals 4 HP a turn.' },
};

// hp / move / atk / def / hit are the visible numbers; range is [min, max]
// in Manhattan tiles. `ability` is the rule that makes the class combine
// with the others — the forecast panel always shows it working.
export const CLASSES = {
  knight: {
    title: 'Banner Knight', hp: 30, move: 4, atk: 11, def: 6, hit: 88, range: [1, 1],
    weapon: 'Oathblade', ability: 'Guard: adjacent allies gain +2 DEF.',
    cloak: '#3e6fb4', trim: '#d9b45c', skin: '#e8b98d',
  },
  spear: {
    title: 'Pike Warden', hp: 26, move: 5, atk: 10, def: 4, hit: 90, range: [1, 1],
    weapon: 'Ash pike', ability: 'Brace: +4 ATK against swift foes (MOVE 6+).',
    cloak: '#4d8a5f', trim: '#e6d7a8', skin: '#c98a5e',
  },
  archer: {
    title: 'Hill Archer', hp: 21, move: 5, atk: 10, def: 2, hit: 92, range: [2, 3],
    weapon: 'Yew longbow', ability: 'High ground: on a hill, range +1 and +10 HIT.',
    cloak: '#7a5aa0', trim: '#f0c75e', skin: '#e8b98d',
  },
  mage: {
    title: 'Ember Mage', hp: 20, move: 4, atk: 12, def: 1, hit: 86, range: [1, 2],
    weapon: 'Cinder staff', ability: 'Splash: foes beside the target take 3 damage.',
    cloak: '#b44a3e', trim: '#ffd27a', skin: '#a9714b',
  },
  cleric: {
    title: 'Dawn Cleric', hp: 22, move: 5, atk: 7, def: 3, hit: 90, range: [1, 2],
    weapon: 'Dawn mace', ability: 'Mend: heal an ally for 11 HP instead of attacking.',
    cloak: '#e3ddc8', trim: '#c9a227', skin: '#8a5a3b', heals: 11,
  },
  scout: {
    title: 'Ash Scout', hp: 23, move: 7, atk: 9, def: 3, hit: 94, range: [1, 1],
    weapon: 'Twin knives', ability: 'Mark: hits mark the foe; allies gain +15 HIT on it.',
    cloak: '#2e8b8b', trim: '#bfe8dd', skin: '#c98a5e',
  },
  raider: {
    title: 'Cinder Raider', hp: 26, move: 5, atk: 10, def: 3, hit: 86, range: [1, 1],
    weapon: 'Notched axe', ability: 'No guard, no mercy.',
    cloak: '#6e3b2e', trim: '#c96f4a', skin: '#b07a52',
  },
  brute: {
    title: 'Hulk Brute', hp: 36, move: 4, atk: 13, def: 5, hit: 80, range: [1, 1],
    weapon: 'Gate maul', ability: 'Cleave: foes beside the target take 2 damage.',
    cloak: '#54443a', trim: '#a33b2e', skin: '#9a6a48', splash: 2,
  },
  bowman: {
    title: 'Ash Bowman', hp: 20, move: 5, atk: 9, def: 2, hit: 90, range: [2, 3],
    weapon: 'Short bow', ability: 'High ground: on a hill, range +1 and +10 HIT.',
    cloak: '#5d5340', trim: '#d8c690', skin: '#b07a52',
  },
  hexer: {
    title: 'Hexer', hp: 19, move: 4, atk: 11, def: 1, hit: 84, range: [1, 2],
    weapon: 'Bone wand', ability: 'Splash: foes beside the target take 3 damage.',
    cloak: '#40355e', trim: '#9d8bd0', skin: '#c9a181', splash: 3,
  },
  shaman: {
    title: 'War Shaman', hp: 21, move: 5, atk: 7, def: 2, hit: 88, range: [1, 2],
    weapon: 'Rattle staff', ability: 'Mend: heal an ally for 10 HP instead of attacking.',
    cloak: '#6b5a2e', trim: '#e0c060', skin: '#8a5a3b', heals: 10,
  },
  wolf: {
    title: 'Ember Wolf', hp: 20, move: 7, atk: 10, def: 2, hit: 92, range: [1, 1],
    weapon: 'Fangs', ability: 'Swift: MOVE 7 — pikes brace against it.',
    cloak: '#7a4a35', trim: '#e08a4a', skin: '#7a4a35',
  },
  captain: {
    title: 'Captain Vex', hp: 34, move: 5, atk: 13, def: 6, hit: 90, range: [1, 1],
    weapon: 'Widowmaker', ability: 'Guard: adjacent allies gain +2 DEF. Fell him to win.',
    cloak: '#2b2b33', trim: '#d64545', skin: '#c98a5e', boss: true,
  },
};

const PARTY = [
  ['knight', 'Maren'], ['spear', 'Tomas'], ['archer', 'Wren'],
  ['mage', 'Sable'], ['cleric', 'Odile'], ['scout', 'Fenn'],
];

export const MAPS = [
  {
    name: 'Map 1 · Ember Ford',
    objective: 'Rout the raiders. Cross the bridge or hold the wood.',
    turnLimit: 12,
    rows: [
      '..FF...W..F.',
      '.F....W...H.',
      '...HH.W.F...',
      '..F...B....F',
      '.R....W..RR.',
      '....F.W...F.',
      '.HH...W..H..',
      '...F..W.F...',
      '..F...W...F.',
    ],
    partyAt: [[1, 3], [1, 5], [0, 4], [0, 6], [0, 2], [2, 4]],
    foes: [
      ['raider', 'Raider', 9, 3], ['raider', 'Raider', 10, 5],
      ['bowman', 'Bowman', 11, 4], ['wolf', 'Wolf', 8, 6],
      ['raider', 'Raider', 10, 2], ['hexer', 'Hexer', 11, 6],
      ['wolf', 'Wolf', 8, 1],
    ],
  },
  {
    name: 'Map 2 · The Broken Chapel',
    objective: 'Rout the war-band among the ruins. The shrine heals.',
    turnLimit: 12,
    rows: [
      '.RR..FF..RR.',
      '.R....S...R.',
      '...FF...FF..',
      'H...RRRR...H',
      '..F.R..R.F..',
      '....R..R....',
      '.FF......FF.',
      '...HH..HH...',
      '..F......F..',
    ],
    partyAt: [[1, 7], [2, 8], [0, 6], [1, 8], [0, 8], [3, 7]],
    foes: [
      ['brute', 'Brute', 8, 3], ['raider', 'Raider', 9, 5],
      ['bowman', 'Bowman', 10, 2], ['hexer', 'Hexer', 9, 1],
      ['shaman', 'Shaman', 11, 3], ['wolf', 'Wolf', 7, 6],
      ['raider', 'Raider', 10, 6],
    ],
  },
  {
    name: 'Map 3 · Gate of Ashes',
    objective: 'Fell Captain Vex at the gate. His guard stands with him.',
    turnLimit: 14,
    rows: [
      'FF...RR...FF',
      '.F..R..R..F.',
      '...H....H...',
      '.RR..FF..RR.',
      '....F..F....',
      'H...WBBW...H',
      '..F.W..W.F..',
      '.F..W..W..F.',
      '....W..W....',
    ],
    partyAt: [[4, 8], [7, 8], [3, 7], [8, 7], [5, 8], [6, 8]],
    foes: [
      ['captain', 'Vex', 6, 1], ['brute', 'Brute', 5, 2],
      ['raider', 'Raider', 7, 2], ['bowman', 'Bowman', 3, 2],
      ['hexer', 'Hexer', 8, 2], ['shaman', 'Shaman', 6, 0],
      ['wolf', 'Wolf', 2, 4],
    ],
  },
];

export function partyRoster() {
  return PARTY.map(([kind, name]) => ({ kind, name }));
}

export const DIFFICULTIES = [
  { id: 'story', label: 'Story', foeHp: -4, foeAtk: -1, blurb: 'A gentler war-band.' },
  { id: 'standard', label: 'Standard', foeHp: 0, foeAtk: 0, blurb: 'The intended fight.' },
  { id: 'hard', label: 'Hard', foeHp: 4, foeAtk: 1, blurb: 'Vex brought veterans.' },
];

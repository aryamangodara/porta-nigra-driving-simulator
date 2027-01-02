// The player's own car: its colours and what may stand on its number plate. No Three.js in here.

/** id: as it is saved, name: in English, hex: the paint */
export const COLOURS = [
  { id: 'red', name: 'Red', hex: '#8a0810' },
  { id: 'black', name: 'Black', hex: '#08090b' },
  { id: 'white', name: 'White', hex: '#d3d4d1' },
  { id: 'silver', name: 'Silver', hex: '#858b90' },
  { id: 'green', name: 'Racing green', hex: '#06301b' },
  { id: 'blue', name: 'Deep blue', hex: '#081f52' },
  { id: 'sand', name: 'Sand', hex: '#97815a' },
  { id: 'amber', name: 'Amber', hex: '#b85c05' },
];
export const paintOf = (id) => (COLOURS.find((c) => c.id === id) ?? COLOURS[0]).hex;

/** The plate of the first version: the only one with zeros in front. */
export const STANDARD = 'TR AG 007';
// combinations that German registration offices do not give out either
const LETTERS = ['HJ', 'KZ', 'NS', 'SA', 'SS'],
  NUMBERS = ['18', '28', '88', '1888'];

/** What was typed after "TR" → { plate } as it is painted, or { wrong: 'form' | 'refused' }. */
export function readPlate(typed) {
  const text = String(typed ?? '')
      .toUpperCase()
      .replace(/[\s\-–.·]+/g, ' ')
      .trim(),
    [, letters, number] = /^(?:TR )?([A-Z]{1,2}) ?([0-9]{1,4})$/.exec(text) ?? [];
  if (!letters) return { wrong: 'form' };
  const plate = `TR ${letters} ${number}`;
  if (plate === STANDARD) return { plate };
  if (LETTERS.includes(letters) || NUMBERS.includes(`${+number}`)) return { wrong: 'refused' };
  return number[0] === '0' ? { wrong: 'form' } : { plate };
}
/** Is this a plate exactly as readPlate() gives it? For what was saved. */
export const isPlate = (text) => typeof text === 'string' && readPlate(text).plate === text;

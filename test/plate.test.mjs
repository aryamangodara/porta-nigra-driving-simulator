import test from 'node:test';
import assert from 'node:assert/strict';
import { COLOURS, isPlate, paintOf, readPlate, STANDARD } from '../src/plate.js';
import { LANGS } from '../src/lang.js';
import { Settings } from '../src/settings.js';

const store = (all = {}) => ({
  all,
  getItem: (k) => all[k] ?? null,
  setItem: (k, v) => (all[k] = v),
  removeItem: (k) => delete all[k],
});

test('plate: one or two letters and up to four digits, however they are typed', () => {
  for (const [typed, plate] of [
    ['A 1', 'TR A 1'],
    ['ag7', 'TR AG 7'],
    ['  mx   1234 ', 'TR MX 1234'],
    ['tr-mx 12', 'TR MX 12'],
    ['TR MX 12', 'TR MX 12'],
    ['TR 7', 'TR TR 7'],
    ['ag 007', STANDARD],
  ])
    assert.deepEqual(readPlate(typed), { plate }, typed);
});
test('plate: everything else does not fit', () => {
  for (const typed of [
    '',
    'A',
    '12',
    'ABC 1',
    'A 12345',
    'A 0',
    'A 01',
    'AB 007',
    'Ä 1',
    'A 1 2',
    '<b> 1',
    'A 1E',
    null,
  ])
    assert.deepEqual(readPlate(typed), { wrong: 'form' }, String(typed));
});
test('plate: combinations with a Nazi meaning are refused, zeros in front do not help', () => {
  for (const l of ['HJ', 'KZ', 'NS', 'SA', 'SS']) assert.deepEqual(readPlate(`${l} 5`), { wrong: 'refused' }, l);
  for (const n of ['18', '28', '88', '1888', '018', '0088'])
    assert.deepEqual(readPlate(`ab ${n}`), { wrong: 'refused' }, n);
  assert.deepEqual(readPlate('AB 187'), { plate: 'TR AB 187' });
});
test('car: eight colours, each with its own name in every language', () => {
  assert.equal(COLOURS.length, 8);
  for (const key of ['id', 'name', 'hex']) assert.equal(new Set(COLOURS.map((c) => c[key])).size, 8);
  for (const [lang, [, texts]] of Object.entries(LANGS))
    assert.equal(new Set(COLOURS.map((c) => (lang === 'en' ? c.name : texts[c.name]))).size, 8, lang);
  assert.equal(paintOf('nonsense'), COLOURS[0].hex);
});
test('car: colour and plate are saved, checked and not reset with the settings', () => {
  const s = store(),
    a = new Settings({}, s);
  assert.equal(a.get('plate'), STANDARD);
  a.set('paint', 'blue');
  a.set('plate', 'TR MX 12');
  a.set('plate', 'TR SS 1');
  a.set('plate', 'mx 13'); // only as it is painted
  a.set('volume', 0.5);
  a.reset();
  const b = new Settings({}, s);
  assert.deepEqual([b.get('paint'), b.get('plate'), b.get('volume')], ['blue', 'TR MX 12', 1]);
  for (const plate of ['TR HJ 1', '<img>', 7, null, ['TR A 1']]) {
    const c = new Settings({}, store({ settings: JSON.stringify({ v: 1, plate, paint: 'pink' }) }));
    assert.deepEqual([c.get('plate'), c.get('paint')], [STANDARD, 'red']);
  }
  assert.ok(isPlate(STANDARD) && !isPlate('TR ag 7'));
});

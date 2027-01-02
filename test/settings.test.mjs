import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { gripOn, sanitize, Settings, SKY_WEATHERS, spec } from '../src/settings.js';

const store = (all = {}) => ({
  all,
  getItem: (k) => all[k] ?? null,
  setItem: (k, v) => (all[k] = v),
  removeItem: (k) => delete all[k],
});

test('settings: unknown names, wrong types and values out of range fall back to the default', () => {
  const plain = sanitize(null);
  for (const bad of [
    { volume: 2 },
    { volume: -0.1 },
    { volume: NaN },
    { volume: '1' },
    { camera: 4 },
    { camera: '1' },
    { blur: 'no' },
    { weather: 'toString' },
    { nonsense: 1 },
    [],
    'text',
    7,
  ])
    assert.deepEqual(sanitize(bad), plain, JSON.stringify(bad));
  assert.equal(sanitize({ volume: 0.3, weather: 'fog' }).volume, 0.3);
});
test('settings: only differences are saved, and they come back', () => {
  const s = store(),
    a = new Settings({}, s);
  a.set('volume', 0.5);
  a.set('sky', 'night');
  a.set('camera', 9); // not allowed
  assert.deepEqual(JSON.parse(s.all.settings), { v: 1, volume: 0.5, sky: 'night' });
  assert.equal(new Settings({}, s).get('sky'), 'night');
  a.set('volume', 1);
  assert.deepEqual(JSON.parse(s.all.settings), { v: 1, sky: 'night' });
  a.reset();
  assert.deepEqual(JSON.parse(s.all.settings), { v: 1 });
});
test('settings: the former choice of controls is taken over once', () => {
  const s = store({ controls: 'manual' });
  assert.equal(new Settings({ low: true }, s).get('controls'), 'manual');
  assert.deepEqual(s.all, { settings: '{"v":1,"controls":"manual"}' });
  assert.equal(new Settings({ low: true }, s).get('controls'), 'manual');
  assert.equal(new Settings({}, store({ controls: '<b>' })).get('controls'), 'easy');
});
test('settings: less movement changes the default, not a choice already made', () => {
  assert.equal(new Settings({ calm: true }, store()).get('blur'), false);
  assert.equal(new Settings({ calm: false }, store()).get('blur'), true);
  const s = store(),
    a = new Settings({ calm: true }, s);
  a.set('blur', true);
  assert.equal(new Settings({ calm: true }, s).get('blur'), true);
});
test('settings: phones have the far camera', () => assert.equal(new Settings({ low: true }, store()).get('camera'), 1));
test('settings: broken or missing storage does no harm, and listeners hear each change once', () => {
  const heard = [];
  for (const s of [null, store({ settings: '{' }), store({ settings: 'null' })]) {
    const a = new Settings({}, s);
    a.listen((k, v) => heard.push([k, v]));
    a.set('size', 'large');
    a.set('size', 'large');
    assert.equal(a.get('size'), 'large');
  }
  assert.deepEqual(heard, Array(3).fill(['size', 'large']));
});
test('settings: the window offers every value there is', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8'),
    weathers = readFileSync(new URL('../src/weather.js', import.meta.url), 'utf8');
  for (const w of SKY_WEATHERS) assert.match(weathers, new RegExp(`^  ${w}: \\{`, 'm'));
  for (const [k, rule] of Object.entries(spec())) {
    if (k === 'muted' || rule.keep) continue; // the M key, or the slider at 0; the car has its own window
    const field = new RegExp(`<(input|select)[^>]*data-set="${k}"[^>]*>([\\s\\S]*?</select>)?`).exec(page);
    assert.ok(field, `${k} is missing in index.html`);
    if (field[1] === 'select')
      assert.deepEqual(
        [...field[2].matchAll(/value="([^"]*)"/g)].map((m) => m[1]),
        rule.of.map(String),
        k,
      );
  }
});
test('settings: the weather changes the grip, but not by itself in easy driving on phones', () => {
  const pc = new Settings({}, store()),
    phone = new Settings({ low: true }, store());
  assert.equal(gripOn(pc, false), true);
  assert.equal(gripOn(phone, true), false);
  phone.set('controls', 'manual');
  assert.equal(gripOn(phone, true), true);
  phone.set('grip', false);
  assert.equal(gripOn(phone, true), false);
  phone.set('controls', 'easy');
  phone.set('grip', true);
  assert.equal(gripOn(phone, true), true);
});

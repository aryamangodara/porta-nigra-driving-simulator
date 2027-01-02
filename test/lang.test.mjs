import test from 'node:test';
import assert from 'node:assert/strict';
import { COLOURS } from '../src/plate.js';
import { readdirSync, readFileSync } from 'node:fs';
import { STARTS } from '../src/arrival.js';
import { FLAGS } from '../src/flags.js';
import { find, fromText, GOALS, to } from '../src/goals.js';
import { TEXTS } from '../src/hints.js';
import { GUESTS } from '../src/taxi.js';
import { LANGS, addDrafts, choose } from '../src/lang.js';
import { SIGHTS } from '../src/sights.js';
import { SPEC } from '../src/tuning.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'),
  tidy = (s) => s.replace(/\s+/g, ' ').trim(),
  code = readdirSync(new URL('../src/', import.meta.url))
    .filter((f) => f.endsWith('.js') && f !== 'lang.js')
    .map((f) => read(`src/${f}`))
    .join('\n'),
  finale = read('src/finale.js'),
  /** Texts between tags and in the attributes that are translated. */
  shown = (html) =>
    [
      ...html
        .replace(/<(script|style|svg)[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, '')
        .matchAll(/>([^<>`{}$]+)<|(?:aria-label|alt)="([^"$]+)"/g),
    ].map((m) => tidy(m[1] ?? m[2])),
  /** Strings inside t(...) calls: everything up to the bracket that closes the call. */
  calls = [...code.matchAll(/(?<![\w.$])t\(/g)].flatMap((m) => {
    const found = [];
    for (let i = m.index + 2, depth = 1; depth && i < code.length;) {
      const q = /^(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)")/.exec(code.slice(i, i + 600));
      if (q) found.push((q[1] ?? q[2]).replace(/\\(.)/g, '$1'));
      else depth += { '(': 1, ')': -1 }[code[i]] ?? 0;
      i += q ? q[0].length : 1;
    }
    return found;
  }),
  // names, units and marks that are the same everywhere
  SAME =
    /^(en|Porta Nigra Drive|Hauptbahnhof|Aryaman Godara|Godara|GoatCounter|GitHub|Open-Meteo|TR AG 007|Export CSV|\W|© 2026 ?(·|Aryaman Godara)?|km\/h|asphalt|N|D|TR|J|K|R|A|Y|LB|RT LT|X RB|C|T|L|H|B|F|G|M|P|\W*\d*°?|[◀▶])$/,
  used = new Set(
    [
      ...shown(read('index.html').split('<body>')[1]),
      ...shown(finale.slice(finale.indexOf('el.innerHTML'), finale.indexOf('document.body.append(el)'))),
      ...calls,
      ...Object.values(STARTS),
      ...Object.values(TEXTS),
      ...Object.values(fromText),
      ...GUESTS.map((g) => g.wish),
      ...COLOURS.map((c) => c.name),
      ...GOALS.flatMap((g) => [to(g), find(g)]),
      ...SIGHTS.map((s) => s.fact),
      ...Object.values(SPEC).map((s) => s[4]),
      ...[...code.matchAll(/await status\('([^']+)'/g)].map((m) => m[1]),
      ...[...read('src/weather.js').matchAll(/name: '([^']+)'/g)].map((m) => m[1]),
      ...[...code.match(/const TIMES = \[[\s\S]*?\n\];/)[0].matchAll(/name: '([^']+)'/g)].map((m) => m[1]),
      ...[...code.match(/const CAMS = \[(.*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]),
      ...[...finale.match(/THANKS = \[[\s\S]*?\n\];/)[0].matchAll(/\['([^']+)'/g)].map((m) => m[1]),
    ].filter((s) => /[a-z]/i.test(s)),
  );

test('languages: the browser, the last choice and the address decide, English is the fallback', () => {
  assert.equal(choose(null, null, 'de-AT', 'en'), 'de');
  assert.equal(choose('de', 'en'), 'de');
  assert.equal(choose(null, 'en', 'de'), 'en');
  assert.equal(choose('xx', undefined, 'ja', 'toString'), 'en');
  assert.equal(choose(), 'en');
});
await addDrafts(); // French is checked as well, although it is not offered yet
for (const [lang, [name, texts]] of Object.entries(LANGS).filter(([l]) => l !== 'en')) {
  test(`${name}: every text the player sees is translated`, () => {
    assert.ok(used.size > 100, `only ${used.size} texts found`);
    const missing = [...used].filter((s) => !(s in texts) && !SAME.test(s));
    assert.deepEqual(missing, [], `add these to src/lang/${lang}.js`);
  });
  test(`${name}: nothing left over from texts that have changed, and all {names} kept`, () => {
    const names = (s) => (s.match(/\{\w+\}/g) ?? []).sort();
    const everything = tidy(read('index.html') + code).replaceAll("\\'", "'");
    for (const [en, other] of Object.entries(texts)) {
      assert.ok(used.has(en) || everything.includes(en), `not in the game any more: ${en}`);
      assert.deepEqual(names(other), names(en), en);
      assert.ok(other.trim(), en);
    }
  });
}

test('every language has a flag for the menu', () => {
  assert.deepEqual(Object.keys(FLAGS).sort(), Object.keys(LANGS).sort());
});
test('French: a narrow no-break space stands before : ; ! ? and inside « »', () => {
  for (const [en, fr] of Object.entries(LANGS.fr[1])) {
    assert.doesNotMatch(fr, / [:;!?»%]|« /, en);
    assert.doesNotMatch(fr, /[^\s\u202f][;!?»]|«[^\u202f]/u, en);
  }
});
test('drafts are not offered: players see only languages that somebody has checked', () => {
  const lang = read('src/lang.js');
  assert.doesNotMatch(lang.match(/export const LANGS = .*/)[0], /fr:/);
  assert.match(read('src/main.js'), /if \(import\.meta\.env\.DEV\) await addDrafts\(\);/);
});

// The languages of the game. The English text is the key: t('Resume') looks it up in the file of the chosen language and
// shows the English itself where nothing is found. A new language needs a copy of lang/de.js, a line in LANGS and a flag in flags.js;
// test/lang.test.mjs says what is missing.
import { FLAGS } from './flags.js';
import de from './lang/de.js';

/** Name of each language in that language, its texts, and small: the names of the weather are not written with a capital. */
export const LANGS = { en: ['English', {}, { small: true }], de: ['Deutsch', de] };
/** Written, but not offered yet: nobody who speaks it at home has checked it. See the README. */
export const DRAFTS = { fr: ['Français', () => import('./lang/fr.js'), { small: true }] };
/** Adds the drafts to the languages, for whoever checks them: main.js does so while developing. */
export async function addDrafts() {
  for (const [code, [name, load, how]] of Object.entries(DRAFTS)) LANGS[code] = [name, (await load()).default, how];
}
const KEY = 'language';

/** The first language of these that the game knows, otherwise English. Takes codes such as "de" or "de-AT". */
export const choose = (...codes) =>
  codes
    .map(
      (c) =>
        String(c ?? '')
          .toLowerCase()
          .split(/[-_]/)[0],
    )
    .find((c) => Object.hasOwn(LANGS, c)) ?? 'en';
let lang = 'en';
export const current = () => lang;
/** The text in the chosen language, with {name} filled in from values. */
export const t = (text, values = {}) =>
  (LANGS[lang][1][text] ?? text).replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all);
/** The name of a weather as it stands in the middle of a sentence. */
export const within = (text) => (LANGS[lang][2]?.small ? text[0].toLowerCase() + text.slice(1) : text);
/** A number as it is written in the chosen language: 3.2 or 3,2. */
export const num = (x, digits = 0) =>
  x.toLocaleString(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** cents: 1250 is €12.50 or 12,50 € */
export const money = (cents) => new Intl.NumberFormat(lang, { style: 'currency', currency: 'EUR' }).format(cents / 100);

const live = new Map(), // element → function that gives its text
  english = new WeakMap(), // text node or element → what it said in English, and what it was given instead
  ATTRIBUTES = ['aria-label', 'alt'];
/** Shows a text that is put together while the game runs, and keeps it right when the language changes. */
export function say(el, make) {
  live.set(el, make);
  el.textContent = make();
}
const swap = (key, now, set, node) => {
  const all = english.get(node) ?? {},
    was = all[key],
    en = was && was.shown === now ? was.en : now, // changed by somebody else in the meantime
    text = en.replace(/\s+/g, ' ').trim();
  if (!text) return;
  const shown = lang === 'en' ? en : en.replace(en.trim(), () => t(text));
  english.set(node, { ...all, [key]: { en, shown } });
  if (shown !== now) set(shown);
};
/** Puts all fixed texts under this element into the chosen language. */
export function translate(root = document.body) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, (n) =>
    n.parentElement.closest('script, style, #lang') || live.has(n.parentElement)
      ? NodeFilter.FILTER_REJECT
      : NodeFilter.FILTER_ACCEPT,
  );
  for (let n; (n = walk.nextNode());) swap('text', n.data, (s) => (n.data = s), n);
  for (const a of ATTRIBUTES)
    for (const e of root.querySelectorAll(`[${a}]`)) swap(a, e.getAttribute(a), (s) => e.setAttribute(a, s), e);
}
/** Changes the language of everything on the page and remembers it. */
export function setLanguage(code, keep = true) {
  lang = choose(code);
  document.documentElement.lang = lang;
  translate();
  for (const [el, make] of live) el.textContent = make();
  if (keep)
    try {
      localStorage.setItem(KEY, lang);
    } catch {
      // private mode: for this visit only
    }
}
/** Chooses the language from the address (?lang=de), the last choice or the browser, and fills the menu to change it. */
export function initLanguage(menu) {
  let saved = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // private mode
  }
  setLanguage(choose(new URLSearchParams(location.search).get('lang'), saved, ...(navigator.languages ?? [])), false);
  const summary = menu.querySelector('summary'),
    list = menu.querySelector('div'),
    show = () => {
      summary.innerHTML = FLAGS[lang] + LANGS[lang][0];
      for (const b of list.children) b.setAttribute('aria-pressed', b.lang === lang);
    };
  for (const [code, [name]] of Object.entries(LANGS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.lang = code;
    b.innerHTML = FLAGS[code] + name;
    b.onclick = () => {
      setLanguage(code);
      show();
      menu.open = false;
      summary.focus();
    };
    list.append(b);
  }
  show();
  addEventListener('pointerdown', (e) => {
    if (!menu.contains(e.target)) menu.open = false;
  });
  menu.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !menu.open) return;
    menu.open = false;
    summary.focus();
  });
}

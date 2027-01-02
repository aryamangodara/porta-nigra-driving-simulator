// The settings window: each field carries the name of its setting in data-set, and shows and changes it.
import { num, say } from './lang.js';

/** shown: what a switch shows while its setting is 'auto': { name: () => boolean } */
export function bindSettings(root, settings, shown = {}) {
  const fields = [...root.querySelectorAll('[data-set]')],
    show = (f) => {
      const v = settings.get(f.dataset.set);
      if (f.type === 'checkbox') f.checked = v === 'auto' ? shown[f.dataset.set]() : v;
      else if (f.type === 'range') f.value = settings.get('muted') ? 0 : Math.round(v * 100);
      else f.value = String(v);
    },
    all = () => {
      fields.forEach(show);
      say(root.querySelector('output'), () => `${num(settings.get('muted') ? 0 : settings.get('volume') * 100)} %`);
    };
  for (const f of fields)
    f.addEventListener(f.type === 'range' ? 'input' : 'change', () => {
      const k = f.dataset.set;
      if (f.type === 'range') {
        settings.set('muted', false); // whoever moves the slider wants to hear something
        settings.set(k, f.value / 100);
      } else
        settings.set(
          k,
          f.type === 'checkbox' ? f.checked : (settings.rules[k].of.find((v) => `${v}` === f.value) ?? f.value),
        );
    });
  settings.listen(all);
  root.querySelector('[data-reset]').onclick = () => settings.reset();
  all();
}

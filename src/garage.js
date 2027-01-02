// The window "Your car": colour and number plate. What is chosen is shown on the car behind it at once.
import { say, t, translate } from './lang.js';
import { COLOURS, readPlate } from './plate.js';

/** changed(open): called when the window opens and closes */
export function bindGarage(root, settings, changed) {
  const colours = root.querySelector('.colours'),
    field = root.querySelector('#plate'),
    hint = root.querySelector('#plate-hint'),
    dots = COLOURS.map(({ id, name, hex }) => {
      const dot = Object.assign(document.createElement('input'), { type: 'radio', name: 'paint', value: id });
      dot.setAttribute('aria-label', name);
      dot.style.setProperty('--paint', hex);
      dot.onchange = () => settings.set('paint', id);
      colours.append(dot);
      return dot;
    });
  translate(colours);
  const chosen = () => COLOURS.find((c) => c.id === settings.get('paint')),
    plate = () => settings.get('plate').slice(3); // "TR" stands in front of the field
  let wrong = null;
  const name = root.querySelector('output'),
    text = () => {
      const refused = wrong === 'refused';
      return t(refused ? 'This combination is not possible' : 'One or two letters, then up to four digits');
    },
    show = () => {
      for (const d of dots) d.checked = d.value === settings.get('paint');
      name.textContent = t(chosen().name);
    };
  say(name, () => t(chosen().name));
  say(hint, text);
  const judge = (w) => {
    wrong = w;
    hint.textContent = text();
    hint.classList.toggle('wrong', !!w);
    field.setAttribute('aria-invalid', !!w);
  };
  field.oninput = () => {
    const r = readPlate(field.value);
    if (r.plate) settings.set('plate', r.plate);
    judge(r.wrong === 'refused' ? 'refused' : null); // half a plate is not wrong yet
  };
  field.onchange = () => {
    const r = readPlate(field.value);
    if (r.plate) field.value = plate();
    judge(r.wrong);
  };
  field.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') field.blur(); // puts the keyboard of a phone away
  });
  settings.listen((k) => k === 'paint' && show());
  // the keyboard of a phone covers the lower part of the page: the window stays above it
  const seen = window.visualViewport,
    fit = () => {
      if (!root.open || !seen) return;
      root.style.setProperty('--covered', `${Math.max(0, innerHeight - seen.height - seen.offsetTop)}px`);
      if (document.activeElement === field) field.scrollIntoView({ block: 'nearest' });
    };
  seen?.addEventListener('resize', fit);
  seen?.addEventListener('scroll', fit);
  root.onclose = () => changed(false);
  return () => {
    field.value = plate();
    judge(null);
    show();
    root.showModal();
    fit();
    changed(true);
  };
}

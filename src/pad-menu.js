// Moves through the buttons of a window with a gamepad: what is next to the chosen one, press, scroll.
import { neighbour } from './gamepad.js';

const choices = (root) =>
  [...root.querySelectorAll('button, a[href], summary, input, select, canvas[tabindex]')].filter((e) => {
    const r = e.getBoundingClientRect();
    return (
      r.width > 0 &&
      r.height > 0 &&
      !e.disabled &&
      !e.closest('[inert], [hidden]') &&
      (e.tagName === 'SUMMARY' || !e.closest('details:not([open])'))
    );
  });
const choose = (e) => {
  e.focus({ focusVisible: true, preventScroll: true });
  e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
};
const changed = (e, type) => e.dispatchEvent(new Event(type, { bubbles: true }));
/** Another entry of a list, or a step of a slider. */
function turn(e, by) {
  if (e.type === 'range') {
    e[by > 0 ? 'stepUp' : 'stepDown']();
    changed(e, 'input');
    return;
  }
  e.selectedIndex = (e.selectedIndex + by + e.options.length) % e.options.length;
  changed(e, 'change');
}
/** first: what to choose when nothing is chosen yet */
export function move(root, [dx, dy], first) {
  const all = choices(root),
    i = all.indexOf(document.activeElement);
  if (!all.length) return;
  if (i < 0) return choose(all.includes(first) ? first : all[0]);
  if (dx && (all[i].type === 'range' || all[i].tagName === 'SELECT')) return turn(all[i], dx);
  const rects = all.map((e) => {
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  choose(all[neighbour(rects, i, dx, dy)]);
}
export function press(root, first) {
  const all = choices(root),
    e = all.includes(document.activeElement) ? document.activeElement : all.includes(first) ? first : null;
  if (!e) return all[0] && choose(all[0]);
  if (e.tagName === 'SELECT') turn(e, 1);
  else e.click();
}
export function scroll(root, by) {
  const e = [root, ...root.querySelectorAll('*')].find(
    (q) =>
      q.scrollHeight > q.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(q).overflowY) && !q.closest('[inert]'),
  );
  e?.scrollBy(0, by);
}
/** The same as Esc on the keyboard. */
export function back(dialog) {
  if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
}

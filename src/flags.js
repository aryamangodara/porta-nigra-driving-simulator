// Flags for the language menu, drawn here because Windows shows letters instead of flag emojis.
const flag = (w, h, inner) => `<svg viewBox="0 0 ${w} ${h}" width="27" height="18" aria-hidden="true">${inner}</svg>`;
const cross = 'M0 0 60 40M60 0 0 40',
  upright = 'M30 0V40M0 20H60';
export const FLAGS = {
  en: flag(
    60,
    40,
    `<path fill="#012169" d="M0 0H60V40H0z"/><path stroke="#fff" stroke-width="8" d="${cross}"/>
    <path fill="#c8102e" d="M0 0 21 14H16.5L0 3zM60 0 39 14H34.5L55.5 0zM60 40 39 26H43.5L60 37zM0 40 21 26H25.5L4.5 40z"/>
    <path stroke="#fff" stroke-width="13" d="${upright}"/><path stroke="#c8102e" stroke-width="8" d="${upright}"/>`,
  ),
  de: flag(
    3,
    2,
    '<path d="M0 0H3V1H0z"/><path fill="#d00" d="M0 .667H3V1.334H0z"/><path fill="#ffce00" d="M0 1.333H3V2H0z"/>',
  ),
  fr: flag(
    3,
    2,
    '<path fill="#002654" d="M0 0H1V2H0z"/><path fill="#fff" d="M1 0H2V2H1z"/><path fill="#ce1126" d="M2 0H3V2H2z"/>',
  ),
};

/** The storage of the browser, or null where it is switched off: then merely asking for it is an error. */
export function browserStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

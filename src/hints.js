// Help for players who search for a long time: first a word about the parking sign, then warmer and colder, at last the
// offer to show the way. No Three.js in here, so that it can be tested on its own.
const SIGN = 180, // seconds of driving until each kind of help
  WARM = 300,
  OFFER = 480,
  STEP = 150, // metres nearer or further since the last hint
  PAUSE = 45, // seconds between two hints
  LEAP = 80; // metres per second: no car does that, it has been put somewhere else

export const TEXTS = {
  sign: 'Not found yet? A parking sign appears on the map when you are nearby.',
  warmer: 'Warmer: you are getting closer',
  colder: 'Colder: you are driving away from it',
  offer: 'Stuck? Pause has a button that shows the way.',
};

export class Hints {
  constructor() {
    this.start();
  }
  /** A drive begins, or goes on after that many seconds; what was said before is not repeated. */
  start(time = 0) {
    this.sign = time >= SIGN;
    this.offer = time >= OFFER;
    this.shown = this.over = false;
    this.spoke = -Infinity;
    this.moved();
  }
  /** The car has been put somewhere else: measure anew. */
  moved() {
    this.ref = this.last = null;
  }
  /** The player wants to see the way: nothing left to hint at. */
  reveal() {
    this.shown = this.over = true;
  }
  stop() {
    this.over = true;
  }
  /**
   * time: seconds driven, distance: metres to the goal along the streets, or null. Call it about twice a second, but not
   * while another message is on the screen. Returns one of the names in TEXTS, or null.
   */
  update(time, distance) {
    if (this.over) return null;
    if (distance !== null) {
      if (this.last) {
        const by = distance - this.last.distance;
        if (Math.abs(by) > 100 && Math.abs(by) > LEAP * (time - this.last.time)) this.ref += by;
      }
      this.last = { time, distance };
      this.ref ??= distance;
    }
    const say = (what) => {
      this.spoke = time;
      return what;
    };
    if (time < SIGN) return null;
    if (!this.sign) {
      this.sign = true;
      return say('sign');
    }
    if (time - this.spoke < PAUSE) return null;
    if (time >= OFFER && !this.offer) {
      this.offer = true;
      return say('offer');
    }
    if (time < WARM) {
      this.ref = distance; // measured from the fifth minute on
      return null;
    }
    if (distance === null || this.ref === null || Math.abs(distance - this.ref) < STEP) return null;
    const what = distance < this.ref ? 'warmer' : 'colder';
    this.ref = distance;
    return say(what);
  }
}

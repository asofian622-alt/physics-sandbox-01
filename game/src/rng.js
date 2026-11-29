// Seeded random numbers (mulberry32) so screenshot scenes are deterministic:
// the same seed always builds the same tower and the same collapse.
(function (global) {
  'use strict';
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Shuffle-free helpers used by the world builder.
  function range(rnd, min, max) { return min + rnd() * (max - min); }
  function pick(rnd, arr) { return arr[Math.floor(rnd() * arr.length)]; }
  global.ToppleRng = { mulberry32: mulberry32, range: range, pick: pick };
})(window);

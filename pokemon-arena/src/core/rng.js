/**
 * Deterministic RNG — xorshift128.
 *
 * Every random decision in the game (battle rolls, training gains, market
 * generation, injuries) goes through one of these. A save file stores the
 * generator state, so reloading a save and replaying the same inputs produces
 * the exact same season. That is what makes bug reports reproducible.
 */
export class RNG {
  /** @param {number|string} seed */
  constructor(seed = Date.now()) {
    this.seed(seed);
  }

  seed(seed) {
    let h = 1779033703 ^ String(seed).length;
    for (const ch of String(seed)) {
      h = Math.imul(h ^ ch.charCodeAt(0), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    // Four distinct, non-zero 32-bit words.
    this.s = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      this.s[i] = (h ^= h >>> 16) >>> 0 || 0x9e3779b9;
    }
    return this;
  }

  /** Raw 32-bit unsigned draw. */
  next() {
    let [a, b, c, d] = this.s;
    const t = (b << 9) >>> 0;
    c = (c ^ a) >>> 0;
    d = (d ^ b) >>> 0;
    b = (b ^ c) >>> 0;
    a = (a ^ d) >>> 0;
    c = (c ^ t) >>> 0;
    d = ((d << 11) | (d >>> 21)) >>> 0;
    this.s = [a, b, c, d];
    return d;
  }

  /** Float in [0, 1). */
  float() { return this.next() / 4294967296; }

  /** Integer in [min, max] inclusive. */
  int(min, max) {
    if (max < min) [min, max] = [max, min];
    return min + Math.floor(this.float() * (max - min + 1));
  }

  /** True with probability p (0..1). */
  chance(p) { return this.float() < p; }

  /**
   * Gen-1 style "roll a byte and compare". Returns true when the drawn byte
   * (0..255) is strictly below `threshold` — the same `<` comparison the
   * original games used, which is why a 100%-accurate move still whiffs
   * 1 time in 256.
   */
  byteBelow(threshold) { return this.int(0, 255) < threshold; }

  pick(arr) { return arr[this.int(0, arr.length - 1)]; }

  /** Fisher-Yates, in place. */
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /** Approximately normal draw in [-1, 1], bell-shaped. */
  normal() { return (this.float() + this.float() + this.float()) / 1.5 - 1; }

  /** Weighted pick. `items` is an array of [value, weight] pairs. */
  weighted(items) {
    let total = 0;
    for (const [, w] of items) total += w;
    let r = this.float() * total;
    for (const [v, w] of items) { r -= w; if (r <= 0) return v; }
    return items[items.length - 1][0];
  }

  export() { return this.s.slice(); }
  import(state) { if (Array.isArray(state) && state.length === 4) this.s = state.slice(); return this; }
}

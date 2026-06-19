// Difficulty grading + ramp scheduling. Pure, Node-testable (like terrain.js).
//
// A level's difficulty (1..5 stars) is read from three sample heights along the
// terrain — the tank shelf (H1), the highest interior peak (H2), and the castle
// shelf (H3). heights[col] is the ROW of the top of that column, so a SMALLER
// row means a HIGHER elevation.
//
// The game plays a fixed, repeating target-difficulty cycle (see DIFFICULTY_CYCLE)
// and uses a forward-scan cursor to find, for each slot, the next terrain seed
// whose grade matches that slot's target.

// Peak within this many rows of a shelf counts as "close" to it. Higher = more
// terrains read as gentle (2★/3★). Tune to taste.
const CLOSE_ROWS = 40;

// Sample columns in the TERRAIN_RES-wide buffer (RES = 512).
const COL_TANK = 96;    // H1 — tank shelf
const COL_P1   = 192;   // candidate peak (section 2/3 boundary)
const COL_P2   = 255;   // candidate peak (section 3/4 boundary)
const COL_P3   = 319;   // candidate peak (section 4/5 boundary)
const COL_CASTLE = 416; // H3 — castle shelf

// Target-difficulty wave the game walks through, looping forever. Up then down,
// free-to-play style.
const DIFFICULTY_CYCLE = [1, 2, 3, 4, 3, 4, 5];

// Grade a terrain from its height array. Returns the detail object the demo
// renders; `stars` is the 1..5 rating.
function classifyHeights(heights, RES) {
  const r1 = heights[COL_TANK];
  const p1 = heights[COL_P1];
  const p2 = heights[COL_P2];
  const p3 = heights[COL_P3];
  const r3 = heights[COL_CASTLE];

  // Highest interior peak: a candidate pᵢ counts only if it's strictly higher
  // (smaller row) than both neighbors in [tank, p1, p2, p3, castle].
  let r2 = RES; // sentinel: no interior peak
  if (p1 < r1 && p1 < p2) r2 = Math.min(r2, p1);
  if (p2 < p1 && p2 < p3) r2 = Math.min(r2, p2);
  if (p3 < p2 && p3 < r3) r2 = Math.min(r2, p3);
  const r2col = (r2 === p1) ? COL_P1 : (r2 === p2) ? COL_P2 : (r2 === p3) ? COL_P3 : 256;

  const h1_gt_h3 = r1 < r3;        // tank above castle (H1 higher elevation)
  const tankBelowCastle = r1 > r3; // tank strictly below castle (ties are not 1★)

  let stars;
  if (r2 === RES) {
    stars = tankBelowCastle ? 1 : 2;       // no interior peak: tank below→1★, above→2★
  } else {
    // Magnitude first: a peak barely clearing the shelves is gentle terrain.
    const closeH1 = Math.abs(r2 - r1) <= CLOSE_ROWS;
    const closeH3 = Math.abs(r2 - r3) <= CLOSE_ROWS;
    if (closeH1 && closeH3)      stars = 2;  // shallow hump near both shelves
    else if (closeH1 || closeH3) stars = 3;  // hump hugging one shelf
    else {
      const h2_gt_h1 = r2 < r1;
      const h2_gt_h3 = r2 < r3;
      if (!h2_gt_h1 && !h2_gt_h3)     stars = tankBelowCastle ? 1 : 2; // middle below both
      else if (h2_gt_h1 && h2_gt_h3)  stars = h1_gt_h3 ? 4 : 5;        // peak above both
      else if (h2_gt_h1 && !h2_gt_h3) stars = 3;                       // H1 < H2 < H3
      else                            stars = 4;                       // H3 < H2 < H1
    }
  }
  return { stars, r1, r2, r3, r2col };
}

// Target stars for a given 0-based slot (level index).
function targetStarsForSlot(slot) {
  const n = DIFFICULTY_CYCLE.length;
  return DIFFICULTY_CYCLE[((slot % n) + n) % n];
}

// Forward-scan for the next seed (strictly greater than `afterSeed`) whose grade
// equals `targetStars`. `gradeSeed(seed)` must return that seed's star rating.
// Scans at most `maxScan` seeds; if none match, returns the closest-by-stars seed
// found so the game never stalls. Returns { seed, stars, matched }.
function nextMatchingSeed(afterSeed, targetStars, gradeSeed, maxScan) {
  const cap = maxScan || 5000;
  let best = null;
  for (let i = 1; i <= cap; i++) {
    const seed = afterSeed + i;
    const stars = gradeSeed(seed);
    if (stars === targetStars) return { seed, stars, matched: true };
    const dist = Math.abs(stars - targetStars);
    if (!best || dist < best.dist) best = { seed, stars, dist };
  }
  return { seed: best.seed, stars: best.stars, matched: false };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CLOSE_ROWS, DIFFICULTY_CYCLE,
    classifyHeights, targetStarsForSlot, nextMatchingSeed,
  };
}

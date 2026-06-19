// terrain.js — pure pixel-buffer operations.
// Coordinate convention: col = x * RES (left→right), row = (1 - y) * RES (top→down).
// Pixel layout: [row * RES + col] * 4 + {0:R, 1:G, 2:B, 3:A}  — row-major, matches ImageData.
// `heights[col]` stores the row index of the topmost solid pixel (smaller = higher).

// Per-column terrain top row (0..RES) via 8 cubic Bezier sections — the height
// field only, no pixel fill. generateTerrain uses this before its solid fill;
// the difficulty grader uses it to score a seed cheaply (skips the 512×512 pass).
// Match Unity's section loop: ties section 2 height to section 1 (tank shelf)
// and 7 to 6 (castle).
//
// joinLeftRow (optional): force the left edge (col 0) to this exact row so the
// tile butts seamlessly against the tile on its left. The original game tiled
// because adjacent levels used consecutive seeds (sharing a randomTable boundary
// index); the difficulty ramp picks non-consecutive seeds, so the left edge must
// be joined explicitly. Only the first Bezier section (cols 0..SEC) is affected —
// the interior, and therefore the difficulty grade, is unchanged.
function computeHeights(heights, levelSection, randomTable, balance, joinLeftRow) {
  const RES = balance.TERRAIN_RES;
  const NUM = balance.NUM_SECTIONS;
  const SEC = RES / NUM;             // pixels per section (64)
  const FIX_LOW = balance.TERRAIN_FIX_LOW;  // [2, 7]
  const FIX_HI  = balance.TERRAIN_FIX_HI;   // [1, 6]
  const startSec = levelSection * NUM;
  const joinY = (joinLeftRow == null) ? null : (RES - joinLeftRow) / RES;
  let y1 = 0, y4 = 0;
  for (let i = 0; i < NUM; i++) {
    y1 = (i === FIX_LOW[0] || i === FIX_LOW[1])
      ? y1
      : randomTable[(startSec + i)     % randomTable.length];
    if (i === 0 && joinY != null) y1 = joinY;   // seam-join the left edge
    y4 = (i === FIX_HI[0]  || i === FIX_HI[1])
      ? y1
      : randomTable[(startSec + i + 1) % randomTable.length];
    const y2 = y1, y3 = y4;
    const x1 = (i * SEC) | 0;
    const x2 = ((i + 1) * SEC) | 0;
    for (let x = x1; x < x2; x++) {
      const t = (x - x1) / (x2 - x1);
      const omt = 1 - t;
      // cubic Bezier
      const y = omt*omt*omt * y1
              + 3 * omt*omt * t * y2
              + 3 * omt * t*t * y3
              + t*t*t * y4;
      // Convert fractional height [0..1] to row index from top of buffer.
      // Unity stored "height as fraction of width"; we store the row of the top.
      const colTopRow = (RES - (y * RES)) | 0;   // y close to 1 → high terrain → low row index
      heights[x] = colTopRow;
    }
  }
}

function generateTerrain(terrain, levelSection, colorRGB, randomTable, balance, joinLeftRow) {
  const RES = balance.TERRAIN_RES;
  const pixels = terrain.pixels;
  const heights = terrain.heights;

  // Per-column terrain top row via 8 cubic Bezier sections (height field only).
  computeHeights(heights, levelSection, randomTable, balance, joinLeftRow);

  // Reset all alpha to 0 first (cheap loop over Uint8ClampedArray).
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = 0;

  // Fill solid pixels: from heights[col] down to RES-1 with the base palette color.
  // (Reference Unity build renders terrain as a flat solid color — no highlight band.)
  const loR = colorRGB[0], loG = colorRGB[1], loB = colorRGB[2];

  for (let col = 0; col < RES; col++) {
    const top = heights[col] | 0;
    for (let row = top; row < RES; row++) {
      const p = (row * RES + col) * 4;
      pixels[p    ] = loR;
      pixels[p + 1] = loG;
      pixels[p + 2] = loB;
      pixels[p + 3] = 255;
    }
  }

  terrain.colorRGB[0] = colorRGB[0];
  terrain.colorRGB[1] = colorRGB[1];
  terrain.colorRGB[2] = colorRGB[2];
  terrain.levelSection = levelSection;
  terrain.fireCount = 0;
  terrain.dirty = true;
  terrain.heightsDirty = false;
}

function recomputeHeights(terrain, balance) {
  const RES = balance.TERRAIN_RES;
  const pixels = terrain.pixels;
  const heights = terrain.heights;
  for (let col = 0; col < RES; col++) {
    let top = RES;
    for (let row = 0; row < RES; row++) {
      if (pixels[(row * RES + col) * 4 + 3] === 255) { top = row; break; }
    }
    heights[col] = top;
  }
  terrain.heightsDirty = false;
}

function getYForX(terrain, xFrac, balance) {
  if (terrain.heightsDirty) recomputeHeights(terrain, balance);
  const col = Math.min(balance.TERRAIN_RES - 1, Math.max(0, (xFrac * balance.TERRAIN_RES) | 0));
  return terrain.heights[col];
}

function checkCollision(terrain, xFrac, yFrac, balance) {
  if (xFrac < 0 || xFrac >= 1 || yFrac < 0 || yFrac >= 1) return false;
  const RES = balance.TERRAIN_RES;
  const col = (xFrac * RES) | 0;
  const row = ((1 - yFrac) * RES) | 0;
  const p = (row * RES + col) * 4 + 3;
  return terrain.pixels[p] === 255;
}

function explode(terrain, xFrac, yFrac, radius, balance) {
  if (xFrac < 0 || xFrac >= 1 || yFrac < 0 || yFrac >= 1) return;
  const RES = balance.TERRAIN_RES;
  const pixels = terrain.pixels;
  const fireIdx = terrain.fireIdx;
  const fireTime = terrain.fireTime;
  const centerCol = (xFrac * RES) | 0;
  const centerRow = ((1 - yFrac) * RES) | 0;
  const rSquared = radius * radius;
  const outerR = (radius * 1.2) | 0;
  const outerRSq = outerR * outerR;

  for (let u = centerCol - outerR; u <= centerCol + outerR; u++) {
    if (u < 0 || u >= RES) continue;
    const dx = centerCol - u;
    const dx2 = dx * dx;
    for (let v = centerRow - outerR; v <= centerRow + outerR; v++) {
      if (v < 0 || v >= RES) continue;
      const dy = centerRow - v;
      const distSq = dx2 + dy * dy;
      const idx = v * RES + u;  // row-major: row=v, col=u
      const p = idx * 4;
      if (distSq < rSquared) {
        pixels[p    ] = 255;
        pixels[p + 1] = 0;
        pixels[p + 2] = 0;
        pixels[p + 3] = 255;
        fireIdx[terrain.fireCount] = idx;
        fireTime[terrain.fireCount] = 0.5;
        terrain.fireCount++;
      } else if (distSq < outerRSq && pixels[p + 3] === 255) {
        const ratio = (distSq - rSquared) / (outerRSq - rSquared) * 0.5 + 0.5;
        pixels[p    ] = (pixels[p    ] * ratio) | 0;
        pixels[p + 1] = (pixels[p + 1] * ratio) | 0;
        pixels[p + 2] = (pixels[p + 2] * ratio) | 0;
      }
    }
  }

  terrain.dirty = true;
  terrain.heightsDirty = true;
}

function tickFire(terrain, dt) {
  const fireIdx = terrain.fireIdx;
  const fireTime = terrain.fireTime;
  const pixels = terrain.pixels;
  let count = 0;
  let changed = false;
  for (let i = 0; i < terrain.fireCount; i++) {
    const idx = fireIdx[i];
    let tLeft = fireTime[i] - dt;
    const p = idx * 4;
    if (tLeft > 0) {
      pixels[p] = (tLeft >= 0.25) ? 255 : ((tLeft * 4 * 255) | 0);
      pixels[p + 3] = (tLeft >= 0.125) ? 255 : ((tLeft * 8 * 255) | 0);
      fireIdx[count] = idx;
      fireTime[count] = tLeft;
      count++;
      changed = true;
    } else {
      pixels[p + 3] = 0;
      changed = true;
    }
  }
  terrain.fireCount = count;
  if (changed) terrain.dirty = true;
}

function dropSand(terrain, balance) {
  const RES = balance.TERRAIN_RES;
  const pixels = terrain.pixels;
  let moved = false;
  for (let it = 0; it < 4; it++) {
    for (let col = 0; col < RES; col++) {
      for (let row = RES - 1; row > 0; row--) {
        const pBelow = (row * RES + col) * 4;
        const pAbove = ((row - 1) * RES + col) * 4;
        if (pixels[pBelow + 3] === 0 && pixels[pAbove + 3] === 255) {
          pixels[pBelow    ] = pixels[pAbove    ];
          pixels[pBelow + 1] = pixels[pAbove + 1];
          pixels[pBelow + 2] = pixels[pAbove + 2];
          pixels[pBelow + 3] = 255;
          pixels[pAbove + 3] = 0;
          moved = true;
        }
      }
    }
  }
  if (moved) {
    terrain.dirty = true;
    terrain.heightsDirty = true;
  }
  return moved;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { computeHeights, generateTerrain, recomputeHeights, getYForX, checkCollision, explode, tickFire, dropSand };
}

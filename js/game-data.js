// see docs/superpowers/specs/2026-05-20-tankfinity-design.md

function _customRandFloat(seedObj) {
  // Match Unity's LCG: seed = (214013 * seed + 2531011); return ((seed >> 16) & 0x7FFF) / 32768
  seedObj.s = (Math.imul(214013, seedObj.s) + 2531011) | 0;
  return (((seedObj.s >> 16) & 0x7FFF) / 32768);
}

function _buildRandomTable() {
  const table = new Float32Array(16384);
  const seed = { s: 0 };
  for (let i = 0; i < table.length; i++) {
    table[i] = _customRandFloat(seed) * 0.6 + 0.1;
  }
  return table;
}

function _allocTerrain(res) {
  const pixels = new Uint8ClampedArray(res * res * 4);
  return {
    pixels,
    imageData: null,        // wraps `pixels` — filled in main.js (DOM-only)
    offscreen: null,        // HTMLCanvasElement — filled in main.js
    offscreenCtx: null,
    dirty: true,
    heights: new Float32Array(res),
    heightsDirty: true,
    fireIdx: new Int32Array(res * res),
    fireTime: new Float32Array(res * res),
    fireCount: 0,
    worldX: 0,
    colorRGB: [0, 0, 0],
    levelSection: 0,
  };
}

function allocGameData(balance) {
  return {
    currentLevel: 0,
    currentShots: 0,
    shotsThisLevel: 0,

    // Terrain seed feeding generateTerrain is DECOUPLED from currentLevel: the
    // difficulty ramp forward-scans seeds so each level matches a target star
    // rating (see difficulty.js). These two hold the seeds for the active level
    // and the upcoming one; both are derived from currentLevel in startLevel.
    levelSeed: 0,
    nextLevelSeed: 0,
    gradeHeights: new Float32Array(balance.TERRAIN_RES), // scratch for grading seeds
    // Precomputed difficulty star strings for the active + upcoming level, so
    // the renderer draws them without grading (and allocating) per frame.
    levelStarsText: '',
    nextLevelStarsText: '',

    terrains: [_allocTerrain(balance.TERRAIN_RES), _allocTerrain(balance.TERRAIN_RES)],
    activeTerrainIdx: 0,
    randomTable: _buildRandomTable(),

    tank: [
      { x: 0, y: 0, turretAngleRad: 0 },
      { x: 0, y: 0, turretAngleRad: 0 },
    ],
    castle: [
      { x: 0, y: 0, tier: 0, alive: true },
      { x: 0, y: 0, tier: 0, alive: true },
    ],

    bulletPosX: new Float32Array(balance.MAX_BULLETS),
    bulletPosY: new Float32Array(balance.MAX_BULLETS),
    bulletVelX: new Float32Array(balance.MAX_BULLETS),
    bulletVelY: new Float32Array(balance.MAX_BULLETS),
    bulletAlive: new Uint8Array(balance.MAX_BULLETS),

    debrisPosX: new Float32Array(balance.NUM_DEBRIS),
    debrisPosY: new Float32Array(balance.NUM_DEBRIS),
    debrisVelX: new Float32Array(balance.NUM_DEBRIS),
    debrisVelY: new Float32Array(balance.NUM_DEBRIS),
    debrisRot: new Float32Array(balance.NUM_DEBRIS),
    debrisAngVel: new Float32Array(balance.NUM_DEBRIS),
    debrisCheckColl: new Uint8Array(balance.NUM_DEBRIS),
    debrisTimer: new Float32Array(balance.NUM_DEBRIS),
    debrisAlive: new Uint8Array(balance.NUM_DEBRIS),

    state: 'READY_FOR_INPUT',

    pointerDown: false,
    pointerDownX: 0, pointerDownY: 0,
    pointerX: 0, pointerY: 0,
    pointerId: -1,
    aimVisible: false,
    previewDotsX: new Float32Array(balance.PREVIEW_DOTS),
    previewDotsY: new Float32Array(balance.PREVIEW_DOTS),
    previewVisible: false,

    shotsHudText: 'Shots:\n0',
    avgHudText: 'Avg:\n',

    workMs: 0,
    gapMs: 0,
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { allocGameData };
}

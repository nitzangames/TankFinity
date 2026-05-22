const VERSION = 'v0.1.16';

const PALETTE_RGB = [
  [26,  159, 141],   // teal       (#1A9F8D) — sampled from Unity reference
  [79,  179, 217],   // cyan       (#4FB3D9)
  [156, 123, 194],   // purple     (#9C7BC2)
  [216, 122, 144],   // pink       (#D87A90)
  [222, 162, 90],    // orange     (#DEA25A)
  [167, 198, 87],    // lime       (#A7C657)
];

const balance = {
  // Canvas
  CANVAS_W: 1080,
  CANVAS_H: 1920,

  // Terrain area (matches Unity: 1080x1080 square centered vertically in the
  // 1080x1920 canvas, so sky shows above and a ground band shows below).
  TERRAIN_AREA_TOP_Y: 420,    // (CANVAS_H - CANVAS_W) / 2
  TERRAIN_AREA_H: 1080,       // === CANVAS_W

  // Terrain
  TERRAIN_RES: 512,
  NUM_SECTIONS: 8,
  TERRAIN_FIX_LOW: [2, 7],
  TERRAIN_FIX_HI:  [1, 6],
  COLOR_MULTIPLIER: 200,
  LIGHT_FACTOR: 1.35,

  // Anchor positions (fractional x along terrain, 0..1)
  TANK_X_FRAC: 0.1875,
  CASTLE_X_FRAC: 0.8125,

  // Cannon geometry (must match the turret draw math in renderer.js).
  // Turret pivot sits TURRET_PIVOT_DY px above tank.y. Cannon barrel extends
  // CANNON_TIP_LEN px from the pivot along the turret's facing direction.
  // (bodyH * 0.7 ≈ 22; turretW - turretPivotX = 90 - 3.75 ≈ 86)
  TURRET_PIVOT_DY: 22,
  CANNON_TIP_LEN: 86,

  // Bullet
  BULLET_RADIUS_PX: 32,
  CASTLE_HIT_RADIUS_PX: 54,
  FLOOR_Y: 1500,
  // Tuned during impl: with drag clampedMag (px) used directly as velocity
  // (AIM_POWER_SCALE = 1.0), the spec's GRAVITY = 1.0 produced effectively-
  // zero arc and bullets flew straight off the playfield. A ~400 px drag at
  // ~45° (vx = vy = 400, mag = 566) gives a range of 2*vx*vy/g = 320000/g px
  // — to land near the castle ~675 px away, g ≈ 474. 500 gives a satisfying
  // parabola with room for over/under-shoot.
  GRAVITY: 500,
  MAX_BULLETS: 16,
  PREVIEW_DOTS: 8,
  PREVIEW_STEP_FRAMES: 10,
  AIM_POWER_SCALE: 1.25,
  MAX_DRAG_PX: 800,
  MIN_DRAG_PX: 20,

  // Debris
  // Spec values (1.0 / 2.5 / 2.5) came from Unity per-frame math (FixedUpdate
  // 50 Hz), but stepDebris in this port uses per-second integration. Without
  // tuning, debris pieces fell at 2.5 px/s — taking 4+ minutes to leave the
  // canvas and blocking DROP_SAND from ever exiting after a castle kill.
  // Scaled to canvas px/s for an arcade-feeling pop+settle in ~1-2 seconds.
  NUM_DEBRIS: 12,
  DEBRIS_GRAVITY_GENTLE: 600,
  DEBRIS_GRAVITY_FULL: 1500,
  DEBRIS_VEL_TERMINAL: 2500,

  // Castle tier thresholds (Unity index; displayed level = index + 1)
  CASTLE_TIER_LEVELS: [0, 9, 24, 49],

  // Scroll
  SCROLL_SPEED_PX_PER_SEC: 1200,

  // Persistence
  SAVE_DEBOUNCE_MS: 500,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { VERSION, PALETTE_RGB, balance };
}

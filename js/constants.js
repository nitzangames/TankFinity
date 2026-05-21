const VERSION = 'v0.1.0';

const PALETTE_RGB = [
  [60,  181, 158],   // teal       (#3CB59E)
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

  // Bullet
  BULLET_RADIUS_PX: 32,
  CASTLE_HIT_RADIUS_PX: 54,
  FLOOR_Y: 1920,
  GRAVITY: 1.0,
  MAX_BULLETS: 16,
  PREVIEW_DOTS: 8,
  PREVIEW_STEP_FRAMES: 10,
  AIM_POWER_SCALE: 1.0,
  MAX_DRAG_PX: 800,
  MIN_DRAG_PX: 20,

  // Debris
  NUM_DEBRIS: 12,
  DEBRIS_GRAVITY_GENTLE: 1.0,
  DEBRIS_GRAVITY_FULL: 2.5,
  DEBRIS_VEL_TERMINAL: 2.5,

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

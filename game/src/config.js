// Lantern Pass GP — tuning constants and the night palette.
// A top-down 2D night racer: 3 cars, 3 laps around a lantern-lit mountain pass.

export const FIELD_W = 1280;
export const FIELD_H = 720;

// Fixed simulation step (seconds).
export const STEP = 1 / 60;
// Laps in a race.
export const LAPS = 3;

// Car dimensions (px) and speed model (px/s).
export const CAR_LENGTH = 38;
export const CAR_WIDTH = 20;
export const MAX_SPEED = 250;
export const BOOST_SPEED = 330;
export const OFFTRACK_SPEED = 95;
export const ACCEL = 210;
export const BRAKE = 420;
export const REVERSE_MAX = 90;
export const STEER_RATE = 2.9;
export const OFFTRACK_GRIP = 0.55;

// Countdown before the green light.
export const COUNTDOWN_SECONDS = 3;

// Boost pads sit at these fractions of a lap; a pad grants BOOST_SECONDS of boost.
export const BOOST_PADS = [0.1, 0.45, 0.78];
export const BOOST_SECONDS = 1.1;

// Display speed: px/s * this = km/h.
export const KMH_PER_PX = 0.9;

// Track geometry.
export const TRACK_HALF_WIDTH = 56;
export const TRACK_POINTS = [
  [640, 612], [400, 612], [220, 576], [128, 468], [140, 330], [268, 238],
  [420, 262], [520, 168], [688, 128], [884, 150], [1040, 240], [1132, 372],
  [1084, 512], [920, 592],
];

// The drivers. `back` is how far behind the start line the grid slot sits (px
// along the lap), `side` is the lateral offset from the centreline (px).
export const DRIVERS = [
  { name: 'You', number: 7, color: '#ffb020', back: 46, side: -26, player: true },
  { name: 'Mira', number: 12, color: '#2dd4bf', back: 78, side: 26, player: false },
  { name: 'Bram', number: 23, color: '#f472b6', back: 110, side: -26, player: false },
];

export const PALETTE = {
  skyTop: '#0b1026',
  skyBottom: '#1a2340',
  mountainFar: '#131a30',
  mountainNear: '#0d1322',
  grass: '#12241a',
  asphalt: '#2e3138',
  edge: '#e8e4d8',
  centre: '#f2c94c',
  boost: '#22d3ee',
  lantern: '#ffb020',
  panel: '#10141f',
  text: '#eef1f5',
  gold: '#f2c94c',
};

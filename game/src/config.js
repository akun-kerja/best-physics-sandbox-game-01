// TumbleYard — configuration: world size, physics tuning, tools, challenges.
// One job: every number the rest of the game reads lives here.

const CFG = {
  // Canvas and layout.
  viewWidth: 1280,
  viewHeight: 800,
  groundY: 700,

  // Physics (fixed step, 60 Hz; distances in pixels).
  gravity: 0.55,
  damping: 0.995,
  airDrag: 0.999,
  constraintPasses: 5,
  maxSubsteps: 2,

  // Beams: a beam breaks when its stretch passes maxStrain.
  beam: {
    wood: { maxStrain: 0.18, stiff: 1.0, cost: 1 },
    steel: { maxStrain: 0.35, stiff: 1.0, cost: 1 },
  },
  // Circles.
  ballRadius: 16,
  ballMass: 1.0,
  crateSize: 44,
  wheelRadius: 22,

  // Tools on the toolbar, in order. key: keyboard shortcut.
  tools: [
    { id: 'grab', name: 'Grab', key: '1', hint: 'Drag parts around' },
    { id: 'beamWood', name: 'Wood beam', key: '2', hint: 'Drag to lay a wooden beam' },
    { id: 'beamSteel', name: 'Steel beam', key: '3', hint: 'Drag to lay a steel beam' },
    { id: 'ball', name: 'Ball', key: '4', hint: 'Click to drop a ball' },
    { id: 'crate', name: 'Crate', key: '5', hint: 'Click to drop a crate' },
    { id: 'wheel', name: 'Wheel', key: '6', hint: 'Click to drop a rolling wheel' },
    { id: 'car', name: 'Cart', key: '7', hint: 'Click to spawn a motor cart' },
    { id: 'rope', name: 'Rope', key: '8', hint: 'Drag from a point to hang a rope' },
    { id: 'erase', name: 'Eraser', key: '9', hint: 'Click a part to remove it' },
  ],

  // Challenges: name, goal text, budgets, win/lose rules.
  challenges: {
    bridge: {
      name: 'Bridge the Gap',
      goal: 'Build a bridge so the cart can cross the gap and reach the flag.',
      wood: 10,
      steel: 4,
      winScore: 500,
    },
    tower: {
      name: 'Tower Topple',
      goal: 'Fling balls at the tower. Knock 8 of 10 crates off the platform.',
      balls: 3,
      target: 8,
      winScore: 400,
    },
    stack: {
      name: 'Stack to the Star',
      goal: 'Stack crates high enough to touch the star. You have 12 crates.',
      crates: 12,
      winScore: 300,
    },
    jump: {
      name: 'Ramp Jump',
      goal: 'Launch the cart off the ramp and fly as far as you can.',
      wood: 0,
      steel: 0,
      winScore: 0,
    },
    free: {
      name: 'Free Play',
      goal: 'No rules. Build, break, drive. Flip gravity if you dare.',
      wood: 99,
      steel: 99,
      winScore: 0,
    },
  },

  // Look: sky, ground, materials.
  colors: {
    skyTop: '#7ec8f7',
    skyBottom: '#dff3ff',
    sun: '#ffd94d',
    hillFar: '#9ed08a',
    hillNear: '#6db35e',
    ground: '#8a5a33',
    groundTop: '#5da24a',
    wood: '#b07a3e',
    woodDark: '#7d5426',
    steel: '#9aa7b5',
    steelDark: '#5f6d7d',
    crate: '#c98f4a',
    crateDark: '#8a5f2a',
    ball: '#e4572e',
    wheel: '#2b2f36',
    rope: '#d8c08a',
    stress: '#ff2e2e',
  },
};

/** Deterministic random: mulberry32, so a seed always builds the same scene. */
function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const dist2 = (ax, ay, bx, by) => {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
};

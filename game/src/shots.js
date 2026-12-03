// Screenshot staging: play the real rules forward with the autopilot until
// the shot's moment arrives, then hand the world to the renderer.
//   title  — 5 s on the grid, title screen
//   race   — past 1.35 laps, or past 1.1 laps with a rival close by
//   boost  — past 0.4 laps, mid-boost, with a rival close by
//   finish — the race done, results screen

import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, PHASE_DONE, PHASE_RACE } from './world.js';

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function stageShot(name, seed) {
  const world = createWorld(createRandom(seed));
  const player = world.state.cars[0];
  const lapLength = world.state.lapLength;
  const rivals = () => world.state.cars.filter((c) => c !== player);
  const drivePlayer = () => (
    world.state.phase === PHASE_RACE
      ? world.autopilot(player)
      : { throttle: 0, brake: 0, steer: 0 }
  );

  if (name === 'title') {
    for (let i = 0; i < 60 * 5; i++) {
      world.step(STEP, { throttle: 0, brake: 0, steer: 0 });
    }
    return { world, screen: 'title' };
  }

  let steps = 0;
  if (name === 'race') {
    while (steps < 60 * 300) {
      steps++;
      world.step(STEP, drivePlayer());
      const near = rivals().some((c) => dist(c, player) < 300);
      if (player.progress > 1.35 * lapLength
        || (player.progress > 1.1 * lapLength && near)) break;
    }
    return { world, screen: 'play' };
  }

  if (name === 'boost') {
    while (steps < 60 * 300) {
      steps++;
      world.step(STEP, drivePlayer());
      const near = rivals().some((c) => dist(c, player) < 200);
      if (player.progress > 0.4 * lapLength && player.boostT > 0.4 && near) break;
    }
    return { world, screen: 'play' };
  }

  // finish
  while (steps < 60 * 300 && world.state.phase !== PHASE_DONE) {
    steps++;
    world.step(STEP, drivePlayer());
  }
  return { world, screen: 'over' };
}

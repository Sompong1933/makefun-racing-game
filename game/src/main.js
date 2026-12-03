// Lantern Pass GP — entry point: screens, the fixed-step loop, audio, status.
// Screens: title -> play (countdown, then race) -> paused -> over (results).
// With ?shot=race|title|boost|finish&seed=N the game stages that screenshot
// instead, paints twice, and sets window.__shotReady.

import { STEP, BOOST_SPEED } from './config.js';
import { createRandom } from './random.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createWorld, PHASE_RACE, PHASE_DONE, EVENT_LAP, EVENT_BOOST, EVENT_FINISH } from './world.js';
import { createRenderer, formatTime } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = createRenderer(canvas);
const input = createInput();
const audio = createAudio();
input.attach();

let world = null;
let screen = 'title';
let lastLap = 0;
let countdownBeep = 0;

function announce(text) {
  statusEl.textContent = text;
}

function newRace(seed) {
  world = createWorld(createRandom(seed));
  lastLap = 0;
  countdownBeep = 0;
}

function startRace() {
  newRace((Math.random() * 2 ** 31) | 0);
  screen = 'play';
  announce('Lantern Pass GP — countdown, get ready');
}

// ---- screenshot mode: stage the shot, paint twice, signal readiness ----
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
if (shotName) {
  const seed = Number(params.get('seed') ?? '1') || 1;
  const staged = stageShot(shotName, seed);
  world = staged.world;
  screen = staged.screen;
  if (screen === 'over') {
    const player = world.state.cars[0];
    announce(`Race over — you finished P${world.positionOf(player)} in ${formatTime(player.totalTime)}`);
  } else if (screen === 'title') {
    announce('Lantern Pass GP — press Space to race');
  } else {
    announce('Lantern Pass GP — racing');
  }
  renderer.draw(world, { screen });
  renderer.draw(world, { screen });
  window.__shotReady = true;
} else {
  // ---- interactive mode ----
  newRace((Math.random() * 2 ** 31) | 0);
  announce('Lantern Pass GP — press Space to race');

  window.addEventListener('keydown', () => audio.ensure(), { once: false });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'paused';
      announce('Lantern Pass GP — paused');
    }
  });

  let last = performance.now();
  let acc = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    acc += dt;

    // One-shot actions first.
    if (input.consumeMute()) {
      const muted = audio.toggleMute();
      announce(muted ? 'Lantern Pass GP — muted' : 'Lantern Pass GP — sound on');
    }
    if (input.consumePause() && (screen === 'play' || screen === 'paused')) {
      screen = screen === 'play' ? 'paused' : 'play';
      announce(screen === 'paused' ? 'Lantern Pass GP — paused' : 'Lantern Pass GP — racing');
    }
    if (input.consumeConfirm()) {
      audio.ensure();
      if (screen === 'title' || screen === 'over') startRace();
      else if (screen === 'paused') {
        screen = 'play';
        announce('Lantern Pass GP — racing');
      }
    }

    // Fixed 1/60 s steps, at most 0.25 s of catch-up per frame.
    while (acc >= STEP) {
      acc -= STEP;
      if (screen === 'play') {
        const before = world.state.countdownT;
        const drive = world.state.phase === PHASE_RACE ? input.drive() : { throttle: 0, brake: 0, steer: 0 };
        const events = world.step(STEP, drive);
        // Countdown beeps: one per whole second, high beep on GO.
        if (world.state.phase === 'countdown') {
          const whole = Math.ceil(world.state.countdownT);
          if (whole !== countdownBeep) {
            countdownBeep = whole;
            audio.count(false);
          }
        } else if (before > 0 && world.state.countdownT === 0) {
          audio.count(true);
        }
        if (events & EVENT_LAP) {
          const player = world.state.cars[0];
          audio.lap();
          announce(`Lantern Pass GP — lap ${player.lap} of 3, ${formatTime(player.lapTimes[player.lapTimes.length - 1])}`);
        }
        if (events & EVENT_BOOST) audio.boost();
        if (events & EVENT_FINISH) {
          const player = world.state.cars[0];
          audio.finish();
          announce(`Race over — you finished P${player.finishPos} in ${formatTime(player.totalTime)}`);
        }
        if (world.state.phase === PHASE_DONE && screen === 'play') {
          screen = 'over';
        }
        lastLap = world.state.cars[0].lap;
      }
    }

    // Audio follows the player.
    const player = world.state.cars[0];
    const racing = screen === 'play' && world.state.phase === PHASE_RACE;
    audio.engine(Math.abs(player.speed) / BOOST_SPEED, racing);
    audio.skid(racing && player.sliding);

    renderer.draw(world, { screen });
  }

  requestAnimationFrame(frame);
}

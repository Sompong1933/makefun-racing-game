// Lantern Pass GP — race rules: cars, laps, boost pads, bumps, AI rivals.
// Pure simulation, no DOM: the Node playtest runs this file directly.

import {
  STEP, LAPS, CAR_LENGTH, CAR_WIDTH, MAX_SPEED, BOOST_SPEED, OFFTRACK_SPEED,
  ACCEL, BRAKE, REVERSE_MAX, STEER_RATE, OFFTRACK_GRIP, COUNTDOWN_SECONDS,
  BOOST_PADS, BOOST_SECONDS, DRIVERS, FIELD_W, FIELD_H,
} from './config.js';
import { TRACK } from './track.js';

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_DONE = 'done';

export const EVENT_LAP = 1;
export const EVENT_BOOST = 2;
export const EVENT_FINISH = 4;

const COLLIDE_DIST = 32;
const BUMP_COOLDOWN = 0.35;
const DONE_DELAY_AFTER_PLAYER = 12;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

// Sample-index delta wrapped to +/-240 (half the 480-sample lap).
function sampleDelta(a, b) {
  let d = ((a - b) % 480 + 480) % 480;
  if (d > 240) d -= 480;
  return d;
}

function makeCar(driver, random) {
  const start = TRACK.pointAt(-driver.back);
  // Lateral offset: the normal to the heading.
  const nx = -Math.sin(start.heading);
  const ny = Math.cos(start.heading);
  return {
    name: driver.name,
    number: driver.number,
    color: driver.color,
    player: !!driver.player,
    x: start.x + nx * driver.side,
    y: start.y + ny * driver.side,
    heading: start.heading,
    speed: 0,
    sample: start.index,
    progress: -driver.back,
    lap: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: 0,
    totalTime: 0,
    finished: false,
    finishPos: 0,
    boostT: 0,
    offTrack: false,
    sliding: false,
    seenMid: false,
    lane: random.range(-22, 22),
    cap: 1,
  };
}

export function createWorld(random) {
  const cars = DRIVERS.map((d) => makeCar(d, random));
  const player = cars[0];
  const lapLength = TRACK.length;
  const padPoints = BOOST_PADS.map((f) => TRACK.pointAt(f * lapLength));

  const state = {
    phase: PHASE_COUNTDOWN,
    countdownT: COUNTDOWN_SECONDS,
    raceTime: 0,
    cars,
    lapLength,
    nextFinishPos: 1,
    playerFinishTime: -1,
  };

  function positionOf(car) {
    const ordered = [...cars].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishPos - b.finishPos;
      return b.progress - a.progress;
    });
    return ordered.indexOf(car) + 1;
  }

  // The autopilot every AI rival (and the playtest's player) drives with.
  function autopilot(car) {
    const look = car.offTrack ? 50 : 60 + Math.abs(car.speed) * 0.35;
    const target = TRACK.pointAt(car.progress + look);
    // Overtake: a rival just ahead shifts the target to the clear side.
    let shift = 0;
    for (const other of cars) {
      if (other === car) continue;
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const forward = dx * Math.cos(car.heading) + dy * Math.sin(car.heading);
      const lateral = -dx * Math.sin(car.heading) + dy * Math.cos(car.heading);
      if (forward > 0 && forward < 80 && Math.abs(lateral) < 40) {
        shift = lateral > 0 ? -34 : 34;
        break;
      }
    }
    const nx = -Math.sin(target.heading);
    const ny = Math.cos(target.heading);
    const tx = target.x + nx * (car.lane + shift);
    const ty = target.y + ny * (car.lane + shift);
    const diff = wrapAngle(Math.atan2(ty - car.y, tx - car.x) - car.heading);
    let steer = clamp(diff * 2.4, -1, 1);
    let throttle = 1;
    let brake = 0;
    if (Math.abs(diff) > 0.9 && car.speed > 150) {
      brake = 1;
      throttle = 0;
    } else {
      const far = TRACK.pointAt(car.progress + look * 2);
      const farDiff = wrapAngle(Math.atan2(far.y - car.y, far.x - car.x) - car.heading);
      if (Math.abs(farDiff) > 0.9 && car.speed > 190) {
        brake = 1;
        throttle = 0;
      }
    }
    // Spun around or facing the wrong way: reverse out of it.
    if (Math.abs(diff) > 2.2 && car.speed < 80) {
      brake = 1;
      throttle = 0;
      steer = -steer;
    }
    return { throttle, brake, steer };
  }

  // One car, one step. Returns true when this car hit a boost pad.
  function updateCar(car, drive, dt) {
    const grip = car.offTrack ? OFFTRACK_GRIP : 1;
    if (drive.throttle) {
      car.speed += ACCEL * grip * dt;
    }
    if (drive.brake) {
      if (car.speed > 5) car.speed -= BRAKE * dt;
      else car.speed -= ACCEL * 0.6 * dt;
    }
    if (!drive.throttle && !drive.brake) {
      car.speed -= car.speed * 0.45 * dt;
    }
    if (car.offTrack) car.speed -= car.speed * 0.6 * dt;

    const top = car.boostT > 0 ? BOOST_SPEED : car.offTrack ? OFFTRACK_SPEED : MAX_SPEED * car.cap;
    car.speed = clamp(car.speed, -REVERSE_MAX, top);

    const steerRate = STEER_RATE
      * Math.min(1, Math.max(0.25, Math.abs(car.speed) / 140))
      * (1 - 0.35 * Math.abs(car.speed) / MAX_SPEED)
      * grip;
    car.sliding = Math.abs(drive.steer) > 0.5 && Math.abs(car.speed) > 150;
    car.heading += drive.steer * steerRate * dt * (car.speed < 0 ? -1 : 1);

    car.x += Math.cos(car.heading) * car.speed * dt;
    car.y += Math.sin(car.heading) * car.speed * dt;

    // Field edge: clamp and halve the speed.
    if (car.x < 12) { car.x = 12; car.speed *= 0.5; }
    if (car.x > FIELD_W - 12) { car.x = FIELD_W - 12; car.speed *= 0.5; }
    if (car.y < 12) { car.y = 12; car.speed *= 0.5; }
    if (car.y > FIELD_H - 12) { car.y = FIELD_H - 12; car.speed *= 0.5; }

    const near = TRACK.nearestSample(car.x, car.y, car.sample);
    const delta = sampleDelta(near.index, car.sample);
    car.sample = near.index;
    car.progress += delta * TRACK.spacing;
    car.offTrack = near.dist > 52;

    if (car.boostT > 0) car.boostT = Math.max(0, car.boostT - dt);

    // Boost pads: within 52 px, only when not already boosting.
    let boosted = false;
    if (car.boostT <= 0) {
      for (const pad of padPoints) {
        const dx = pad.x - car.x;
        const dy = pad.y - car.y;
        if (dx * dx + dy * dy < 52 * 52) {
          car.boostT = BOOST_SECONDS;
          car.speed = Math.min(car.speed * 1.3 + 40, BOOST_SPEED);
          boosted = true;
          break;
        }
      }
    }
    return boosted;
  }

  // Car-car bumps: push apart, speed x0.96 at most once per 0.35 s per pair.
  const bumpCd = new Map();
  function collisions(dt) {
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i];
        const b = cars[j];
        const key = `${i}:${j}`;
        bumpCd.set(key, Math.max(0, (bumpCd.get(key) ?? 0) - dt));
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d >= COLLIDE_DIST || d === 0) continue;
        const push = (COLLIDE_DIST - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        if (bumpCd.get(key) <= 0) {
          a.speed *= 0.96;
          b.speed *= 0.96;
          bumpCd.set(key, BUMP_COOLDOWN);
        }
      }
    }
  }

  function step(dt, drive) {
    if (state.phase === PHASE_DONE) return 0;
    if (state.phase === PHASE_COUNTDOWN) {
      state.countdownT -= dt;
      if (state.countdownT <= 0) {
        state.countdownT = 0;
        state.phase = PHASE_RACE;
      }
      return 0;
    }

    state.raceTime += dt;
    let events = 0;

    // Rubber-banding: a rival far behind the player gets full pace, one far
    // ahead is reined in, the rest run at 93%.
    for (const car of cars) {
      if (car.player) {
        car.cap = 1;
        continue;
      }
      const gap = player.progress - car.progress;
      car.cap = gap > 400 ? 1.0 : gap < -400 ? 0.86 : 0.93;
    }

    for (const car of cars) {
      const d = car.player ? drive : autopilot(car);
      const boosted = updateCar(car, d, dt);
      if (car.player && boosted) events |= EVENT_BOOST;

      // Half-lap checkpoint: the lap only counts after passing it.
      const lapProgress = car.progress - car.lap * lapLength;
      if (lapProgress >= 0.45 * lapLength && lapProgress <= 0.55 * lapLength) {
        car.seenMid = true;
      }
      if (car.progress >= (car.lap + 1) * lapLength && car.seenMid) {
        car.lap += 1;
        const lapTime = state.raceTime - car.lapStart;
        car.lapTimes.push(lapTime);
        if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
        car.lapStart = state.raceTime;
        car.seenMid = false;
        if (car.player) events |= EVENT_LAP;
        if (car.lap >= LAPS && !car.finished) {
          car.finished = true;
          car.totalTime = state.raceTime;
          car.finishPos = state.nextFinishPos++;
          if (car.player) {
            events |= EVENT_FINISH;
            state.playerFinishTime = state.raceTime;
          }
        }
      }
    }

    collisions(dt);

    // The board closes when everyone finishes, or 12 s after the player does.
    const allFinished = cars.every((c) => c.finished);
    if (allFinished || (player.finished && state.raceTime - state.playerFinishTime >= DONE_DELAY_AFTER_PLAYER)) {
      state.phase = PHASE_DONE;
      // Unfinished cars take positions by progress; their time is the clock.
      const rest = cars.filter((c) => !c.finished).sort((a, b) => b.progress - a.progress);
      for (const car of rest) {
        car.finishPos = state.nextFinishPos++;
        car.totalTime = state.raceTime;
      }
    }
    return events;
  }

  return { state, step, autopilot, positionOf };
}

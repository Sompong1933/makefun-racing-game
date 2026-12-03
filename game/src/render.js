// Lantern Pass GP — canvas rendering: night scenery, the circuit, cars, HUD
// and panels. The scenery (sky, mountains, grass, track, lanterns) is
// pre-rendered once into an offscreen canvas; only cars, HUD and panels are
// drawn per frame. Nothing here uses Math.random — screenshots must repeat.

import {
  FIELD_W, FIELD_H, LAPS, CAR_LENGTH, CAR_WIDTH, BOOST_PADS,
  KMH_PER_PX, PALETTE,
} from './config.js';
import { createRandom } from './random.js';
import { TRACK } from './track.js';

export function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  const ms = Math.floor((s * 1000) % 1000);
  return `${m}:${String(sec).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ridge(ctx, random, baseY, amp, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, FIELD_H);
  ctx.lineTo(0, baseY);
  let x = 0;
  while (x < FIELD_W) {
    const w = 90 + random.next() * 130;
    const peak = baseY - random.next() * amp;
    ctx.lineTo(x + w / 2, peak);
    ctx.lineTo(x + w, baseY + random.next() * 12);
    x += w;
  }
  ctx.lineTo(FIELD_W, FIELD_H);
  ctx.closePath();
  ctx.fill();
}

function drawBackground() {
  const bg = document.createElement('canvas');
  bg.width = FIELD_W;
  bg.height = FIELD_H;
  const ctx = bg.getContext('2d');
  const P = PALETTE;

  // Night sky.
  const sky = ctx.createLinearGradient(0, 0, 0, FIELD_H);
  sky.addColorStop(0, P.skyTop);
  sky.addColorStop(1, P.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  // Stars (seeded, so every render matches).
  const stars = createRandom(20261202);
  for (let i = 0; i < 130; i++) {
    const x = stars.next() * FIELD_W;
    const y = stars.next() * 300;
    const r = 0.5 + stars.next() * 1.3;
    ctx.fillStyle = `rgba(238, 241, 245, ${0.35 + stars.next() * 0.55})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crescent moon, upper right.
  ctx.fillStyle = '#e8e4d8';
  ctx.beginPath();
  ctx.arc(1120, 84, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = P.skyTop;
  ctx.beginPath();
  ctx.arc(1134, 76, 30, 0, Math.PI * 2);
  ctx.fill();

  // Two mountain ridges across the top.
  ridge(ctx, createRandom(77), 96, 46, P.mountainFar);
  ridge(ctx, createRandom(78), 118, 34, P.mountainNear);

  // Grass below the ridges, with dark patches.
  ctx.fillStyle = P.grass;
  ctx.fillRect(0, 70, FIELD_W, FIELD_H - 70);
  const patches = createRandom(99);
  for (let i = 0; i < 46; i++) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.beginPath();
    ctx.ellipse(patches.next() * FIELD_W, 80 + patches.next() * (FIELD_H - 90),
      26 + patches.next() * 70, 14 + patches.next() * 34, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // The circuit: pale edge, asphalt, dashed gold centre line.
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(TRACK.xs[0], TRACK.ys[0]);
    for (let i = 1; i < TRACK.count; i++) ctx.lineTo(TRACK.xs[i], TRACK.ys[i]);
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  path();
  ctx.strokeStyle = P.edge;
  ctx.lineWidth = 112;
  ctx.stroke();
  path();
  ctx.strokeStyle = P.asphalt;
  ctx.lineWidth = 104;
  ctx.stroke();
  path();
  ctx.strokeStyle = P.centre;
  ctx.lineWidth = 3;
  ctx.setLineDash([18, 22]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Chequered start line: 2 rows x 8 columns of 14 px across the road.
  const s0 = TRACK.pointAt(0);
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.heading);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 8; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#eef1f5' : '#10141f';
      ctx.fillRect(-14 + row * 14, -56 + col * 14, 14, 14);
    }
  }
  ctx.restore();

  // Boost pads: three cyan chevrons each.
  for (const f of BOOST_PADS) {
    const p = TRACK.pointAt(f * TRACK.length);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.heading);
    ctx.strokeStyle = P.boost;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const off of [-20, 0, 20]) {
      ctx.beginPath();
      ctx.moveTo(off - 8, -14);
      ctx.lineTo(off + 6, 0);
      ctx.lineTo(off - 8, 14);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Lanterns every ~85 px on both edges: a warm dot and a radial glow.
  for (let d = 0; d < TRACK.length; d += 85) {
    const p = TRACK.pointAt(d);
    const nx = -Math.sin(p.heading);
    const ny = Math.cos(p.heading);
    for (const side of [-1, 1]) {
      const x = p.x + nx * 64 * side;
      const y = p.y + ny * 64 * side;
      const glow = ctx.createRadialGradient(x, y, 1, x, y, 20);
      glow.addColorStop(0, 'rgba(255, 176, 32, 0.4)');
      glow.addColorStop(1, 'rgba(255, 176, 32, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = P.lantern;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return bg;
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  // Headlight cone.
  ctx.fillStyle = 'rgba(255, 220, 120, 0.16)';
  ctx.beginPath();
  ctx.moveTo(CAR_LENGTH / 2, 0);
  ctx.lineTo(CAR_LENGTH / 2 + 52, -16);
  ctx.lineTo(CAR_LENGTH / 2 + 52, 16);
  ctx.closePath();
  ctx.fill();
  // Boost flame — deterministic flicker from sin(boostT * 47).
  if (car.boostT > 0) {
    const flame = 12 + 5 * Math.sin(car.boostT * 47);
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(-CAR_LENGTH / 2, 0);
    ctx.lineTo(-CAR_LENGTH / 2 - flame, -7);
    ctx.lineTo(-CAR_LENGTH / 2 - flame, 7);
    ctx.closePath();
    ctx.fill();
  }
  // Body, cockpit, nose stripe, number.
  rr(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 6);
  ctx.fillStyle = car.color;
  ctx.fill();
  ctx.strokeStyle = '#10141f';
  ctx.lineWidth = 2;
  ctx.stroke();
  rr(ctx, -6, -6, 12, 12, 4);
  ctx.fillStyle = 'rgba(16, 20, 31, 0.85)';
  ctx.fill();
  ctx.fillStyle = 'rgba(238, 241, 245, 0.9)';
  ctx.fillRect(CAR_LENGTH / 2 - 7, -2, 6, 4);
  ctx.fillStyle = '#10141f';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), -1, 1);
  ctx.restore();
}

function drawMinimap(ctx, world) {
  const boxX = 1036;
  const boxY = 588;
  const boxW = 208;
  const boxH = 116;
  ctx.fillStyle = 'rgba(16, 20, 31, 0.8)';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = 'rgba(238, 241, 245, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(boxX, boxY, boxW, boxH);
  const scale = Math.min((boxW - 16) / 1010, (boxH - 16) / 490);
  const ox = boxX + 8 + (boxW - 16 - 1010 * scale) / 2 - 120 * scale;
  const oy = boxY + 8 + (boxH - 16 - 490 * scale) / 2 - 120 * scale;
  ctx.beginPath();
  for (let i = 0; i <= TRACK.count; i++) {
    const k = i % TRACK.count;
    const x = ox + TRACK.xs[k] * scale;
    const y = oy + TRACK.ys[k] * scale;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = '#e8e4d8';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const car of world.state.cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function panel(ctx, w, h) {
  ctx.fillStyle = 'rgba(8, 10, 20, 0.72)';
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  const x = (FIELD_W - w) / 2;
  const y = (FIELD_H - h) / 2;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  return { x, y };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const bg = drawBackground();

  function draw(world, ui) {
    const state = world.state;
    const player = state.cars[0];
    const P = PALETTE;
    ctx.drawImage(bg, 0, 0);

    for (const car of state.cars) drawCar(ctx, car);

    const screen = ui.screen;
    if (screen === 'play' || screen === 'paused') {
      // HUD: lap, timer, speed, position, best lap, minimap.
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = P.text;
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`LAP ${Math.min(player.lap + 1, LAPS)}/${LAPS}`, 24, 46);
      ctx.textAlign = 'center';
      ctx.fillText(formatTime(state.raceTime), FIELD_W / 2, 46);
      ctx.textAlign = 'right';
      ctx.font = 'bold 44px sans-serif';
      ctx.fillText(String(Math.round(Math.abs(player.speed) * KMH_PER_PX)), FIELD_W - 24, 52);
      ctx.font = '16px sans-serif';
      ctx.fillText('km/h', FIELD_W - 24, 74);
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(`P ${world.positionOf(player)}/3`, FIELD_W - 24, 104);
      if (player.bestLap > 0) {
        ctx.textAlign = 'left';
        ctx.font = '18px sans-serif';
        ctx.fillText(`BEST ${formatTime(player.bestLap)}`, 24, FIELD_H - 20);
      }
      if (player.boostT > 0) {
        ctx.textAlign = 'center';
        ctx.font = 'bold 36px sans-serif';
        ctx.fillStyle = P.gold;
        ctx.fillText('BOOST!', FIELD_W / 2, 200);
        ctx.fillStyle = P.text;
      }
      drawMinimap(ctx, world);

      // Countdown numerals, then GO!
      if (state.phase === 'countdown') {
        ctx.textAlign = 'center';
        ctx.font = 'bold 110px sans-serif';
        ctx.fillStyle = P.gold;
        ctx.fillText(String(Math.ceil(state.countdownT)), FIELD_W / 2, FIELD_H / 2 + 40);
      } else if (state.phase === 'race' && state.raceTime < 0.8) {
        ctx.textAlign = 'center';
        ctx.font = 'bold 110px sans-serif';
        ctx.fillStyle = '#4ade80';
        ctx.fillText('GO!', FIELD_W / 2, FIELD_H / 2 + 40);
      }
    }

    if (screen === 'title') {
      const { x, y } = panel(ctx, 700, 300);
      ctx.textAlign = 'center';
      ctx.fillStyle = P.gold;
      ctx.font = 'bold 40px sans-serif';
      ctx.fillText('LANTERN PASS GP', FIELD_W / 2, y + 62);
      ctx.fillStyle = P.text;
      ctx.font = '18px sans-serif';
      ctx.fillText('A night race over the lantern-lit mountain pass.', FIELD_W / 2, y + 110);
      ctx.fillText('3 laps · 3 drivers · boost pads on the pass', FIELD_W / 2, y + 146);
      ctx.fillText('Arrows / WASD to drive · Space to start · P pause · M mute', FIELD_W / 2, y + 182);
      ctx.fillText('Press Space to race', FIELD_W / 2, y + 236);
      void x;
    }

    if (screen === 'paused') {
      const { y } = panel(ctx, 480, 180);
      ctx.textAlign = 'center';
      ctx.fillStyle = P.gold;
      ctx.font = 'bold 44px sans-serif';
      ctx.fillText('PAUSED', FIELD_W / 2, y + 80);
      ctx.fillStyle = P.text;
      ctx.font = '18px sans-serif';
      ctx.fillText('Press P to resume · M mute', FIELD_W / 2, y + 128);
    }

    if (screen === 'over') {
      const pos = world.positionOf(player);
      const { y } = panel(ctx, 700, 360);
      ctx.textAlign = 'center';
      ctx.fillStyle = P.gold;
      ctx.font = 'bold 40px sans-serif';
      ctx.fillText(pos === 1 ? 'You take the pass!' : 'Race over', FIELD_W / 2, y + 62);
      ctx.fillStyle = P.text;
      ctx.font = '20px sans-serif';
      ctx.fillText(`You finished P${pos} in ${formatTime(player.totalTime)}`, FIELD_W / 2, y + 106);
      ctx.font = '18px sans-serif';
      ctx.fillText(`Best lap ${formatTime(player.bestLap)}`, FIELD_W / 2, y + 140);
      const ordered = [...state.cars].sort((a, b) => a.finishPos - b.finishPos);
      let lineY = y + 182;
      for (const car of ordered) {
        ctx.fillText(`${car.name} #${car.number}: ${formatTime(car.totalTime)}`, FIELD_W / 2, lineY);
        lineY += 30;
      }
      ctx.fillStyle = P.gold;
      ctx.fillText('Press Space to race again', FIELD_W / 2, y + 316);
    }
  }

  return { draw };
}

// Nusa Skies boot and loop: fixed-step flight simulation, chase/cockpit
// cameras, title -> flying -> debrief phases, and deterministic ?shot=
// scenes the screenshot tool renders (cover, cockpit, low, final).
import { makePlane, stepFlight } from './flight-model.js';
import { makeMission, checkRing } from './missions.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';
import { drawScene } from './render.js';
import { drawHud } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const audio = makeAudio();

let plane = makePlane();
let mission = makeMission();
let phase = 'title'; // title | playing | paused | done
let camera = 'chase';
let time = 0;
let wasAirborne = false;

function reset() {
  plane = makePlane();
  mission = makeMission();
  phase = 'playing';
  camera = 'chase';
  wasAirborne = false;
  mission.startedAt = time;
  mission.messageUntil = time + 6;
}

const input = makeInput(canvas, {
  onGesture: () => audio.gesture(),
  onKey(code) {
    audio.gesture();
    if (code === 'Enter' && phase === 'title') reset();
    else if (code === 'KeyR' && phase !== 'title') reset();
    else if (code === 'KeyC') camera = camera === 'chase' ? 'cockpit' : 'chase';
    else if (code === 'KeyG') plane.gearDown = !plane.gearDown;
    else if (code === 'KeyP' && (phase === 'playing' || phase === 'paused')) {
      phase = phase === 'playing' ? 'paused' : 'playing';
    }
  },
});

// Deterministic screenshot scenes: real flight state, real renderer.
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  phase = 'playing';
  time = 42;
  mission.startedAt = 4;
  const place = (patch, missionPatch, cam, elapsed) => {
    Object.assign(plane, { airborne: true, gearDown: false }, patch);
    Object.assign(mission, missionPatch);
    mission.startedAt = time - elapsed;
    mission.messageUntil = time + 99;
    camera = cam;
  };
  if (shot === 'cover') {
    place({ x: -300, y: 272, z: 1620, heading: 0.02, pitch: 0.1, roll: -0.16, speed: 61, throttle: 0.84, fuel: 94 },
      { nextRing: 0, ringsHit: 0, score: 0, message: 'Airborne — climb to ring 1, gold arrow guides you' }, 'chase', 38);
  } else if (shot === 'cockpit') {
    place({ x: -1380, y: 372, z: 4020, heading: -0.05, pitch: 0.03, roll: 0.1, speed: 64, throttle: 0.78, fuel: 88 },
      { nextRing: 1, ringsHit: 1, score: 650, message: 'Ring 1/8 +650' }, 'cockpit', 84);
  } else if (shot === 'low') {
    place({ x: -3900, y: 410, z: 6120, heading: 0.28, pitch: 0.02, roll: 0.3, speed: 67, throttle: 0.8, fuel: 79 },
      { nextRing: 2, ringsHit: 2, score: 1320, message: 'Low over the island fields — ring 3 ahead' }, 'chase', 127);
  } else if (shot === 'final') {
    place({ x: 330, y: 145, z: 19280, heading: -0.1, pitch: -0.05, roll: 0.03, speed: 38, throttle: 0.3, fuel: 61, gearDown: true },
      { nextRing: 8, ringsHit: 8, score: 5210, message: 'Final approach — Tanjung Utara, gear down' }, 'chase', 402);
  }
}

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
}
addEventListener('resize', resize);
resize();

let last = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (phase === 'playing' && !shot) {
    accumulator += dt;
    const step = 1 / 60;
    while (accumulator >= step) {
      accumulator -= step;
      time += step;
      const controls = input.read();
      stepFlight(plane, controls, step, mission, time);
      if (checkRing(plane, mission, time)) audio.ring();
      if (wasAirborne && !plane.airborne && !plane.landed && !plane.crashed) audio.thud(plane.hull < 80);
      wasAirborne = plane.airborne;
      if ((plane.landed || plane.crashed) && phase === 'playing') {
        phase = 'done';
        if (!mission.finishedAt) mission.finishedAt = time;
        if (!plane.crashed) audio.fanfare();
      }
    }
    audio.update(plane.throttle, plane.speed, plane.stalled);
  } else if (!shot) {
    time += dt;
    plane.propAngle += dt * (phase === 'title' ? 3 : 1);
  }
  const w = canvas.width, h = canvas.height;
  const state = { plane, mission, phase, camera, time };
  drawScene(ctx, w, h, state);
  drawHud(ctx, w, h, state);
  status.textContent = `${phase}, altitude ${Math.round(plane.y)} metres, rings ${mission.ringsHit} of 8, score ${mission.score}`;
}
requestAnimationFrame(frame);

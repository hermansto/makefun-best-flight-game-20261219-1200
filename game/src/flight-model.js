// Arcade-but-honest flight model: throttle drives speed, speed makes lift,
// bank turns the nose, pitch trades speed for height, slow flight stalls,
// fuel burns, terrain hurts. Units: metres, seconds, knots on the HUD.
import { terrainHeight, START_RUNWAY, DEST_RUNWAY } from './terrain.js';
import { gradeLanding } from './missions.js';

export const KT = 1.94384; // m/s -> knots

export function makePlane() {
  return {
    x: START_RUNWAY.x, y: START_RUNWAY.elevation + 3, z: START_RUNWAY.z - 620,
    prevZ: START_RUNWAY.z - 620,
    heading: 0, pitch: 0, roll: 0,
    speed: 0, vy: 0, throttle: 0,
    fuel: 100, hull: 100,
    airborne: false, crashed: false, landed: false, stalled: false,
    gearDown: true, brake: false, propAngle: 0,
  };
}

export function stepFlight(plane, input, dt, mission, now) {
  if (plane.crashed || plane.landed) { plane.propAngle += dt * 2; return; }
  plane.prevZ = plane.z;

  // Throttle and engine.
  plane.throttle = clamp(plane.throttle + input.throttle * dt * 0.55, 0, 1);
  if (plane.fuel <= 0) plane.throttle = Math.max(0, plane.throttle - dt * 0.4);
  plane.fuel = Math.max(0, plane.fuel - plane.throttle * dt * 0.16);
  plane.propAngle += dt * (4 + plane.throttle * 55);

  // Controls bite harder with airspeed; the rudder still works on the roll.
  const authority = clamp(plane.speed / 42, 0.12, 1);
  plane.roll += (input.roll * 0.95 * authority - plane.roll) * Math.min(1, dt * 3.2);
  const pitchTarget = input.pitch * 0.42 * authority;
  plane.pitch += (pitchTarget - plane.pitch) * Math.min(1, dt * 2.4);

  // Banked turn: heading follows roll and speed, like a real wing.
  if (plane.airborne) {
    plane.heading += Math.tan(clamp(plane.roll, -1.1, 1.1)) * 9.81 / Math.max(18, plane.speed) * dt;
  } else if (plane.speed > 4) {
    plane.heading += input.roll * dt * 0.22; // nose-wheel steering
  }

  // Speed: thrust minus drag minus the climb bill.
  const thrust = plane.throttle * 15.5;
  const drag = 0.0016 * plane.speed * plane.speed + (plane.gearDown ? 0.35 : 0);
  const climbCost = Math.sin(plane.pitch) * 9.81 * (plane.airborne ? 1 : 0.25);
  plane.speed = Math.max(0, plane.speed + (thrust - drag - climbCost) * dt);
  if (input.brake && !plane.airborne) plane.speed = Math.max(0, plane.speed - 9 * dt);
  if (input.brake && plane.airborne) plane.speed = Math.max(16, plane.speed - 4 * dt);

  const ground = terrainHeight(plane.x, plane.z);
  const floorY = Math.max(ground, 0) + 3;

  if (!plane.airborne) {
    plane.y = floorY;
    plane.vy = 0;
    if (plane.speed > 27 && plane.pitch > 0.07) {
      plane.airborne = true;
      mission.message = 'Airborne — climb to ring 1, gold arrow guides you';
      mission.messageUntil = now + 3.5;
    }
  } else {
    const liftSpeed = 24; // below this the wing gives up
    plane.stalled = plane.speed < liftSpeed;
    const sink = plane.stalled ? (liftSpeed - plane.speed) * 0.55 : 0;
    const targetVy = Math.sin(plane.pitch) * plane.speed - sink
      + (plane.throttle - 0.45) * 2.2;
    plane.vy += (targetVy - plane.vy) * Math.min(1, dt * 1.8);
    plane.y += plane.vy * dt;
    if (plane.y <= floorY) touchDown(plane, mission, now, ground);
  }

  plane.x += Math.sin(plane.heading) * plane.speed * dt;
  plane.z += Math.cos(plane.heading) * plane.speed * dt;
  plane.y = Math.min(plane.y, 2400);
}

function touchDown(plane, mission, now, ground) {
  const sink = -plane.vy;
  const speedKt = plane.speed * KT;
  const onStart = onRunway(plane, START_RUNWAY);
  const onDest = onRunway(plane, DEST_RUNWAY);
  const inWater = ground < 1.5;
  plane.y = Math.max(ground, 0) + 3;
  plane.airborne = false;
  plane.pitch = Math.min(plane.pitch, 0.05);

  if (inWater && speedKt > 38 || sink > 9 || Math.abs(plane.roll) > 0.75 && speedKt > 55) {
    plane.crashed = true;
    plane.hull = 0;
    mission.message = inWater ? 'Ditched too fast — the sea wins' : 'Crashed — hull lost';
    mission.messageUntil = now + 99;
    return;
  }
  if (sink > 5) plane.hull = Math.max(5, plane.hull - (sink - 5) * 14);
  if (onDest && mission.nextRing >= 8 || onDest && speedKt < 30) {
    const align = Math.abs(wrapAngle(plane.heading - DEST_RUNWAY.heading)) * 57.3;
    const verdict = gradeLanding(sink, speedKt, align, true);
    mission.landingGrade = verdict.grade;
    mission.score += verdict.points + Math.round(plane.fuel) * 6 + Math.round(plane.hull) * 4;
    mission.finishedAt = now;
    plane.landed = true;
    mission.message = `${verdict.grade} +${verdict.points} — sortie complete`;
    mission.messageUntil = now + 99;
  } else if (onStart || onDest) {
    mission.message = 'Touchdown — throttle up to fly again';
    mission.messageUntil = now + 3;
  } else if (inWater) {
    plane.landed = true;
    mission.landingGrade = 'Gentle ditching';
    mission.message = 'Ditched gently — sortie over';
    mission.messageUntil = now + 99;
  } else {
    mission.message = 'Rough-field touchdown — roll out or throttle up';
    mission.messageUntil = now + 3;
    plane.speed *= 0.72;
  }
  plane.vy = 0;
}

export function onRunway(plane, rw) {
  const dx = plane.x - rw.x, dz = plane.z - rw.z;
  const along = dx * Math.sin(rw.heading) + dz * Math.cos(rw.heading);
  const across = dx * Math.cos(rw.heading) - dz * Math.sin(rw.heading);
  return Math.abs(along) < rw.length / 2 && Math.abs(across) < rw.width / 2;
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

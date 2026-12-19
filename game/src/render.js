// Canvas 2.5D renderer: a real perspective projection of the archipelago
// (terrain grid, runways, rings, clouds) with a big hand-drawn aircraft in
// chase view and a lit instrument panel in cockpit view. No assets, no
// network: every pixel is computed from terrain.js and the flight state.
import { terrainHeight, groundColour, START_RUNWAY, DEST_RUNWAY } from './terrain.js';
import { RINGS } from './missions.js';
import { clamp } from './flight-model.js';

const CLOUDS = [];
for (let i = 0; i < 90; i++) {
  const a = Math.sin(i * 127.1) * 43758.5453, b = Math.sin(i * 311.7) * 12543.123;
  CLOUDS.push({
    x: ((a - Math.floor(a)) - 0.5) * 26000,
    y: 900 + (b - Math.floor(b)) * 900,
    z: ((b * 7) % 1) * 26000 - 3000,
    s: 260 + (a % 1) * 420,
  });
}

function makeCamera(plane, mode) {
  const back = mode === 'cockpit' ? 2 : 46;
  const up = mode === 'cockpit' ? 4.5 : 15;
  return {
    x: plane.x - Math.sin(plane.heading) * back,
    y: plane.y + up,
    z: plane.z - Math.cos(plane.heading) * back,
    heading: plane.heading,
    pitch: plane.pitch * 0.5 - (mode === 'cockpit' ? 0.02 : 0.1),
    roll: plane.roll * (mode === 'cockpit' ? 0.85 : 0.42),
  };
}

function projector(cam, w, h) {
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const F = [Math.sin(cam.heading) * cp, sp, Math.cos(cam.heading) * cp];
  let R = [Math.cos(cam.heading), 0, -Math.sin(cam.heading)];
  let U = [F[1] * R[2] - F[2] * R[1], F[2] * R[0] - F[0] * R[2], F[0] * R[1] - F[1] * R[0]];
  const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
  const R2 = R.map((v, i) => v * cr - U[i] * sr);
  const U2 = R.map((v, i) => v * sr + U[i] * cr);
  R = R2; U = U2;
  const focal = h * 1.02;
  return (x, y, z) => {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const cz = dx * F[0] + dy * F[1] + dz * F[2];
    if (cz < 9) return null;
    const cx = dx * R[0] + dy * R[1] + dz * R[2];
    const cy = dx * U[0] + dy * U[1] + dz * U[2];
    return { x: w / 2 + (cx / cz) * focal, y: h / 2 - (cy / cz) * focal, z: cz, s: focal / cz };
  };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawScene(ctx, w, h, state) {
  const { plane, mission, camera, time } = state;
  const cam = makeCamera(plane, camera);
  const project = projector(cam, w, h);

  // Sky: dawn gradient, sun glow low in the west-northwest.
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#27407c'); sky.addColorStop(0.42, '#5d7fb8');
  sky.addColorStop(0.62, '#e8a56b'); sky.addColorStop(0.72, '#f7c98a');
  sky.addColorStop(1, '#2c5d8a');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  const sun = project(cam.x - 5200, 620, cam.z + 9000);
  if (sun) {
    const g = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, h * 0.55);
    g.addColorStop(0, 'rgba(255,236,190,0.95)');
    g.addColorStop(0.12, 'rgba(255,196,110,0.55)');
    g.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(sun.x, sun.y, h * 0.045, 0, 7); ctx.fill();
  }

  drawTerrain(ctx, w, h, cam, project);
  drawRunway(ctx, project, START_RUNWAY);
  drawRunway(ctx, project, DEST_RUNWAY);
  drawRings(ctx, project, mission, time, camera, h);
  drawClouds(ctx, project, cam);
  drawBirds(ctx, w, h, time);

  // Aircraft shadow on the ground, shrinking with altitude.
  const groundY = Math.max(terrainHeight(plane.x, plane.z), 0);
  const shadow = project(plane.x + 26, groundY + 1, plane.z + 10);
  if (shadow && camera === 'chase') {
    const alt = Math.max(0, plane.y - groundY);
    ctx.fillStyle = `rgba(10,24,40,${clamp(0.34 - alt / 2600, 0.05, 0.34)})`;
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, clamp(46 * shadow.s, 3, 90), clamp(13 * shadow.s, 1, 26), 0, 0, 7);
    ctx.fill();
  }

  if (camera === 'cockpit') drawCockpit(ctx, w, h, plane, time);
  else drawAircraft(ctx, w, h, plane, time);
}

function drawTerrain(ctx, w, h, cam, project) {
  const step = 205, extent = 21;
  const cx = Math.round(cam.x / step) * step, cz = Math.round(cam.z / step) * step;
  const cells = [];
  for (let i = -extent; i < extent; i++) {
    for (let j = -extent; j < extent; j++) {
      const x = cx + i * step, z = cz + j * step;
      const dx = x + step / 2 - cam.x, dz = z + step / 2 - cam.z;
      cells.push({ x, z, d: dx * dx + dz * dz });
    }
  }
  cells.sort((a, b) => b.d - a.d);
  for (const cell of cells) {
    const { x, z } = cell;
    const corners = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]];
    const heights = corners.map(([px, pz]) => terrainHeight(px, pz));
    const pts = corners.map(([px, pz], k) => project(px, Math.max(heights[k], 0), pz));
    if (pts.some(p => !p)) continue;
    if (pts.every(p => p.x < -80 || p.x > w + 80 || p.y < -80 || p.y > h + 80)) continue;
    const hMid = heights.reduce((a, b) => a + b, 0) / 4;
    const slope = clamp(1 - (heights[1] - heights[0]) / 260, 0.62, 1.18);
    poly(ctx, pts, groundColour(x + step / 2, z + step / 2, hMid, slope));
    const dist = Math.sqrt(cell.d);
    const fog = clamp((dist - 1800) / 3400, 0, 0.62);
    if (fog > 0.02) poly(ctx, pts, `rgba(244,183,138,${fog.toFixed(3)})`);
  }
}

function drawRunway(ctx, project, rw) {
  const sin = Math.sin(rw.heading), cos = Math.cos(rw.heading);
  const at = (along, across, lift = 1.2) => project(
    rw.x + sin * along + cos * across, rw.elevation + lift, rw.z + cos * along - sin * across);
  const L = rw.length / 2, W = rw.width / 2;
  const quad = [at(-L, -W), at(L, -W), at(L, W), at(-L, W)];
  if (quad.some(p => !p)) return;
  poly(ctx, quad, '#1f232b');
  // Threshold piano keys, centreline dashes, edge lines.
  for (let i = -3; i <= 3; i++) {
    const a = at(-L + 26, i * 8), b = at(-L + 92, i * 8), c = at(-L + 92, i * 8 + 4.6), d = at(-L + 26, i * 8 + 4.6);
    if (a && b && c && d) poly(ctx, [a, b, c, d], '#f2ead8');
    const a2 = at(L - 92, i * 8), b2 = at(L - 26, i * 8), c2 = at(L - 26, i * 8 + 4.6), d2 = at(L - 92, i * 8 + 4.6);
    if (a2 && b2 && c2 && d2) poly(ctx, [a2, b2, c2, d2], '#f2ead8');
  }
  for (let along = -L + 150; along < L - 150; along += 130) {
    const a = at(along, -2.4), b = at(along + 62, -2.4), c = at(along + 62, 2.4), d = at(along, 2.4);
    if (a && b && c && d) poly(ctx, [a, b, c, d], '#ffd76a');
  }
  ctx.strokeStyle = 'rgba(255,244,214,0.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); quad.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.stroke();
  // Approach lights: a string of gold dots leading in.
  for (let i = 1; i <= 6; i++) {
    const p = at(-L - i * 95, 0, 3);
    if (p) {
      ctx.fillStyle = '#ffcf5e';
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(3.2 * p.s, 1.2, 6), 0, 7); ctx.fill();
    }
  }
}

function drawRings(ctx, project, mission, time, camera, h) {
  const sorted = RINGS.map((ring, i) => ({ ring, i })).reverse();
  for (const { ring, i } of sorted) {
    const centre = project(ring.x, ring.y, ring.z);
    if (!centre) continue;
    const pts = [];
    for (let k = 0; k <= 44; k++) {
      const a = (k / 44) * Math.PI * 2;
      const p = project(ring.x + Math.cos(a) * ring.r, ring.y + Math.sin(a) * ring.r, ring.z);
      if (p) pts.push(p);
    }
    if (pts.length < 8) continue;
    const isNext = i === mission.nextRing;
    const done = i < mission.nextRing;
    ctx.save();
    ctx.beginPath();
    pts.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
    ctx.strokeStyle = done ? 'rgba(84,224,178,0.5)' : isNext ? '#ffc93e' : 'rgba(120,220,255,0.55)';
    ctx.lineWidth = clamp(ring.r * 0.09 * centre.s, 2, isNext ? 15 : 8);
    if (isNext) { ctx.shadowColor = '#ffb52e'; ctx.shadowBlur = 22 + Math.sin(time * 5) * 7; }
    ctx.stroke();
    ctx.restore();
    if (isNext) {
      // Beacon pillar so the target reads from kilometres away.
      const foot = project(ring.x, Math.max(terrainHeight(ring.x, ring.z), 0), ring.z);
      if (foot) {
        ctx.strokeStyle = 'rgba(255,201,62,0.4)'; ctx.lineWidth = 3;
        ctx.setLineDash([10, 12]);
        ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(foot.x, foot.y); ctx.stroke();
        ctx.setLineDash([]);
      }
      const labelY = centre.y + ring.r * centre.s + 34;
      if (camera !== 'cockpit' && labelY < h - 150) {
        ctx.fillStyle = '#fff2cf';
        ctx.font = `700 ${clamp(30 * centre.s, 13, 30)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(`RING ${i + 1}`, centre.x, labelY);
      }
    }
  }
}

function drawClouds(ctx, project, cam) {
  const near = CLOUDS
    .map(c => ({ c, d: (c.x - cam.x) ** 2 + (c.z - cam.z) ** 2 }))
    .sort((a, b) => b.d - a.d).slice(0, 42);
  for (const { c } of near) {
    const p = project(c.x, c.y, c.z);
    if (!p) continue;
    const s = c.s * p.s;
    if (s < 6) continue;
    ctx.fillStyle = 'rgba(255,240,224,0.82)';
    for (const [ox, oy, r] of [[0, 0, 1], [-0.62, 0.14, 0.66], [0.62, 0.12, 0.72], [0.1, -0.3, 0.62]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * s, p.y + oy * s * 0.42, s * r, s * r * 0.36, 0, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(214,150,120,0.35)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + s * 0.24, s * 0.92, s * 0.2, 0, 0, 7); ctx.fill();
  }
}

function drawBirds(ctx, w, h, time) {
  ctx.strokeStyle = 'rgba(30,42,66,0.75)'; ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const x = ((i * 173 + time * 26) % (w + 160)) - 80;
    const y = h * (0.2 + (i % 3) * 0.05) + Math.sin(time * 2 + i) * 6;
    const flap = Math.sin(time * 9 + i * 1.7) * 5;
    ctx.beginPath();
    ctx.moveTo(x - 11, y - flap); ctx.quadraticCurveTo(x, y + 4, x + 11, y - flap);
    ctx.stroke();
  }
}

// Big readable aircraft from behind-above: cream fuselage, red wing tips,
// teal stripes, spinning prop disc, lit tail beacon.
function drawAircraft(ctx, w, h, plane, time) {
  const s = Math.min(w, h) / 650;
  ctx.save();
  ctx.translate(w / 2, h * 0.68 - plane.pitch * h * 0.14);
  ctx.rotate(plane.roll * 0.82);
  ctx.scale(s, s);
  // Propeller blur at the nose (far end, top of frame).
  ctx.fillStyle = 'rgba(240,240,235,0.28)';
  ctx.beginPath(); ctx.ellipse(0, -148, 88, 15, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(60,60,66,0.55)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, -148, 88, 15, 0, 0, 7); ctx.stroke();
  const pa = plane.propAngle;
  ctx.strokeStyle = 'rgba(40,36,32,0.8)'; ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(Math.cos(pa) * -82, -148 + Math.sin(pa) * -13);
  ctx.lineTo(Math.cos(pa) * 82, -148 + Math.sin(pa) * 13);
  ctx.stroke();
  // Main wing.
  const wing = [[-252, -28], [-238, 26], [-52, 44], [52, 44], [238, 26], [252, -28], [60, -58], [-60, -58]];
  poly(ctx, wing.map(([x, y]) => ({ x, y })), '#f3e7cf');
  poly(ctx, [[-252, -28], [-196, -40], [-190, 22], [-238, 26]].map(([x, y]) => ({ x, y })), '#c93b2e');
  poly(ctx, [[252, -28], [196, -40], [190, 22], [238, 26]].map(([x, y]) => ({ x, y })), '#c93b2e');
  poly(ctx, [[-150, -50], [-128, -52], [-124, 34], [-148, 32]].map(([x, y]) => ({ x, y })), '#17808a');
  poly(ctx, [[150, -50], [128, -52], [124, 34], [148, 32]].map(([x, y]) => ({ x, y })), '#17808a');
  // Roundels.
  for (const x of [-168, 168]) {
    ctx.fillStyle = '#c93b2e'; ctx.beginPath(); ctx.arc(x, -6, 21, 0, 7); ctx.fill();
    ctx.fillStyle = '#f7f1e2'; ctx.beginPath(); ctx.arc(x, -6, 13, 0, 7); ctx.fill();
    ctx.fillStyle = '#17808a'; ctx.beginPath(); ctx.arc(x, -6, 6.5, 0, 7); ctx.fill();
  }
  // Fuselage.
  const body = [[0, -162], [26, -128], [34, -60], [36, 30], [26, 118], [12, 152], [-12, 152], [-26, 118], [-36, 30], [-34, -60], [-26, -128]];
  poly(ctx, body.map(([x, y]) => ({ x, y })), '#f7ecd4');
  poly(ctx, [[-36, 6], [36, 6], [34, 34], [-34, 34]].map(([x, y]) => ({ x, y })), '#c93b2e');
  // Canopy.
  ctx.fillStyle = '#1d3d5c';
  ctx.beginPath(); ctx.ellipse(0, -62, 24, 52, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(160,215,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-7, -84, 9, 26, -0.25, 0, 7); ctx.fill();
  // Tailplane + fin.
  poly(ctx, [[-118, 128], [-104, 158], [-24, 150], [24, 150], [104, 158], [118, 128], [30, 112], [-30, 112]].map(([x, y]) => ({ x, y })), '#f3e7cf');
  poly(ctx, [[-118, 128], [-86, 120], [-82, 152], [-104, 158]].map(([x, y]) => ({ x, y })), '#c93b2e');
  poly(ctx, [[118, 128], [86, 120], [82, 152], [104, 158]].map(([x, y]) => ({ x, y })), '#c93b2e');
  poly(ctx, [[-7, 92], [7, 92], [10, 158], [-10, 158]].map(([x, y]) => ({ x, y })), '#17808a');
  // Gear + beacon.
  if (plane.gearDown) {
    ctx.strokeStyle = '#2c2f36'; ctx.lineWidth = 8;
    for (const x of [-58, 58]) {
      ctx.beginPath(); ctx.moveTo(x * 0.6, 34); ctx.lineTo(x, 76); ctx.stroke();
      ctx.fillStyle = '#22252b'; ctx.beginPath(); ctx.ellipse(x, 92, 18, 26, 0, 0, 7); ctx.fill();
    }
  }
  if (Math.sin(time * 6) > 0.2) {
    ctx.fillStyle = '#ff4b3e';
    ctx.beginPath(); ctx.arc(0, 156, 7, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function drawCockpit(ctx, w, h, plane, time) {
  const s = Math.min(w, h) / 470;
  // Nose + prop arc.
  ctx.save();
  ctx.translate(w / 2, h * 0.86); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(240,240,235,0.13)';
  ctx.beginPath(); ctx.ellipse(0, -120, 195, 195, 0, 0, 7); ctx.fill();
  poly(ctx, [[-54, 60], [-34, -118], [34, -118], [54, 60]].map(([x, y]) => ({ x, y })), '#e9dcbf');
  poly(ctx, [[-52, -38], [52, -38], [58, 8], [-58, 8]].map(([x, y]) => ({ x, y })), '#c93b2e');
  ctx.restore();
  // Dashboard.
  const dashY = h * 0.74;
  const grad = ctx.createLinearGradient(0, dashY, 0, h);
  grad.addColorStop(0, '#232833'); grad.addColorStop(1, '#10141c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, h); ctx.lineTo(0, dashY + 26);
  ctx.quadraticCurveTo(w / 2, dashY - 44, w, dashY + 26);
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3d4658'; ctx.lineWidth = 3; ctx.stroke();
  // Lit gauges: airspeed, artificial horizon, altimeter, heading.
  const gy = h * 0.875, gr = Math.min(w, h) * 0.085;
  gauge(ctx, w * 0.3, gy, gr, 'KT', plane.speed * 1.94384 / 180);
  gauge(ctx, w * 0.7, gy, gr, 'ALT', clamp(plane.y / 1600, 0, 1));
  horizonGauge(ctx, w * 0.5, gy, gr * 1.12, plane);
  gauge(ctx, w * 0.14, gy, gr * 0.8, 'FUEL', plane.fuel / 100);
  gauge(ctx, w * 0.86, gy, gr * 0.8, 'THR', plane.throttle);
  // Yoke.
  ctx.save();
  ctx.translate(w / 2, h * 1.0); ctx.rotate(plane.roll * 0.9);
  ctx.strokeStyle = '#0c0f14'; ctx.lineWidth = 17;
  ctx.beginPath(); ctx.arc(0, 0, Math.min(w, h) * 0.17, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
  ctx.restore();
  if (Math.sin(time * 6) > 0.2) {
    ctx.fillStyle = '#ff4b3e';
    ctx.beginPath(); ctx.arc(w * 0.5, dashY + 8, 5, 0, 7); ctx.fill();
  }
}

function gauge(ctx, x, y, r, label, frac) {
  ctx.fillStyle = '#0d1420';
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#8fd8ff'; ctx.lineWidth = 2.5; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i > 8 ? '#ff7a5c' : '#cfe9ff'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
    ctx.lineTo(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = '#ffc93e'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78); ctx.stroke();
  ctx.fillStyle = '#eaf6ff';
  ctx.font = `700 ${r * 0.34}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r * 0.58);
}

function horizonGauge(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-plane.roll);
  ctx.fillStyle = '#3f7fc4'; ctx.fillRect(-r * 1.5, -r * 1.5 + plane.pitch * r * 1.4, r * 3, r * 1.5);
  ctx.fillStyle = '#8a5a33'; ctx.fillRect(-r * 1.5, plane.pitch * r * 1.4, r * 3, r * 1.5);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-r, plane.pitch * r * 1.4); ctx.lineTo(r, plane.pitch * r * 1.4); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#8fd8ff'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#ffc93e'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.16, y); ctx.lineTo(x, y + r * 0.14);
  ctx.lineTo(x + r * 0.16, y); ctx.lineTo(x + r * 0.55, y); ctx.stroke();
}

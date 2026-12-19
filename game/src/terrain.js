// Deterministic archipelago terrain: sea, beaches, rice terraces,
// forest and volcanoes from a fixed set of island cones plus value noise.
// The same height function drives rendering, ground collision and landing,
// so what the pilot sees is exactly what the wheels touch.

export const SEA_LEVEL = 0;

const ISLANDS = [
  { x: 0, z: 0, r: 2600, h: 150 },        // home island, start runway
  { x: -3400, z: 5200, r: 3000, h: 420 }, // rice island west
  { x: 2600, z: 8600, r: 3400, h: 780 },  // volcano island
  { x: -1800, z: 12800, r: 2800, h: 300 },
  { x: 3200, z: 16200, r: 3200, h: 520 },
  { x: 0, z: 20500, r: 3000, h: 170 },    // destination island
  { x: -6200, z: 9800, r: 2400, h: 260 },
  { x: 6800, z: 4200, r: 2600, h: 340 },
  { x: 5600, z: 19800, r: 2200, h: 240 },
  { x: -5600, z: 18600, r: 2600, h: 460 },
];

function hash2(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

export function valueNoise(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

export function terrainHeight(x, z) {
  let h = -26; // open sea floor
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dz = z - isle.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < isle.r) {
      const t = 1 - d / isle.r;
      const cone = Math.pow(t, 1.55) * isle.h;
      const rough = (valueNoise(x, z, 520) - 0.5) * 90 * t
        + (valueNoise(x, z, 150) - 0.5) * 26 * t;
      h = Math.max(h, cone + rough - 14);
    }
  }
  // Flatten pads under both runways so take-off and landing are fair.
  h = flattenPad(h, x, z, START_RUNWAY);
  h = flattenPad(h, x, z, DEST_RUNWAY);
  return h;
}

function flattenPad(h, x, z, rw) {
  const dx = x - rw.x, dz = z - rw.z;
  const along = dx * Math.sin(rw.heading) + dz * Math.cos(rw.heading);
  const across = dx * Math.cos(rw.heading) - dz * Math.sin(rw.heading);
  const da = Math.max(0, Math.abs(along) - rw.length / 2);
  const dc = Math.max(0, Math.abs(across) - rw.width * 1.6);
  const d = Math.sqrt(da * da + dc * dc);
  if (d > 700) return h;
  const t = Math.min(1, d / 700);
  const s = t * t * (3 - 2 * t);
  return rw.elevation * (1 - s) + h * s;
}

export const START_RUNWAY = { x: 0, z: -600, heading: 0, length: 1500, width: 104, elevation: 22, name: 'Pantai Selatan' };
export const DEST_RUNWAY = { x: 0, z: 20500, heading: 0, length: 1500, width: 104, elevation: 26, name: 'Tanjung Utara' };

// Colour of one ground patch, by height and land use. Rice terraces get a
// chequer of greens and flooded gold on gentle low land; a river ribbon
// winds down the rice island; rock and ash crown the volcano.
export function groundColour(x, z, h, shade) {
  let r, g, b;
  if (h < 1.5) { // sea, lighter near shore
    const t = Math.min(1, Math.max(0, (h + 26) / 27.5));
    r = 18 + 40 * t; g = 92 + 70 * t; b = 150 + 55 * t;
  } else if (h < 9) { r = 232; g = 205; b = 150; } // sand beach
  else if (h < 300) {
    const fx = Math.floor(x / 205), fz = Math.floor(z / 205);
    const field = hash2(fx, fz);
    const river = Math.abs(x - (-3400 + Math.sin(z / 900) * 700)) < 85 && z > 3400 && z < 7200;
    if (river) { r = 46; g = 140; b = 190; }
    else if (field < 0.42) { r = 82; g = 164; b = 70; }        // young rice
    else if (field < 0.72) { r = 116; g = 184; b = 82; }       // bright paddy
    else if (field < 0.88) { r = 178; g = 176; b = 94; }       // flooded gold
    else { r = 62; g = 138; b = 66; }                          // fallow green
    if (valueNoise(x, z, 260) > 0.72) { r = 48; g = 116; b = 58; } // tree clumps
    const lift = 0.92 + Math.min(0.16, h / 700);
    r *= lift; g *= lift; b *= lift;
  } else if (h < 430) { r = 44; g = 116; b = 60; }    // rainforest
  else if (h < 560) { r = 96; g = 102; b = 84; }      // rocky slopes
  else { r = 128; g = 116; b = 108; }                 // volcanic ash
  const warm = 1.06; // low sun warms everything it touches
  return `rgb(${Math.min(255, r * shade * warm) | 0},${Math.min(255, g * shade) | 0},${Math.min(255, b * shade * 0.94) | 0})`;
}

export function isWater(x, z) { return terrainHeight(x, z) < 1.5; }

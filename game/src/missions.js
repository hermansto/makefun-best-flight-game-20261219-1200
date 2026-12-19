// The sortie: eight glowing target rings threading the archipelago from
// the home runway to the destination runway, then a judged landing.
// Ring order matters; the HUD arrow always points at the next ring.

export const RINGS = [
  { x: 0, y: 260, z: 2400, r: 120 },
  { x: -1500, y: 380, z: 4700, r: 115 },
  { x: -3400, y: 520, z: 7000, r: 110 },
  { x: -600, y: 700, z: 9200, r: 110 },
  { x: 2600, y: 980, z: 11400, r: 115 },
  { x: 1400, y: 640, z: 14000, r: 110 },
  { x: -900, y: 460, z: 16600, r: 115 },
  { x: 0, y: 340, z: 18800, r: 125 },
];

export function makeMission() {
  return {
    nextRing: 0,
    ringsHit: 0,
    score: 0,
    startedAt: 0,
    finishedAt: 0,
    landingGrade: '',
    message: 'Throttle up (W), rotate at 55 kt, follow the gold arrow',
    messageUntil: 0,
  };
}

// A ring counts when the aircraft crosses its plane inside the hoop.
export function checkRing(plane, mission, now) {
  const ring = RINGS[mission.nextRing];
  if (!ring) return false;
  const dz = plane.z - ring.z;
  const crossed = plane.prevZ < ring.z && dz >= 0 || plane.prevZ > ring.z && dz <= 0;
  if (!crossed) return false;
  const dx = plane.x - ring.x, dy = plane.y - ring.y;
  if (dx * dx + dy * dy <= ring.r * ring.r) {
    mission.nextRing++;
    mission.ringsHit++;
    const centred = 1 - Math.sqrt(dx * dx + dy * dy) / ring.r;
    const points = 400 + Math.round(centred * 300);
    mission.score += points;
    mission.message = mission.nextRing >= RINGS.length
      ? `Ring ${mission.ringsHit}/${RINGS.length} +${points} — land at Tanjung Utara`
      : `Ring ${mission.ringsHit}/${RINGS.length} +${points}`;
    mission.messageUntil = now + 3.2;
    return true;
  }
  mission.message = 'Ring missed — circle back through the gold hoop';
  mission.messageUntil = now + 3.2;
  return false;
}

export function gradeLanding(sinkRate, speedKt, alignmentDeg, onRunway) {
  if (!onRunway) return { grade: 'Off-runway arrival', points: 150 };
  if (sinkRate < 2.2 && speedKt < 72 && alignmentDeg < 8) return { grade: 'Butter landing', points: 1500 };
  if (sinkRate < 4.5 && speedKt < 88 && alignmentDeg < 15) return { grade: 'Firm but fair', points: 900 };
  return { grade: 'Heavy arrival', points: 400 };
}

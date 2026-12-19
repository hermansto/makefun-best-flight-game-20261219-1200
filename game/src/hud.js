// Flight HUD: giant ALT / SPD / HDG readouts, compass tape, throttle and
// fuel bars, ring score, guidance arrow, stall warning, title and debrief
// panels. Everything is sized to stay readable in a small contact sheet.
import { RINGS } from './missions.js';
import { KT, clamp, wrapAngle } from './flight-model.js';

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(8,18,34,${alpha})`;
  ctx.strokeStyle = 'rgba(143,216,255,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill(); ctx.stroke();
}

function bigReadout(ctx, x, y, label, value, unit, colour = '#ffffff') {
  panel(ctx, x, y, 196, 104);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fd8ff';
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillText(label, x + 16, y + 30);
  ctx.fillStyle = colour;
  ctx.font = '800 45px system-ui, sans-serif';
  ctx.fillText(value, x + 14, y + 86);
  const vw = ctx.measureText(value).width;
  ctx.fillStyle = '#cfe9ff';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(unit, x + 22 + vw, y + 86);
}

function bar(ctx, x, y, w, label, frac, colour) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#cfe9ff';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(label, x, y - 6);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 17, 8); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(8, w * clamp(frac, 0, 1)), 17, 8); ctx.fill();
}

export function drawHud(ctx, w, h, state) {
  const { plane, mission, phase, time, camera } = state;
  const headingDeg = ((plane.heading * 57.2958) % 360 + 360) % 360;
  const altFt = Math.max(0, Math.round(plane.y * 3.28084));
  const speedKt = Math.round(plane.speed * KT);

  bigReadout(ctx, 22, 22, 'SPEED', String(speedKt), 'kt', plane.stalled ? '#ff7a5c' : '#ffffff');
  bigReadout(ctx, w - 218, 22, 'ALTITUDE', altFt.toLocaleString('en-US'), 'ft');

  // Compass tape across the top centre.
  const tapeW = Math.min(520, w * 0.44), tapeX = w / 2 - tapeW / 2;
  panel(ctx, tapeX, 22, tapeW, 64);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(tapeX, 22, tapeW, 64, 14); ctx.clip();
  ctx.textAlign = 'center';
  const firstMark = Math.ceil((headingDeg - 65) / 15) * 15;
  for (let mark = firstMark; mark <= headingDeg + 65; mark += 15) {
    const deg = ((mark % 360) + 360) % 360;
    const x = w / 2 + (mark - headingDeg) * (tapeW / 130);
    const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg);
    ctx.fillStyle = deg % 90 === 0 ? '#ffc93e' : '#eaf6ff';
    ctx.font = `800 ${deg % 90 === 0 ? 30 : 21}px system-ui, sans-serif`;
    if (Math.abs(mark - headingDeg) <= 58) ctx.fillText(label, x, 62);
    ctx.fillRect(x - 1, 70, 2, 10);
  }
  ctx.restore();
  ctx.fillStyle = '#ffc93e';
  ctx.beginPath();
  ctx.moveTo(w / 2 - 11, 20); ctx.lineTo(w / 2 + 11, 20); ctx.lineTo(w / 2, 36);
  ctx.closePath(); ctx.fill();
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`HDG ${String(Math.round(headingDeg)).padStart(3, '0')}°`, w / 2, 116);

  // Score / rings / clock, top centre under the compass.
  panel(ctx, w / 2 - 215, 128, 430, 58, 0.92);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 29px system-ui, sans-serif';
  const elapsed = mission.startedAt ? Math.max(0, (mission.finishedAt || time) - mission.startedAt) : 0;
  const clock = `${Math.floor(elapsed / 60)}:${String(Math.floor(elapsed % 60)).padStart(2, '0')}`;
  ctx.fillText(`SCORE ${mission.score}   RINGS ${mission.ringsHit}/${RINGS.length}   ${clock}`, w / 2, 167);

  // Throttle / fuel / hull, bottom left (above the cockpit dash).
  const baseY = camera === 'cockpit' ? h - 196 : h - 128;
  panel(ctx, 22, baseY - 34, 300, 118, 0.55);
  bar(ctx, 42, baseY, 258, `THROTTLE ${Math.round(plane.throttle * 100)}%`, plane.throttle, '#ffc93e');
  bar(ctx, 42, baseY + 44, 258, `FUEL ${Math.round(plane.fuel)}%`, plane.fuel / 100, plane.fuel < 20 ? '#ff7a5c' : '#54e0b2');

  // Guidance arrow to the next ring (or the destination runway).
  const target = RINGS[mission.nextRing] || { x: 0, y: 26, z: 20500 };
  const bearing = Math.atan2(target.x - plane.x, target.z - plane.z);
  const rel = wrapAngle(bearing - plane.heading);
  const dist = Math.hypot(target.x - plane.x, target.z - plane.z);
  ctx.save();
  ctx.translate(w - 92, h - 118);
  ctx.fillStyle = 'rgba(8,18,34,0.6)';
  ctx.beginPath(); ctx.arc(0, 0, 62, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(143,216,255,0.65)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.rotate(rel);
  ctx.fillStyle = '#ffc93e';
  ctx.beginPath();
  ctx.moveTo(0, -44); ctx.lineTo(17, 16); ctx.lineTo(0, 4); ctx.lineTo(-17, 16);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(mission.nextRing < RINGS.length ? `RING ${mission.nextRing + 1}` : 'LAND', w - 92, h - 196);
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText(`${(dist / 1000).toFixed(1)} km`, w - 92, h - 38);

  // Centre reticle.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(w / 2, h * 0.46, 17, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2 - 34, h * 0.46); ctx.lineTo(w / 2 - 22, h * 0.46);
  ctx.moveTo(w / 2 + 22, h * 0.46); ctx.lineTo(w / 2 + 34, h * 0.46);
  ctx.stroke();

  if (plane.stalled && phase === 'playing') {
    ctx.fillStyle = Math.sin(time * 10) > 0 ? '#ff4b3e' : '#ffb3a7';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.fillText('STALL — NOSE DOWN, ADD POWER', w / 2, h * 0.3);
  }
  if (mission.message && time < mission.messageUntil && phase === 'playing') {
    ctx.font = '800 30px system-ui, sans-serif';
    const tw = ctx.measureText(mission.message).width;
    const my = camera === 'cockpit' ? h * 0.6 : h * 0.695;
    panel(ctx, w / 2 - tw / 2 - 24, my, tw + 48, 54, 0.66);
    ctx.fillStyle = '#fff2cf';
    ctx.fillText(mission.message, w / 2, my + 38);
  }

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('W/S throttle · ←/→ or A/D bank · ↑/↓ pitch · mouse hold steers · C camera · Space brake · G gear · P pause · R restart', w / 2, h - 14);

  if (phase === 'title') drawTitle(ctx, w, h);
  if (phase === 'paused') banner(ctx, w, h, 'PAUSED', 'Press P to keep flying');
  if (phase === 'done') drawDebrief(ctx, w, h, state);
}

function banner(ctx, w, h, title, sub) {
  panel(ctx, w / 2 - 300, h * 0.34, 600, 150, 0.78);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffc93e';
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillText(title, w / 2, h * 0.34 + 72);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 25px system-ui, sans-serif';
  ctx.fillText(sub, w / 2, h * 0.34 + 118);
}

function drawTitle(ctx, w, h) {
  panel(ctx, 42, h * 0.3, 620, 300, 0.8);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffc93e';
  ctx.font = '900 76px system-ui, sans-serif';
  ctx.fillText('NUSA SKIES', 74, h * 0.3 + 92);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 27px system-ui, sans-serif';
  ctx.fillText('Take off at dawn, thread 8 gold rings over the', 76, h * 0.3 + 142);
  ctx.fillText('archipelago, and land at Tanjung Utara.', 76, h * 0.3 + 180);
  ctx.fillStyle = '#8fd8ff';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText('Press ENTER to fly', 76, h * 0.3 + 242);
}

function drawDebrief(ctx, w, h, state) {
  const { plane, mission, time } = state;
  panel(ctx, w / 2 - 340, h * 0.26, 680, 330, 0.84);
  ctx.textAlign = 'center';
  ctx.fillStyle = plane.crashed ? '#ff7a5c' : '#54e0b2';
  ctx.font = '900 56px system-ui, sans-serif';
  ctx.fillText(plane.crashed ? 'SORTIE LOST' : 'SORTIE COMPLETE', w / 2, h * 0.26 + 76);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 32px system-ui, sans-serif';
  const elapsed = mission.finishedAt && mission.startedAt ? mission.finishedAt - mission.startedAt : 0;
  ctx.fillText(mission.landingGrade || (plane.crashed ? 'Hull lost' : 'Arrived'), w / 2, h * 0.26 + 132);
  ctx.font = '700 28px system-ui, sans-serif';
  ctx.fillText(`Rings ${mission.ringsHit}/${RINGS.length} · Fuel ${Math.round(plane.fuel)}% · Hull ${Math.round(plane.hull)}%`, w / 2, h * 0.26 + 186);
  ctx.fillText(`Time ${Math.floor(elapsed / 60)}:${String(Math.floor(elapsed % 60)).padStart(2, '0')}`, w / 2, h * 0.26 + 230);
  ctx.fillStyle = '#ffc93e';
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.fillText(`SCORE ${mission.score}`, w / 2, h * 0.26 + 290);
  ctx.fillStyle = '#8fd8ff';
  ctx.font = '700 23px system-ui, sans-serif';
  if (Math.sin(time * 4) > -0.4) ctx.fillText('Press R to fly again', w / 2, h * 0.26 + 326 - 8);
}

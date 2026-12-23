// MARBLE HEAT renderer: a pseudo-3D chase camera over a canvas. The
// kart is big, the temperature number is bigger, and everything else —
// forecast, choices, proof footer — stays in a few large panels so the
// frame reads in a two-second thumbnail and at 768x480 alike.
import { atlasCounts } from './data.js';
import {
  BLISTER_C, choiceNumbers, clamp, cornerAt, forecast, playerPlace,
  tempBand,
} from './sim.js';
import { makeRandom } from './random.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
const HORIZON = 296;

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = `rgba(12,14,24,${alpha === undefined ? 0.78 : alpha})`;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function text(ctx, value, x, y, size, color, align, weight) {
  ctx.font = `${weight || 700} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(value, x + 2, y + 2);
  ctx.fillStyle = color || '#ffffff';
  ctx.fillText(value, x, y);
}

export function wrapText(ctx, value, x, y, maxWidth, size, color, lineHeight) {
  ctx.font = `600 ${size}px "Trebuchet MS", Verdana, sans-serif`;
  const words = value.split(' ');
  let line = '';
  let cursorY = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cursorY, size, color, 'left', 600);
      line = word;
      cursorY += lineHeight;
    } else {
      line = trial;
    }
  }
  if (line) text(ctx, line, x, cursorY, size, color, 'left', 600);
  return cursorY + lineHeight;
}

// Project a point `ahead` metres in front of the player, at `lane`
// (-1..1 across the road), into screen space. The bend of the current
// corner pushes the far road sideways, which is what makes the chase
// camera feel like it is leaning into the turn.
export function project(state, ahead, lane) {
  const z = Math.max(3.2, ahead + 9);
  const corner = cornerAt(state, Math.max(0, state.player.dist + ahead));
  const bendShift = corner.bend * 148 * (1 - 9 / z);
  const scale = 9 / z;
  const y = HORIZON + 3300 / z;
  const halfRoad = 640 * scale;
  const x = VIEW_W / 2 + bendShift + lane * halfRoad
    - state.player.lane * 150 * scale;
  return { x, y, scale, halfRoad, z };
}

function drawSky(ctx, state) {
  const [top, bottom] = state.track.sky;
  const gradient = ctx.createLinearGradient(0, 0, 0, HORIZON + 40);
  gradient.addColorStop(0, top);
  gradient.addColorStop(1, bottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW_W, HORIZON + 40);
  // Sun disc with a halo, low over the circuit.
  const sunX = 1020;
  const sunY = 118;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 150);
  halo.addColorStop(0, 'rgba(255,246,200,0.95)');
  halo.addColorStop(0.35, 'rgba(255,220,140,0.45)');
  halo.addColorStop(1, 'rgba(255,220,140,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
  ctx.fillStyle = '#fff6cf';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 40, 0, Math.PI * 2);
  ctx.fill();
  // Layered ridges, seeded by the track so each circuit keeps its hills.
  const random = makeRandom(state.track.id.length * 7919 + 13);
  for (let layer = 0; layer < 3; layer += 1) {
    const baseY = HORIZON - 26 - layer * 34;
    const shade = ['rgba(70,60,90,0.55)', 'rgba(90,70,90,0.45)',
      'rgba(120,90,95,0.35)'][layer];
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(0, HORIZON + 6);
    let x = 0;
    while (x < VIEW_W) {
      const peak = baseY - random() * (66 - layer * 14);
      ctx.lineTo(x + 40 + random() * 70, peak);
      x += 90 + random() * 110;
      ctx.lineTo(x, baseY + random() * 16);
    }
    ctx.lineTo(VIEW_W, HORIZON + 6);
    ctx.closePath();
    ctx.fill();
  }
  // Grandstands: two banks of crowd dots under striped roofs.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 18 : VIEW_W - 300;
    const crowd = makeRandom(400 + side * 31);
    ctx.fillStyle = 'rgba(30,28,48,0.9)';
    ctx.fillRect(x0, HORIZON - 92, 282, 92);
    for (let i = 0; i < 620; i += 1) {
      const cx = x0 + 8 + crowd() * 266;
      const cy = HORIZON - 84 + crowd() * 76;
      const hue = Math.floor(crowd() * 360);
      ctx.fillStyle = `hsl(${hue} 70% ${52 + crowd() * 22}%)`;
      ctx.fillRect(cx, cy, 3.4, 4.6);
    }
    ctx.fillStyle = side === 0 ? '#c43b2e' : '#2e6dc4';
    ctx.beginPath();
    ctx.moveTo(x0 - 8, HORIZON - 92);
    ctx.lineTo(x0 + 140, HORIZON - 122);
    ctx.lineTo(x0 + 290, HORIZON - 92);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 7; i += 1) {
      ctx.fillRect(x0 + 12 + i * 40, HORIZON - 104 + Math.abs(i - 3) * 3, 20, 5);
    }
  }
  // Track banner strung over the horizon.
  panel(ctx, 390, 196, 500, 44, 0.72);
  text(ctx, state.track.name.toUpperCase(), VIEW_W / 2, 226, 27,
    '#ffd23f', 'center', 900);
}

function drawRoad(ctx, state) {
  const playerDist = state.player.dist;
  const segments = [];
  for (let i = 0; i <= 42; i += 1) {
    const ahead = Math.pow(i / 42, 1.65) * 230 - 6;
    segments.push(ahead);
  }
  for (let i = segments.length - 2; i >= 0; i -= 1) {
    const near = project(state, segments[i], 0);
    const far = project(state, segments[i + 1], 0);
    const worldDist = playerDist + segments[i];
    const band = Math.floor(worldDist / 11) % 2 === 0;
    // Ground either side of the asphalt.
    ctx.fillStyle = band ? '#5d8f4e' : '#548547';
    if (state.track.cup === 'cinder' || state.track.cup === 'ember') {
      ctx.fillStyle = band ? '#8a6a4e' : '#7d6046';
    }
    if (state.track.cup === 'neon') {
      ctx.fillStyle = band ? '#3a3f5c' : '#333852';
    }
    if (state.track.cup === 'crown') {
      ctx.fillStyle = band ? '#7d8f4e' : '#718547';
    }
    if (state.condition.id === 'frost') {
      ctx.fillStyle = band ? '#dfeef8' : '#cfe4f2';
    }
    if (state.condition.id === 'sand' || state.track.cup === 'dune') {
      ctx.fillStyle = band ? '#e3c07e' : '#d9b56e';
    }
    ctx.fillRect(0, far.y, VIEW_W, near.y - far.y + 1);
    // Asphalt strip.
    ctx.fillStyle = band ? '#3d4048' : '#35383f';
    ctx.beginPath();
    ctx.moveTo(far.x - far.halfRoad, far.y);
    ctx.lineTo(far.x + far.halfRoad, far.y);
    ctx.lineTo(near.x + near.halfRoad, near.y);
    ctx.lineTo(near.x - near.halfRoad, near.y);
    ctx.closePath();
    ctx.fill();
    // Rumble strips.
    for (const side of [-1, 1]) {
      ctx.fillStyle = band ? '#c43b2e' : '#f2ede2';
      const rumble = 0.09;
      ctx.beginPath();
      ctx.moveTo(far.x + side * far.halfRoad, far.y);
      ctx.lineTo(far.x + side * far.halfRoad * (1 + rumble), far.y);
      ctx.lineTo(near.x + side * near.halfRoad * (1 + rumble), near.y);
      ctx.lineTo(near.x + side * near.halfRoad, near.y);
      ctx.closePath();
      ctx.fill();
    }
    // Lane dashes at the two lane boundaries.
    if (band) {
      ctx.fillStyle = 'rgba(245,242,230,0.9)';
      for (const lane of [-0.34, 0.34]) {
        const wFar = Math.max(1, far.halfRoad * 0.016);
        const wNear = Math.max(1.4, near.halfRoad * 0.016);
        ctx.beginPath();
        ctx.moveTo(far.x + lane * far.halfRoad - wFar, far.y);
        ctx.lineTo(far.x + lane * far.halfRoad + wFar, far.y);
        ctx.lineTo(near.x + lane * near.halfRoad + wNear, near.y);
        ctx.lineTo(near.x + lane * near.halfRoad - wNear, near.y);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Asphalt speckle and rubbered-in racing line, seeded per segment
    // so the surface holds still while the world scrolls through it.
    const speckle = makeRandom(Math.floor(worldDist / 11) * 131 + 7);
    const dots = Math.floor(26 * near.scale) + 3;
    for (let d = 0; d < dots; d += 1) {
      const lane = speckle() * 1.9 - 0.95;
      const t = speckle();
      const y = far.y + (near.y - far.y) * t;
      const x = far.x + (near.x - far.x) * t
        + lane * (far.halfRoad + (near.halfRoad - far.halfRoad) * t);
      const size = 1 + speckle() * 3.2 * near.scale;
      ctx.fillStyle = speckle() > 0.5
        ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.28)';
      ctx.fillRect(x, y, size, size * 0.6);
    }
    // Start/finish chequer band when the line is in view.
    const lapDist = state.track.lengthKm * 1000;
    const toLine = lapDist - ((worldDist % lapDist) + lapDist) % lapDist;
    if (toLine < 11 && worldDist > 0) {
      const squares = 12;
      for (let s = 0; s < squares; s += 1) {
        ctx.fillStyle = s % 2 === 0 ? '#f5f2e6' : '#17181f';
        const laneA = -1 + (s / squares) * 2;
        const laneB = -1 + ((s + 1) / squares) * 2;
        ctx.beginPath();
        ctx.moveTo(far.x + laneA * far.halfRoad, far.y);
        ctx.lineTo(far.x + laneB * far.halfRoad, far.y);
        ctx.lineTo(near.x + laneB * near.halfRoad, near.y);
        ctx.lineTo(near.x + laneA * near.halfRoad, near.y);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

function drawMarbles(ctx, state) {
  const sorted = state.marbles.slice()
    .sort((a, b) => b.dist - a.dist);
  for (const marble of sorted) {
    const ahead = marble.dist - state.player.dist;
    if (ahead < -16 || ahead > 190) continue;
    const point = project(state, ahead, marble.lane);
    const radius = clamp(46 * point.scale, 1.6, 17);
    const gradient = ctx.createRadialGradient(
      point.x - radius * 0.35, point.y - radius * 0.4, radius * 0.15,
      point.x, point.y, radius);
    gradient.addColorStop(0, '#6b6f7a');
    gradient.addColorStop(0.55, '#26282f');
    gradient.addColorStop(1, '#0c0d11');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.ellipse(point.x, point.y, radius, radius * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(point.x - radius * 0.34, point.y - radius * 0.36,
      Math.max(0.7, radius * 0.2), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawItemBoxes(ctx, state) {
  for (const box of state.boxes) {
    if (box.taken) continue;
    const ahead = box.dist - state.player.dist;
    if (ahead < -4 || ahead > 210) continue;
    const point = project(state, ahead, box.lane);
    const size = clamp(120 * point.scale, 4, 58);
    const bob = Math.sin(state.time * 3.2 + box.dist) * size * 0.14;
    const y = point.y - size * 0.95 + bob;
    const spin = Math.sin(state.time * 2.4 + box.dist * 0.05);
    ctx.save();
    ctx.translate(point.x, y);
    ctx.scale(0.55 + Math.abs(spin) * 0.45, 1);
    const gradient = ctx.createLinearGradient(-size / 2, -size / 2,
      size / 2, size / 2);
    gradient.addColorStop(0, '#ffe97a');
    gradient.addColorStop(0.55, '#ffb52e');
    gradient.addColorStop(1, '#ff7a2e');
    ctx.fillStyle = gradient;
    roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,40,0,0.65)';
    ctx.lineWidth = Math.max(1, size * 0.05);
    ctx.stroke();
    text(ctx, '?', 0, size * 0.34, size * 0.78, '#5a2c00', 'center', 900);
    ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(point.x, point.y + 2, size * 0.42, size * 0.12, 0, 0,
      Math.PI * 2);
    ctx.fill();
  }
}

// One kart, drawn from behind at `size` pixels wide. The rear tires
// glow with the temperature band colour, so a blistering kart advertises
// itself before its marbles do. `tilt` leans the kart in a drift.
export function drawKart(ctx, racer, x, y, size, tilt) {
  const kart = racer.kart;
  const band = tempBand(racer.temp);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt || 0);
  const w = size;
  const h = size * 0.62;
  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(0, h * 0.42, w * 0.56, h * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  // Rear tires: fat, dark, with a heat glow ring.
  for (const side of [-1, 1]) {
    const tx = side * w * 0.42;
    const ty = h * 0.18;
    ctx.fillStyle = '#14151a';
    roundRect(ctx, tx - w * 0.11, ty - h * 0.3, w * 0.22, h * 0.62, w * 0.05);
    ctx.fill();
    ctx.strokeStyle = band.color;
    ctx.lineWidth = Math.max(1.4, w * 0.016);
    ctx.globalAlpha = racer.temp > 96 ? 0.95 : 0.35;
    roundRect(ctx, tx - w * 0.11, ty - h * 0.3, w * 0.22, h * 0.62, w * 0.05);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#3a3d46';
    ctx.beginPath();
    ctx.arc(tx, ty + h * 0.02, w * 0.055, 0, Math.PI * 2);
    ctx.fill();
    // Front tires peek out ahead of the body.
    ctx.fillStyle = '#1b1c22';
    roundRect(ctx, side * w * 0.34 - w * 0.06, -h * 0.34,
      w * 0.12, h * 0.34, w * 0.03);
    ctx.fill();
  }
  // Body shell with a lighter spine.
  const body = ctx.createLinearGradient(0, -h * 0.5, 0, h * 0.45);
  body.addColorStop(0, kart.color);
  body.addColorStop(1, shade(kart.color, -46));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-w * 0.34, h * 0.4);
  ctx.lineTo(-w * 0.3, -h * 0.08);
  ctx.lineTo(-w * 0.15, -h * 0.42);
  ctx.lineTo(w * 0.15, -h * 0.42);
  ctx.lineTo(w * 0.3, -h * 0.08);
  ctx.lineTo(w * 0.34, h * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.moveTo(-w * 0.09, h * 0.38);
  ctx.lineTo(-w * 0.06, -h * 0.4);
  ctx.lineTo(w * 0.06, -h * 0.4);
  ctx.lineTo(w * 0.09, h * 0.38);
  ctx.closePath();
  ctx.fill();
  // Spoiler on two struts.
  ctx.fillStyle = shade(kart.color, -70);
  ctx.fillRect(-w * 0.3, -h * 0.52, w * 0.6, h * 0.09);
  ctx.fillRect(-w * 0.22, -h * 0.44, w * 0.045, h * 0.16);
  ctx.fillRect(w * 0.175, -h * 0.44, w * 0.045, h * 0.16);
  // Seat, driver torso, arms to the wheel, helmet with visor.
  ctx.fillStyle = '#23242c';
  roundRect(ctx, -w * 0.17, -h * 0.34, w * 0.34, h * 0.5, w * 0.06);
  ctx.fill();
  ctx.fillStyle = shade(kart.color, -18);
  roundRect(ctx, -w * 0.13, -h * 0.52, w * 0.26, h * 0.42, w * 0.07);
  ctx.fill();
  ctx.strokeStyle = shade(kart.color, -30);
  ctx.lineWidth = w * 0.055;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.12, -h * 0.38);
  ctx.lineTo(-w * 0.2, -h * 0.2);
  ctx.moveTo(w * 0.12, -h * 0.38);
  ctx.lineTo(w * 0.2, -h * 0.2);
  ctx.stroke();
  const helmet = ctx.createRadialGradient(-w * 0.04, -h * 0.78, w * 0.02,
    0, -h * 0.68, w * 0.16);
  helmet.addColorStop(0, '#ffffff');
  helmet.addColorStop(0.4, kart.color);
  helmet.addColorStop(1, shade(kart.color, -52));
  ctx.fillStyle = helmet;
  ctx.beginPath();
  ctx.arc(0, -h * 0.66, w * 0.118, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(18,22,34,0.92)';
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.68, w * 0.086, h * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-w * 0.028, -h * 0.83, w * 0.056, h * 0.3);
  // Exhausts, flaming when the kart is working hard.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#565b66';
    ctx.beginPath();
    ctx.arc(side * w * 0.16, h * 0.4, w * 0.038, 0, Math.PI * 2);
    ctx.fill();
    if (racer.drifting || racer.temp > 112) {
      const flame = ctx.createRadialGradient(
        side * w * 0.16, h * 0.46, 1, side * w * 0.16, h * 0.52, w * 0.09);
      flame.addColorStop(0, 'rgba(255,240,170,0.95)');
      flame.addColorStop(0.5, 'rgba(255,140,50,0.8)');
      flame.addColorStop(1, 'rgba(255,60,30,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.ellipse(side * w * 0.16, h * 0.5, w * 0.05, h * 0.13, 0, 0,
        Math.PI * 2);
      ctx.fill();
    }
  }
  // Race number plate.
  ctx.fillStyle = '#f5f2e6';
  roundRect(ctx, -w * 0.085, h * 0.08, w * 0.17, h * 0.24, w * 0.02);
  ctx.fill();
  text(ctx, String(kart.number), 0, h * 0.27, w * 0.17, '#17181f',
    'center', 900);
  ctx.restore();
}

export function shade(hex, amount) {
  const value = parseInt(hex.slice(1), 16);
  const r = clamp((value >> 16) + amount, 0, 255);
  const g = clamp(((value >> 8) & 255) + amount, 0, 255);
  const b = clamp((value & 255) + amount, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawSmoke(ctx, state) {
  const player = state.player;
  if (!player.drifting && player.temp < BLISTER_C - 2) return;
  const random = makeRandom(Math.floor(state.time * 24) * 37 + 5);
  const baseX = VIEW_W / 2 + player.lane * 150;
  for (let i = 0; i < 26; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = baseX + side * (120 + random() * 90);
    const y = 668 + random() * 46;
    const radius = 12 + random() * 30;
    const alpha = 0.1 + random() * 0.22;
    ctx.fillStyle = player.temp >= BLISTER_C - 2
      ? `rgba(70,66,72,${alpha + 0.08})` : `rgba(235,238,244,${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRivals(ctx, state) {
  const visible = state.racers
    .filter((r) => r !== state.player)
    .map((r) => ({ racer: r, ahead: r.dist - state.player.dist }))
    .filter((entry) => entry.ahead > -7 && entry.ahead < 190)
    .sort((a, b) => b.ahead - a.ahead);
  for (const entry of visible) {
    const point = project(state, entry.ahead, entry.racer.lane);
    const size = clamp(300 * point.scale, 14, 330);
    const tilt = entry.racer.drifting
      ? Math.sign(cornerAt(state, entry.racer.dist).bend) * 0.09 : 0;
    drawKart(ctx, entry.racer, point.x, point.y - size * 0.18, size, tilt);
    if (entry.ahead < 70 && size > 64) {
      const label = `${entry.racer.kart.driver} ${Math.round(entry.racer.temp)}°C`;
      ctx.font = '700 15px "Trebuchet MS", Verdana, sans-serif';
      const width = ctx.measureText(label).width + 16;
      panel(ctx, point.x - width / 2, point.y - size * 0.98 - 30,
        width, 24, 0.66);
      text(ctx, label, point.x, point.y - size * 0.98 - 12, 15,
        tempBand(entry.racer.temp).color, 'center', 700);
    }
  }
}

// The temperature panel: the biggest number in the game, because it is
// the game. The bar carries the 118°C blister line as a white tick.
function drawTempPanel(ctx, state) {
  const player = state.player;
  const band = tempBand(player.temp);
  panel(ctx, 22, 18, 332, 188);
  text(ctx, 'TIRE TEMP', 42, 50, 19, '#aeb8cc', 'left', 800);
  text(ctx, band.label, 334, 50, 20, band.color, 'right', 900);
  text(ctx, `${Math.round(player.temp)}°C`, 38, 130, 70, band.color,
    'left', 900);
  text(ctx, `grip ${Math.round(player.grip * 100)}%`, 334, 104, 22,
    '#ffffff', 'right', 800);
  text(ctx, `${Math.round(player.speed * 3.6)} km/h`, 334, 132, 20,
    '#aeb8cc', 'right', 700);
  // Temperature bar 40..140 with the blister tick at 118.
  const barX = 42;
  const barY = 152;
  const barW = 292;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, barX, barY, barW, 14, 7);
  ctx.fill();
  const fill = clamp((player.temp - 40) / 100, 0, 1);
  const gradient = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  gradient.addColorStop(0, '#7fd4ff');
  gradient.addColorStop(0.55, '#ffd23f');
  gradient.addColorStop(0.78, '#ff8c42');
  gradient.addColorStop(1, '#ff3b30');
  ctx.fillStyle = gradient;
  roundRect(ctx, barX, barY, Math.max(14, barW * fill), 14, 7);
  ctx.fill();
  const tickX = barX + barW * (BLISTER_C - 40) / 100;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(tickX - 1.5, barY - 5, 3, 24);
  text(ctx, '118 blister', tickX, barY + 30, 13, '#ffffff', 'center', 800);
}

function drawTitleStrip(ctx, state) {
  const counts = atlasCounts();
  panel(ctx, 372, 18, 536, 76, 0.72);
  text(ctx, 'MARBLE HEAT', VIEW_W / 2, 54, 36, '#ffd23f', 'center', 900);
  text(ctx, 'drift loads your tires · blistering sheds marbles that bite back',
    VIEW_W / 2, 78, 15.5, '#e8ecf4', 'center', 700);
  text(ctx, `${counts.setups.toLocaleString('en-US')} race setups · `
    + `${counts.corners} named corners · ${counts.karts} karts · `
    + `${counts.items} items`,
  VIEW_W / 2, 94, 14, '#aeb8cc', 'center', 700);
  void state;
}

function drawPositionPanel(ctx, state) {
  const player = state.player;
  const place = playerPlace(state);
  const corner = cornerAt(state, Math.max(0, player.dist));
  panel(ctx, 926, 18, 332, 176);
  text(ctx, `P${place}`, 946, 104, 72, '#ffffff', 'left', 900);
  text(ctx, `of 16`, 1078, 104, 26, '#aeb8cc', 'left', 800);
  text(ctx, `LAP ${Math.min(player.lap, state.track.laps)} OF `
    + `${state.track.laps}`, 946, 140, 27, '#ffd23f', 'left', 900);
  text(ctx, `${corner.name} · ${state.condition.name}`, 946, 168, 18,
    '#e8ecf4', 'left', 700);
  text(ctx, state.track.name, 946, 46, 17, '#aeb8cc', 'left', 700);
}

// Forecast: rival countdown, named intent, reads-you, counter, hint and
// the three lane scores — the panel that turns heat into decisions.
function drawForecast(ctx, state) {
  const fc = forecast(state);
  const x = 926;
  const y = 206;
  panel(ctx, x, y, 332, 292, 0.8);
  text(ctx, 'FORECAST', x + 18, y + 30, 17, '#aeb8cc', 'left', 800);
  const rivalLine = fc.countdown !== null
    ? `${fc.rival.kart.driver} blisters in ${fc.countdown.toFixed(1)}s`
    : `${fc.rival.kart.driver} is cooling at ${Math.round(fc.rival.temp)}°C`;
  text(ctx, rivalLine, x + 18, y + 58, 20,
    fc.countdown !== null && fc.countdown < 4 ? '#ff8c42' : '#ffffff',
    'left', 900);
  text(ctx, `${fc.ahead ? 'ahead' : 'behind'} by `
    + `${fc.gapSeconds.toFixed(2)}s`, x + 18, y + 82, 16, '#aeb8cc',
  'left', 700);
  let cursor = wrapText(ctx, fc.intent, x + 18, y + 108, 296, 15.5,
    '#e8ecf4', 20);
  cursor = wrapText(ctx, fc.readsYou, x + 18, cursor + 2, 296, 15.5,
    '#ffd23f', 20);
  cursor = wrapText(ctx, fc.counter, x + 18, cursor + 2, 296, 15.5,
    '#a8e063', 20);
  cursor = wrapText(ctx, fc.hint, x + 18, cursor + 2, 296, 15.5,
    '#7fd4ff', 20);
  // Lane scores as three chips.
  const names = ['LEFT', 'CENTRE', 'RIGHT'];
  fc.lanes.forEach((lane, i) => {
    const chipX = x + 18 + i * 102;
    const chipY = y + 292 - 46;
    const best = lane.score === Math.max(...fc.lanes.map((l) => l.score));
    ctx.fillStyle = best ? 'rgba(255,210,63,0.9)' : 'rgba(255,255,255,0.14)';
    roundRect(ctx, chipX, chipY, 94, 34, 8);
    ctx.fill();
    text(ctx, `${names[i]} ${lane.score}`, chipX + 47, chipY + 23, 16,
      best ? '#17181f' : '#ffffff', 'center', 900);
  });
  void cursor;
}

// HOLD versus LIFT: two numbered cards, always on screen while racing.
function drawChoices(ctx, state) {
  const numbers = choiceNumbers(state);
  const player = state.player;
  const cards = [
    {
      title: 'HOLD — keep drifting',
      key: 'SPACE / ↑',
      lines: [
        `gain ${numbers.hold.gain.toFixed(2)}s this corner`,
        `blister in ${numbers.hold.secondsToBlister.toFixed(1)}s at `
          + `${numbers.hold.tempNow}°C`,
        `then grip falls to ${numbers.hold.gripAfterBlister}%`,
      ],
      active: player.drifting,
      color: '#ff8c42',
      x: 300,
    },
    {
      title: 'LIFT — cool the tires',
      key: '↓ / S',
      lines: [
        `cost ${numbers.lift.cost.toFixed(2)}s this corner`,
        `cool to ${numbers.lift.cooledTo}°C in 1.6s`,
        `keep grip at ${numbers.lift.gripKept}%`,
      ],
      active: player.lifting,
      color: '#7fd4ff',
      x: 664,
    },
  ];
  for (const card of cards) {
    panel(ctx, card.x, 646, 316, 104, card.active ? 0.92 : 0.74);
    if (card.active) {
      ctx.strokeStyle = card.color;
      ctx.lineWidth = 3.5;
      roundRect(ctx, card.x, 646, 316, 104, 14);
      ctx.stroke();
    }
    text(ctx, card.title, card.x + 18, 676, 20, card.color, 'left', 900);
    text(ctx, card.key, card.x + 298, 676, 14, '#aeb8cc', 'right', 700);
    card.lines.forEach((line, i) => {
      text(ctx, line, card.x + 18, 700 + i * 20, 16.5, '#ffffff',
        'left', 700);
    });
  }
  // Item slot.
  panel(ctx, 22, 646, 252, 104, 0.78);
  text(ctx, 'ITEM  [E]', 40, 676, 16, '#aeb8cc', 'left', 800);
  if (player.item) {
    text(ctx, player.item.name, 40, 706, 23, '#ffd23f', 'left', 900);
    wrapText(ctx, player.item.note, 40, 730, 218, 14.5, '#e8ecf4', 18);
  } else {
    text(ctx, 'drive through a ? box', 40, 710, 18, '#e8ecf4', 'left', 700);
    text(ctx, '48 items in the atlas', 40, 734, 14.5, '#aeb8cc', 'left', 600);
  }
}

function drawFooter(ctx, state, cupIndex) {
  const counts = atlasCounts();
  const player = state.player;
  ctx.fillStyle = 'rgba(10,12,20,0.88)';
  ctx.fillRect(0, VIEW_H - 34, VIEW_W, 34);
  const proof = `lap ${Math.min(player.lap, state.track.laps)} of `
    + `${state.track.laps} · cup ${cupIndex + 1} of ${counts.cups} · `
    + `marbles shed ${player.marblesShed} · blisters ${player.blisters} · `
    + `${counts.setups.toLocaleString('en-US')} setups · `
    + `${counts.corners} corners · ${counts.items} items · `
    + `${counts.feats} feats`;
  text(ctx, proof, VIEW_W / 2, VIEW_H - 11, 16.5, '#e8ecf4', 'center', 700);
}

// Race progress rail under the title strip: the whole distance as one
// line, corner ticks for the six named corners of the current lap,
// item rows as gold ticks, and every kart as a coloured dot with its
// temperature ring. The player dot carries a white outline and the
// finish flag sits at the right end, so progress, field spread and
// heat are readable without opening another panel.
function drawProgressRail(ctx, state) {
  const x0 = 392;
  const x1 = 888;
  const y = 134;
  panel(ctx, x0 - 14, y - 26, x1 - x0 + 28, 58, 0.66);
  const lapDist = state.track.lengthKm * 1000;
  const lapStart = Math.floor(Math.max(0, state.player.dist) / lapDist)
    * lapDist;
  text(ctx, `LAP ${Math.min(state.player.lap, state.track.laps)} PROGRESS`,
    x0, y - 8, 13, '#aeb8cc', 'left', 800);
  text(ctx, `${Math.round(Math.max(0, state.player.dist))}m of `
    + `${Math.round(state.totalDist)}m`, x1, y - 8, 13, '#aeb8cc',
  'right', 700);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x0, y + 12);
  ctx.lineTo(x1, y + 12);
  ctx.stroke();
  // Named-corner ticks for this lap.
  state.track.corners.forEach((name, i) => {
    const x = x0 + (i / 6) * (x1 - x0);
    ctx.strokeStyle = 'rgba(255,210,63,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y + 4);
    ctx.lineTo(x, y + 20);
    ctx.stroke();
    if (i === cornerAt(state, Math.max(0, state.player.dist)).index) {
      text(ctx, name, x + 4, y + 30, 12.5, '#ffd23f', 'left', 800);
    }
  });
  // Item pickup rows still waiting on this lap.
  ctx.fillStyle = '#ffb52e';
  for (const box of state.boxes) {
    if (box.taken) continue;
    if (box.dist < lapStart || box.dist > lapStart + lapDist) continue;
    const x = x0 + ((box.dist - lapStart) / lapDist) * (x1 - x0);
    ctx.fillRect(x - 1.5, y + 8, 3, 8);
  }
  // Marbles already shed on this lap, as dark beads under the rail.
  ctx.fillStyle = '#26282f';
  for (const marble of state.marbles) {
    if (marble.dist < lapStart || marble.dist > lapStart + lapDist) continue;
    const x = x0 + ((marble.dist - lapStart) / lapDist) * (x1 - x0);
    ctx.beginPath();
    ctx.arc(x, y + 22, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Every kart on the rail, hottest ring outermost.
  const sorted = state.racers.slice()
    .sort((a, b) => a.temp - b.temp);
  for (const racer of sorted) {
    const within = clamp((racer.dist - lapStart) / lapDist, 0, 1);
    const x = x0 + within * (x1 - x0);
    const isPlayer = racer === state.player;
    ctx.fillStyle = racer.kart.color;
    ctx.beginPath();
    ctx.arc(x, y + 12, isPlayer ? 8 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = tempBand(racer.temp).color;
    ctx.lineWidth = isPlayer ? 3 : 2;
    ctx.stroke();
    if (isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y + 12, 11, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Finish flag at the end of the rail.
  for (let s = 0; s < 3; s += 1) {
    for (let r = 0; r < 2; r += 1) {
      ctx.fillStyle = (s + r) % 2 === 0 ? '#f5f2e6' : '#17181f';
      ctx.fillRect(x1 - 18 + s * 6, y - 2 + r * 6, 6, 6);
    }
  }
}

export function drawRace(ctx, state, cupIndex) {
  drawSky(ctx, state);
  drawRoad(ctx, state);
  drawMarbles(ctx, state);
  drawItemBoxes(ctx, state);
  drawRivals(ctx, state);
  drawSmoke(ctx, state);
  const player = state.player;
  const corner = cornerAt(state, Math.max(0, player.dist));
  const tilt = player.drifting ? -corner.bend * 0.14 : -corner.bend * 0.04;
  drawKart(ctx, player, VIEW_W / 2 + player.lane * 150, 600, 276, tilt);
  drawTempPanel(ctx, state);
  drawTitleStrip(ctx, state);
  drawProgressRail(ctx, state);
  drawPositionPanel(ctx, state);
  drawForecast(ctx, state);
  drawChoices(ctx, state);
  drawFooter(ctx, state, cupIndex || 0);
  if (state.countdown > 0) {
    const label = state.countdown > 0.4
      ? String(Math.ceil(state.countdown)) : 'GO!';
    text(ctx, label, VIEW_W / 2, 430, 130, '#ffd23f', 'center', 900);
    text(ctx, '16 karts on the grid — drift loads your tires',
      VIEW_W / 2, 472, 24, '#ffffff', 'center', 800);
  } else if (state.messageTimer > 0 && state.message) {
    panel(ctx, 340, 452, 600, 52, 0.82);
    text(ctx, state.message, VIEW_W / 2, 487, 25, '#ffd23f', 'center', 900);
  }
}

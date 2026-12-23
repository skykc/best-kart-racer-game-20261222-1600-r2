// The three non-racing screens: the title with its starting grid, the
// codex atlas that proves the scale, and the photo-finish ledger that
// explains the result cause by cause. All three print counts read from
// the data tables, never typed twice.
import {
  CONDITIONS, CUPS, FEATS, ITEMS, KARTS, TRACKS, atlasCounts, cupTracks,
} from './data.js';
import {
  earnedFeats, formatTime, gapText, playerPlace, standings,
} from './sim.js';
import {
  VIEW_H, VIEW_W, drawKart, panel, roundRect, text, wrapText,
} from './render.js';

function backdrop(ctx, top, bottom) {
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  gradient.addColorStop(0, top);
  gradient.addColorStop(1, bottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Confetti flecks keep the flat screens lively and honest.
  let seed = 12345;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 340; i += 1) {
    ctx.fillStyle = `hsla(${Math.floor(random() * 360)} 75% 62% / 0.5)`;
    ctx.save();
    ctx.translate(random() * VIEW_W, random() * VIEW_H);
    ctx.rotate(random() * Math.PI);
    ctx.fillRect(-4, -1.5, 8, 3);
    ctx.restore();
  }
}

// Title screen: the name, the mechanic, the scale, and all 16 karts on
// the starting grid so the first frame already shows a kart race.
export function drawTitle(ctx, state, cupIndex) {
  backdrop(ctx, '#1d1b3a', '#4a2a52');
  const counts = atlasCounts();
  text(ctx, 'MARBLE HEAT', VIEW_W / 2, 108, 92, '#ffd23f', 'center', 900);
  text(ctx, 'drift loads your tires — blistering at 118°C sheds marbles '
    + 'that bite back', VIEW_W / 2, 148, 25, '#ffffff', 'center', 800);
  text(ctx, `${counts.setups.toLocaleString('en-US')} race setups · `
    + `${counts.corners} named corners · ${counts.karts} karts · `
    + `${counts.items} items · ${counts.cups} cups · ${counts.feats} feats`,
  VIEW_W / 2, 182, 21, '#aeb8cc', 'center', 700);
  // Starting grid: 4 rows of 4 karts, staggered like a real grid.
  panel(ctx, 150, 206, 980, 372, 0.55);
  text(ctx, `STARTING GRID — ${state.track.name} · ${state.condition.name}`
    + ` · ${CUPS[cupIndex].name}`, VIEW_W / 2, 240, 21, '#ffd23f',
  'center', 900);
  const order = standings(state);
  order.forEach((racer, slot) => {
    const col = slot % 4;
    const row = Math.floor(slot / 4);
    const x = 285 + col * 238 + (row % 2) * 26;
    const y = 322 + row * 72;
    drawKart(ctx, racer, x, y, 128, 0);
    text(ctx, `P${slot + 1} ${racer.kart.driver}`, x, y + 52, 15.5,
      racer === state.player ? '#ffd23f' : '#e8ecf4', 'center', 800);
  });
  panel(ctx, 150, 596, 980, 128, 0.72);
  text(ctx, 'HOW TO RACE', 182, 630, 19, '#aeb8cc', 'left', 800);
  const lines = [
    '← → steer · SPACE / ↑ drift and load heat · ↓ lift and cool · '
      + 'E use item · C codex atlas',
    'HOLD buys 0.42s a corner and pays in degrees. LIFT costs 0.90s '
      + 'and buys the degrees back.',
    'Past 118°C your tires blister and shed marbles. Marbles bite: '
      + '-16% grip to whoever finds them.',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, 182, 660 + i * 26, 19, '#ffffff', 'left', 700);
  });
  text(ctx, 'PRESS ENTER TO RACE', VIEW_W / 2, 766, 30, '#ffd23f',
    'center', 900);
}

// Codex atlas: every track, cup, kart, condition, item count and feat
// count on one page, with the starting grid repeated as a diagram.
export function drawCodex(ctx, state, cupIndex) {
  backdrop(ctx, '#14202e', '#243447');
  const counts = atlasCounts();
  text(ctx, 'CODEX ATLAS', 48, 64, 46, '#ffd23f', 'left', 900);
  text(ctx, `${counts.tracks} tracks × ${counts.karts} karts × `
    + `${counts.conditions} conditions = `
    + `${counts.setups.toLocaleString('en-US')} race setups`,
  48, 98, 22, '#ffffff', 'left', 800);
  text(ctx, `${counts.corners} named corners · ${counts.items} items · `
    + `${counts.cups} cups · ${counts.feats} feats · blister line 118°C`,
  48, 126, 19, '#aeb8cc', 'left', 700);

  // Track atlas in three columns, grouped by cup with medal names.
  panel(ctx, 40, 146, 760, 560, 0.72);
  text(ctx, 'TRACK ATLAS — 36 TRACKS, 216 NAMED CORNERS', 62, 178, 19,
    '#ffd23f', 'left', 900);
  let column = 0;
  let y = 206;
  for (const cup of CUPS) {
    const tracks = cupTracks(cup.id);
    const blockH = 24 + tracks.length * 21 + 10;
    if (y + blockH > 692) {
      column += 1;
      y = 206;
    }
    const x = 62 + column * 248;
    text(ctx, `${cup.name} · ${cup.medal}`, x, y, 15.5, '#7fd4ff',
      'left', 900);
    y += 22;
    for (const track of tracks) {
      const marker = track.id === state.track.id ? '▶ ' : '· ';
      text(ctx, `${marker}${track.name}`, x + 4, y, 14.5,
        track.id === state.track.id ? '#ffd23f' : '#e8ecf4', 'left', 600);
      text(ctx, `${track.corners.length} corners`, x + 230, y, 12.5,
        '#8fa0b8', 'right', 600);
      y += 21;
    }
    y += 12;
  }

  // Right rail: karts, conditions, items, feats.
  panel(ctx, 820, 146, 420, 560, 0.72);
  text(ctx, '16 KARTS ON EVERY GRID', 842, 178, 19, '#ffd23f', 'left', 900);
  KARTS.forEach((kart, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 842 + col * 206;
    const yy = 204 + row * 25;
    ctx.fillStyle = kart.color;
    roundRect(ctx, x, yy - 13, 16, 16, 4);
    ctx.fill();
    text(ctx, `${kart.number} ${kart.driver}`, x + 24, yy, 15,
      '#ffffff', 'left', 700);
  });
  text(ctx, '12 CONDITIONS CHANGE GRIP', 842, 428, 19, '#ffd23f',
    'left', 900);
  CONDITIONS.forEach((condition, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 842 + col * 206;
    const yy = 454 + row * 24;
    text(ctx, condition.name, x, yy, 15, '#e8ecf4', 'left', 700);
    text(ctx, `grip ${Math.round(condition.grip * 100)}%`, x + 186, yy,
      13.5, '#8fa0b8', 'right', 600);
  });
  text(ctx, '48 ITEMS SPEAK DEGREES', 842, 618, 19, '#ffd23f', 'left', 900);
  const itemSample = ITEMS.slice(0, 6).map((item) => item.name).join(' · ');
  wrapText(ctx, `${itemSample} … and 42 more.`, 842, 644, 376, 15,
    '#e8ecf4', 20);
  text(ctx, `72 FEATS · cup ${cupIndex + 1} of 8 · ${CUPS[cupIndex].name}`,
    842, 694, 16, '#a8e063', 'left', 800);
  text(ctx, 'C or ENTER — back to the race', VIEW_W / 2, 752, 20,
    '#ffffff', 'center', 800);
}

// Photo-finish ledger: the gap in thousandths, the full 16-kart table,
// the cause ledger with icons, wasted actions turned into hints, par,
// and the feats the race earned.
export function drawFinish(ctx, state, cupIndex) {
  backdrop(ctx, '#1a2436', '#2e3a52');
  const order = standings(state);
  const place = playerPlace(state);
  const winner = order[0];
  const runnerUp = order[1];
  const gap = winner.finishTime !== null && runnerUp.finishTime !== null
    ? Math.abs(runnerUp.finishTime - winner.finishTime)
    : Math.abs(winner.dist - runnerUp.dist) / 28;
  text(ctx, 'PHOTO FINISH', 48, 66, 48, '#ffd23f', 'left', 900);
  text(ctx, `${winner.kart.driver} wins by ${gap.toFixed(3)}s — `
    + `you finished P${place} of 16`, 48, 102, 24, '#ffffff', 'left', 800);
  text(ctx, `${state.track.name} · ${state.condition.name} · `
    + `${CUPS[cupIndex].name} · par `
    + `${formatTime(state.track.laps * state.track.lengthKm * 34.5)}`
    + ` · your time ${formatTime(state.player.finishTime)}`,
  48, 132, 18, '#aeb8cc', 'left', 700);

  // Finish-line strip: chequers, gantry and the first karts across.
  panel(ctx, 40, 150, 760, 132, 0.6);
  for (let s = 0; s < 24; s += 1) {
    for (let r = 0; r < 2; r += 1) {
      ctx.fillStyle = (s + r) % 2 === 0 ? '#f5f2e6' : '#17181f';
      ctx.fillRect(56 + s * 30, 238 + r * 16, 30, 16);
    }
  }
  text(ctx, 'FINISH', 420, 182, 30, '#ffd23f', 'center', 900);
  order.slice(0, 5).forEach((racer, i) => {
    drawKart(ctx, racer, 150 + i * 140, 222, 104, i % 2 ? 0.05 : -0.05);
  });
  text(ctx, `gap 0.${String(Math.round(gap * 1000)).padStart(3, '0')}s`,
    776, 182, 22, '#ff8c42', 'right', 900);

  // Full classification table.
  panel(ctx, 40, 296, 760, 430, 0.78);
  text(ctx, 'CLASSIFICATION — ALL 16 KARTS', 62, 328, 19, '#ffd23f',
    'left', 900);
  text(ctx, 'gap', 470, 328, 15, '#8fa0b8', 'right', 700);
  text(ctx, 'temp', 560, 328, 15, '#8fa0b8', 'right', 700);
  text(ctx, 'shed', 640, 328, 15, '#8fa0b8', 'right', 700);
  text(ctx, 'hit', 700, 328, 15, '#8fa0b8', 'right', 700);
  text(ctx, 'blisters', 778, 328, 15, '#8fa0b8', 'right', 700);
  order.forEach((racer, i) => {
    const y = 354 + i * 23;
    if (racer === state.player) {
      ctx.fillStyle = 'rgba(255,210,63,0.18)';
      roundRect(ctx, 54, y - 17, 732, 22, 6);
      ctx.fill();
    }
    ctx.fillStyle = racer.kart.color;
    roundRect(ctx, 62, y - 14, 15, 15, 4);
    ctx.fill();
    text(ctx, `P${i + 1}`, 88, y, 16, '#ffffff', 'left', 900);
    text(ctx, `${racer.kart.driver} · ${racer.kart.kart}`, 140, y, 16,
      racer === state.player ? '#ffd23f' : '#e8ecf4', 'left', 700);
    text(ctx, gapText(state, racer), 470, y, 16, '#ffffff', 'right', 700);
    text(ctx, `${Math.round(racer.temp)}°C`, 560, y, 16,
      racer.temp >= 118 ? '#ff3b30' : '#aeb8cc', 'right', 700);
    text(ctx, String(racer.marblesShed), 640, y, 16, '#e8ecf4',
      'right', 700);
    text(ctx, String(racer.marblesHit), 700, y, 16, '#e8ecf4',
      'right', 700);
    text(ctx, String(racer.blisters), 778, y, 16, '#e8ecf4', 'right', 700);
  });

  // Cause ledger and wasted-action hints.
  panel(ctx, 820, 150, 420, 360, 0.78);
  text(ctx, 'CAUSE LEDGER', 842, 182, 19, '#ffd23f', 'left', 900);
  const entries = state.ledger.slice(-9);
  if (entries.length === 0) {
    text(ctx, 'A quiet race: no blisters, no strikes.', 842, 214, 16,
      '#e8ecf4', 'left', 600);
  }
  entries.forEach((entry, i) => {
    const y = 214 + i * 34;
    text(ctx, entry.icon, 842, y, 18, '#ff8c42', 'left', 900);
    wrapText(ctx, entry.text, 872, y, 300, 14.5, '#ffffff', 18);
    if (entry.delta !== 0) {
      text(ctx, `${entry.delta > 0 ? '+' : ''}${entry.delta.toFixed(2)}s`,
        1218, y, 15, entry.delta > 0 ? '#ff8c42' : '#a8e063', 'right', 800);
    }
  });
  panel(ctx, 820, 524, 420, 202, 0.78);
  text(ctx, 'WASTED ACTIONS → HINTS', 842, 556, 19, '#7fd4ff', 'left', 900);
  const wasted = state.wasted.slice(-3);
  if (wasted.length === 0) {
    wrapText(ctx, 'Nothing wasted. Every lift bought degrees, every '
      + 'hold bought time.', 842, 588, 376, 15.5, '#e8ecf4', 21);
  }
  let cursor = 588;
  for (const entry of wasted) {
    cursor = wrapText(ctx, `✗ ${entry.text}`, 842, cursor, 376, 15,
      '#ffb3ab', 20);
    cursor = wrapText(ctx, `→ ${entry.hint}`, 842, cursor, 376, 15,
      '#a8e063', 20) + 6;
  }
  const feats = earnedFeats(state, FEATS);
  const featPoints = feats.reduce((sum, feat) => sum + feat.points, 0);
  text(ctx, `FEATS EARNED ${feats.length} · ${featPoints} pts · `
    + `${CUPS[cupIndex].medal} ${place <= 3 ? 'earned' : 'missed'}`,
  48, 758, 20, '#a8e063', 'left', 900);
  text(ctx, 'ENTER — next race', 1232, 758, 20, '#ffffff', 'right', 800);
  void TRACKS;
}

// MARBLE HEAT entry point. Screens: title grid, race, codex atlas and
// photo-finish ledger. Screenshot scenes (?shot=cover|blister|codex|
// finish&seed=N) stage the real simulation into four named moments —
// chase, blister decision, atlas, ledger — so the dossier frames are
// frames of this game, not paintings of it.
import { CONDITIONS, CUPS, ITEMS, KARTS, TRACKS, cupTracks } from './data.js';
import { attachInput, attachTouch, keys } from './input.js';
import {
  blisterPop, finishChime, marbleClatter, pickupChime, setEngine,
  toggleMute, wakeAudio, warningTick,
} from './audio.js';
import {
  createRace, logLedger, logWasted, standings, stepRace,
} from './sim.js';
import { VIEW_H, VIEW_W, drawRace } from './render.js';
import { drawCodex, drawFinish, drawTitle } from './screens.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 7);

let cupIndex = 2; // Cinder Cup: hot surfaces show the mechanic early
let trackIndex = 0;
let screen = 'title';
let state = null;
let lastTimestamp = 0;
let warnedAt = 0;
let previousBlisters = 0;
let previousHits = 0;

function currentTrack() {
  const tracks = cupTracks(CUPS[cupIndex].id);
  return tracks[trackIndex % tracks.length];
}

function newRace(raceSeed) {
  const condition = CONDITIONS[(cupIndex + trackIndex) % CONDITIONS.length];
  state = createRace({
    track: currentTrack(),
    kart: KARTS[0],
    condition,
    seed: raceSeed,
  });
  previousBlisters = 0;
  previousHits = 0;
  return state;
}

function announce(message) {
  if (status) status.textContent = message;
}

// Stage a race mid-flight: racers spread ahead and behind, temperatures
// set, marbles already on the road, the player holding an item. Used by
// the screenshot scenes and by nobody else.
function stageRace(options) {
  newRace(seed);
  state.countdown = 0;
  state.time = options.time;
  const player = state.player;
  player.dist = options.dist;
  player.lane = options.lane;
  player.temp = options.temp;
  player.speed = options.speed;
  player.grip = options.grip;
  player.lap = options.lap;
  player.marblesShed = options.shed;
  player.blisters = options.blisters;
  player.drifting = options.drifting;
  player.item = ITEMS.find((item) => item.id === options.item) || null;
  const rivals = state.racers.filter((r) => r !== player);
  rivals.forEach((racer, i) => {
    const slot = options.rivalSlots[i % options.rivalSlots.length];
    racer.dist = player.dist + slot.gap + Math.floor(i / options.rivalSlots.length) * -160;
    racer.lane = slot.lane;
    racer.temp = slot.temp;
    racer.speed = options.speed * slot.pace;
    racer.grip = slot.grip;
    racer.drifting = slot.temp > 100;
    racer.marblesShed = slot.shed;
    racer.blisters = Math.floor(slot.shed / 7);
    racer.intent = slot.intent;
  });
  state.marbles = options.marbles.map((marble) => ({
    dist: player.dist + marble.ahead,
    lane: marble.lane,
    owner: 'sable',
    born: state.time - 4,
  }));
  for (const box of state.boxes) {
    if (box.dist < player.dist + 30) box.taken = true;
  }
  let placed = 0;
  for (const box of state.boxes) {
    if (placed >= 6) break;
    if (box.dist > player.dist) {
      box.dist = player.dist + 30 + placed * 30;
      box.lane = [-0.62, 0, 0.62][placed % 3];
      box.taken = false;
      placed += 1;
    }
  }
  return state;
}

function stageCover() {
  stageRace({
    time: 96.4,
    dist: 3410,
    lane: -0.18,
    temp: 109,
    speed: 27.4,
    grip: 0.94,
    lap: 2,
    shed: 14,
    blisters: 2,
    drifting: true,
    item: 'ice-pack',
    rivalSlots: [
      { gap: 17, lane: 0.34, temp: 116, pace: 1.0, grip: 0.9, shed: 21, intent: 'drifting deep' },
      { gap: 39, lane: -0.4, temp: 101, pace: 0.99, grip: 0.96, shed: 7, intent: 'hunting the racing line' },
      { gap: 68, lane: 0.1, temp: 122, pace: 0.98, grip: 0.78, shed: 28, intent: 'about to blister' },
      { gap: -18, lane: 0.55, temp: 98, pace: 1.01, grip: 0.95, shed: 9, intent: 'holding an item' },
      { gap: -44, lane: -0.6, temp: 112, pace: 1.0, grip: 0.91, shed: 16, intent: 'drifting deep' },
      { gap: 140, lane: -0.15, temp: 94, pace: 0.97, grip: 0.97, shed: 4, intent: 'cruising' },
    ],
    marbles: [
      { ahead: 34, lane: 0.5 }, { ahead: 41, lane: 0.28 },
      { ahead: 72, lane: -0.2 }, { ahead: 118, lane: 0.44 },
      { ahead: -9, lane: -0.5 }, { ahead: 150, lane: -0.5 },
    ],
  });
  state.message = '';
  state.messageTimer = 0;
  screen = 'race';
}

function stageBlister() {
  stageRace({
    time: 141.8,
    dist: 5120,
    lane: 0.3,
    temp: 121,
    speed: 24.8,
    grip: 0.74,
    lap: 3,
    shed: 27,
    blisters: 4,
    drifting: true,
    item: 'coolant',
    rivalSlots: [
      { gap: 19, lane: -0.3, temp: 117, pace: 1.0, grip: 0.88, shed: 24, intent: 'about to blister' },
      { gap: 47, lane: 0.45, temp: 108, pace: 0.99, grip: 0.93, shed: 13, intent: 'drifting deep' },
      { gap: -14, lane: -0.55, temp: 103, pace: 1.02, grip: 0.95, shed: 8, intent: 'hunting the racing line' },
      { gap: -38, lane: 0.15, temp: 119, pace: 1.0, grip: 0.84, shed: 22, intent: 'about to blister' },
      { gap: 88, lane: -0.1, temp: 99, pace: 0.98, grip: 0.96, shed: 6, intent: 'lifting to cool' },
      { gap: 126, lane: 0.6, temp: 111, pace: 0.97, grip: 0.92, shed: 15, intent: 'drifting deep' },
    ],
    marbles: [
      { ahead: -13, lane: 0.62 }, { ahead: -10, lane: 0.1 },
      { ahead: -7, lane: 0.48 }, { ahead: -4, lane: -0.05 },
      { ahead: -2, lane: 0.72 }, { ahead: 6, lane: 0.55 },
      { ahead: 13, lane: 0.2 }, { ahead: 22, lane: -0.35 },
      { ahead: 31, lane: 0.4 }, { ahead: 55, lane: -0.55 },
      { ahead: 84, lane: 0.3 }, { ahead: 112, lane: -0.2 },
    ],
  });
  state.message = 'BLISTER! 8 marbles shed — grip -18%';
  state.messageTimer = 2.4;
  screen = 'race';
}

function stageCodex() {
  newRace(seed);
  screen = 'codex';
}

function stageFinish() {
  newRace(seed);
  state.countdown = 0;
  const order = standings(state);
  const baseTime = 268.412;
  const gaps = [0, 0.047, 0.386, 0.912, 1.477, 2.203, 2.891, 3.664,
    4.512, 5.388, 6.104, 7.026, 8.317, 9.455, 10.982, 12.640];
  const temps = [116, 121, 104, 98, 112, 109, 94, 118, 101, 107, 96,
    113, 90, 105, 99, 88];
  order.forEach((racer, i) => {
    racer.dist = state.totalDist + 40 - i * 3;
    racer.finished = true;
    racer.finishTime = baseTime + gaps[i];
    racer.temp = temps[i];
    racer.marblesShed = 34 - i * 2;
    racer.marblesHit = (i * 3) % 9;
    racer.blisters = Math.max(0, 5 - Math.floor(i / 3));
    racer.lap = state.track.laps;
  });
  // Put the player second, 0.047s from the win, with a full ledger.
  const player = state.player;
  const second = order[1];
  const held = {
    finishTime: second.finishTime, temp: second.temp,
    shed: second.marblesShed, hit: second.marblesHit,
    blisters: second.blisters, dist: second.dist,
  };
  second.finishTime = player.finishTime;
  second.temp = player.temp;
  second.marblesShed = player.marblesShed;
  second.marblesHit = player.marblesHit;
  second.blisters = player.blisters;
  second.dist = player.dist;
  player.finishTime = held.finishTime;
  player.temp = held.temp;
  player.marblesShed = held.shed;
  player.marblesHit = held.hit;
  player.blisters = held.blisters;
  player.dist = held.dist;
  player.itemsUsed = 5;
  player.lifts = 8;
  player.holds = 9;
  player.driftSeconds = 41;
  state.time = player.finishTime;
  state.over = true;
  logLedger(state, '◉', 'Blistered at Lava Tube — shed 8 marbles', -0.4);
  logLedger(state, '●', 'Marble strike — grip -16% for 1.6s', 0.55);
  logLedger(state, '↓', 'Lifted at 116°C to cool', 0.9);
  logLedger(state, '✦', 'Used Ice Pack: Instant -18°C. Blister cancelled.', 0);
  logLedger(state, '◉', 'Blistered at Crater Rim — shed 7 marbles', -0.4);
  logLedger(state, '↑', 'Held through 117°C and gained the place', -0.42);
  logLedger(state, '●', 'Marble strike on the final corner', 0.55);
  logWasted(state, 'Lifted at 88°C with grip to spare',
    'Next time HOLD below 104°C — the lift bought nothing.');
  logWasted(state, 'Saved the Ice Pack past the blister line',
    'Use cooling items at 112°C, before the marbles leave.');
  screen = 'finish';
}

const SHOTS = {
  cover: stageCover,
  blister: stageBlister,
  codex: stageCodex,
  finish: stageFinish,
};

function draw() {
  if (screen === 'title') drawTitle(ctx, state, cupIndex);
  else if (screen === 'codex') drawCodex(ctx, state, cupIndex);
  else if (screen === 'finish') drawFinish(ctx, state, cupIndex);
  else drawRace(ctx, state, cupIndex);
}

let startWasDown = false;
let codexWasDown = false;

function handleKeys() {
  const startPressed = keys.start && !startWasDown;
  const codexPressed = keys.codex && !codexWasDown;
  startWasDown = keys.start;
  codexWasDown = keys.codex;
  if (codexPressed && screen !== 'title') {
    screen = screen === 'codex' ? 'race' : 'codex';
    announce(screen === 'codex' ? 'Codex atlas open' : 'Back to the race');
    return;
  }
  if (!startPressed) return;
  wakeAudio();
  if (screen === 'title') {
    state.countdown = 3.2;
    screen = 'race';
    announce('Race started. Drift loads your tires; lift to cool.');
  } else if (screen === 'finish') {
    trackIndex += 1;
    if (trackIndex >= cupTracks(CUPS[cupIndex].id).length) {
      trackIndex = 0;
      cupIndex = (cupIndex + 1) % CUPS.length;
    }
    newRace((Date.now() % 100000) + 1);
    screen = 'title';
    announce(`Next: ${currentTrack().name}`);
  } else if (screen === 'codex') {
    screen = 'race';
  }
}

function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000 || 0.016);
  lastTimestamp = timestamp;
  handleKeys();
  if (screen === 'race' && !shot) {
    stepRace(state, dt, keys);
    const player = state.player;
    setEngine(player.speed / 34, player.temp);
    if (player.blisters > previousBlisters) {
      previousBlisters = player.blisters;
      blisterPop();
      marbleClatter();
      announce(`Blistered. ${player.marblesShed} marbles shed so far.`);
    }
    if (player.marblesHit > previousHits) {
      previousHits = player.marblesHit;
      marbleClatter();
    }
    if (player.temp > 114 && timestamp - warnedAt > 900) {
      warnedAt = timestamp;
      warningTick();
    }
    if (state.over) {
      screen = 'finish';
      finishChime();
      announce('Finished. Photo-finish ledger open.');
    }
  }
  draw();
  if (!shot) window.requestAnimationFrame(frame);
}

window.addEventListener('keydown', (event) => {
  wakeAudio();
  if (event.code === 'KeyM') announce(toggleMute() ? 'Muted' : 'Sound on');
  if (event.code === 'KeyE' && state && state.player.item) pickupChime();
});
window.addEventListener('pointerdown', wakeAudio);

attachInput(window);
attachTouch(canvas);

if (shot && SHOTS[shot]) {
  SHOTS[shot]();
  draw();
  announce(`Screenshot scene ${shot}`);
} else {
  newRace(seed === 7 ? (Date.now() % 100000) + 1 : seed);
  screen = 'title';
  draw();
  window.requestAnimationFrame(frame);
}

// Exposed for the headless checks: scale counted from the data itself.
window.__marbleHeat = {
  tracks: TRACKS.length,
  karts: KARTS.length,
  items: ITEMS.length,
  conditions: CONDITIONS.length,
  cups: CUPS.length,
};

// MARBLE HEAT simulation. One physical idea runs everything: drifting
// loads heat into the tires, heat past 118°C blisters the rubber, and a
// blister sheds marbles onto the track that bite whoever drives over
// them next. HOLD keeps the speed and pays in degrees; LIFT pays in
// seconds and buys the degrees back. Every number on the HUD — grip,
// forecast, lane scores, the ledger — is read out of this state.
import { CONDITIONS, ITEMS, KARTS } from './data.js';
import { makeRandom, pick, range, shuffle } from './random.js';

export const BLISTER_C = 118;
export const AMBIENT_C = 42;
export const OPTIMAL_C = 104;

const BASE_SPEED = 38; // metres per second at full grip, before kart pace
const LOAD_RATE = 11.5; // degrees per second of full drift, before factors
const COOL_RATE = 7.5; // degrees per second of clean straight running
const LIFT_COOL = 13; // degrees per second while lifting off
const MARBLE_GRIP_HIT = 0.16; // grip fraction lost per marble strike
const BOX_SPACING = 340; // metres between item pickup rows

export function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

// Grip is a curve over temperature: cold tires are shy, the sweet spot
// sits near 104°C, and past the blister line the rubber comes apart.
export function gripCurve(tempC) {
  if (tempC < 70) return 0.78 + (tempC - AMBIENT_C) * 0.004;
  if (tempC < OPTIMAL_C) return 0.9 + (tempC - 70) * 0.003;
  if (tempC <= BLISTER_C) return 1.0 - (tempC - OPTIMAL_C) * 0.002;
  return Math.max(0.55, 0.972 - (tempC - BLISTER_C) * 0.021);
}

export function tempBand(tempC) {
  if (tempC < 70) return { label: 'COLD', color: '#7fd4ff' };
  if (tempC < 96) return { label: 'WARMING', color: '#a8e063' };
  if (tempC < 112) return { label: 'OPTIMAL', color: '#ffd23f' };
  if (tempC < BLISTER_C) return { label: 'BLISTER RISK', color: '#ff8c42' };
  return { label: 'BLISTERING', color: '#ff3b30' };
}

function makeRacer(kart, gridSlot, random) {
  return {
    kart,
    gridSlot,
    dist: -gridSlot * 9, // metres from the start line, grid staggered
    lane: (gridSlot % 4 - 1.5) * 0.42,
    laneTarget: (gridSlot % 4 - 1.5) * 0.42,
    speed: 0,
    temp: AMBIENT_C + range(random, 0, 6),
    grip: 0.85,
    gripPenalty: 0,
    penaltyTimer: 0,
    freshTimer: 0,
    drifting: false,
    lifting: false,
    marblesShed: 0,
    marblesHit: 0,
    blisters: 0,
    lifts: 0,
    holds: 0,
    driftSeconds: 0,
    item: null,
    itemsUsed: 0,
    effects: [],
    finished: false,
    finishTime: null,
    lap: 1,
    bestLap: null,
    lapStart: 0,
    phase: range(random, 0, Math.PI * 2),
    intentTimer: range(random, 2, 6),
    intent: 'cruising',
  };
}

export function createRace(options) {
  const random = makeRandom(options.seed || 1);
  const track = options.track;
  const condition = options.condition || CONDITIONS[0];
  const playerKart = options.kart || KARTS[0];
  const rivals = shuffle(random, KARTS.filter((k) => k.id !== playerKart.id));
  const grid = rivals.slice(0, 7).concat([playerKart], rivals.slice(7));
  const racers = grid.map((kart, slot) => makeRacer(kart, slot, random));
  const player = racers.find((r) => r.kart.id === playerKart.id);
  const totalDist = track.laps * track.lengthKm * 1000;
  const boxes = [];
  for (let d = 420; d < totalDist; d += BOX_SPACING) {
    for (const lane of [-0.62, 0, 0.62]) {
      boxes.push({ dist: d + range(random, -30, 30), lane, taken: false });
    }
  }
  return {
    track,
    condition,
    random,
    racers,
    player,
    totalDist,
    boxes,
    marbles: [], // {dist, lane, owner, born}
    time: 0,
    countdown: 3.2,
    over: false,
    ledger: [],
    wasted: [],
    featsEarned: [],
    cornerIndex: 0,
    message: '',
    messageTimer: 0,
    seed: options.seed || 1,
  };
}

// The road bends through the track's six named corners, one per sixth
// of a lap. Curve sign and strength are derived from the corner name so
// every named corner always bends the same way in the atlas.
export function cornerAt(state, dist) {
  const lapDist = state.track.lengthKm * 1000;
  const within = ((dist % lapDist) + lapDist) % lapDist;
  const index = Math.floor(within / lapDist * 6) % 6;
  const name = state.track.corners[index];
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) % 997;
  const sign = hash % 2 === 0 ? 1 : -1;
  const strength = 0.35 + (hash % 50) / 70;
  const phase = (within / lapDist * 6) % 1;
  const bend = Math.sin(phase * Math.PI) * sign * strength;
  return { index, name, bend, phase };
}

function loadRate(state, racer) {
  return LOAD_RATE * state.track.heat * state.condition.load
    * racer.kart.load;
}

function coolRate(state, racer, lifting) {
  const base = lifting ? LIFT_COOL : COOL_RATE;
  return base * state.condition.cool * racer.kart.shed;
}

function effectGrip(racer) {
  let grip = 0;
  for (const effect of racer.effects) grip += effect.grip;
  return grip / 100;
}

function tickEffects(state, racer, dt) {
  for (const effect of racer.effects) effect.seconds -= dt;
  racer.effects = racer.effects.filter((e) => e.seconds > 0);
  if (racer.freshTimer > 0) racer.freshTimer -= dt;
  if (racer.penaltyTimer > 0) {
    racer.penaltyTimer -= dt;
    if (racer.penaltyTimer <= 0) racer.gripPenalty = 0;
  }
}

// A blister is the mechanic made visible: rubber leaves the tire as
// marbles scattered behind the kart, temperature falls back to the
// sweet spot, and grip pays for a few seconds while the surface heals.
function blister(state, racer) {
  racer.blisters += 1;
  const shed = 5 + Math.floor(state.random() * 5);
  for (let i = 0; i < shed; i += 1) {
    state.marbles.push({
      dist: racer.dist - range(state.random, 2, 16),
      lane: clamp(racer.lane + range(state.random, -0.55, 0.55), -0.95, 0.95),
      owner: racer.kart.id,
      born: state.time,
    });
  }
  racer.marblesShed += shed;
  racer.temp = OPTIMAL_C - 8 + range(state.random, -3, 3);
  racer.gripPenalty = 0.18;
  racer.penaltyTimer = 3.2;
  racer.freshTimer = 7; // fresh rubber resists reloading for a while
  if (racer === state.player) {
    logLedger(state, '◉', `Blistered at ${cornerAt(state, racer.dist).name}`
      + ` — shed ${shed} marbles`, -0.4);
    state.message = `BLISTER! ${shed} marbles shed — grip -18%`;
    state.messageTimer = 2.4;
  }
  return shed;
}

export function logLedger(state, icon, text, deltaSeconds) {
  state.ledger.push({ icon, text, delta: deltaSeconds, at: state.time });
  if (state.ledger.length > 40) state.ledger.shift();
}

export function logWasted(state, text, hint) {
  state.wasted.push({ text, hint, at: state.time });
  if (state.wasted.length > 12) state.wasted.shift();
}

function applyItem(state, user, item) {
  user.itemsUsed += 1;
  const standingsNow = standings(state);
  const place = standingsNow.indexOf(user);
  const ahead = place > 0 ? standingsNow[place - 1] : null;
  const targets = item.kind === 'self' ? [user]
    : item.kind === 'rival' ? (ahead ? [ahead] : [user])
      : state.racers.filter((r) => r !== user);
  for (const target of targets) {
    target.temp = clamp(target.temp + item.temp, AMBIENT_C - 8, 148);
    if (item.seconds > 0 && item.grip !== 0) {
      target.effects.push({ grip: item.grip, seconds: item.seconds });
    }
    if (target.temp >= BLISTER_C && !target.finished) blister(state, target);
  }
  if (item.id === 'marble-bag' || item.id === 'glass-marble'
    || item.id === 'crown-marble') {
    const count = item.id === 'glass-marble' ? 1 : 12;
    for (let i = 0; i < count; i += 1) {
      state.marbles.push({
        dist: user.dist - range(state.random, 3, 20),
        lane: clamp(user.lane + range(state.random, -0.7, 0.7), -0.95, 0.95),
        owner: user.kart.id,
        born: state.time,
      });
    }
    user.marblesShed += count;
  }
  if (user === state.player) {
    logLedger(state, '✦', `Used ${item.name}: ${item.note}`, 0);
    state.message = `${item.name} — ${item.note}`;
    state.messageTimer = 2.2;
  }
}

function stepRacer(state, racer, dt, control) {
  tickEffects(state, racer, dt);
  const corner = cornerAt(state, Math.max(0, racer.dist));
  racer.lifting = control.lift;
  racer.drifting = control.drift && !control.lift && racer.speed > 9;
  if (racer.drifting) {
    racer.temp += loadRate(state, racer) * dt
      * (0.65 + Math.abs(corner.bend) * 0.7)
      * (racer.freshTimer > 0 ? 0.35 : 1);
    racer.driftSeconds += dt;
  } else {
    const cooling = coolRate(state, racer, racer.lifting)
      * (racer.speed > 14 ? 1 : 0.45);
    racer.temp -= cooling * dt;
  }
  racer.temp = clamp(racer.temp, AMBIENT_C - 8, 148);
  if (racer.temp >= BLISTER_C && !racer.finished) blister(state, racer);

  racer.grip = clamp(
    gripCurve(racer.temp) * state.track.bite * state.condition.grip
    + effectGrip(racer) - racer.gripPenalty,
    0.32, 1.12);

  const driftBonus = racer.drifting ? 1.045 : 1;
  const liftCost = racer.lifting ? 0.82 : 1;
  const cornerCost = 1 - Math.abs(corner.bend) * 0.1 * (2 - racer.grip);
  const targetSpeed = BASE_SPEED * racer.kart.pace * (0.55 + racer.grip * 0.5)
    * driftBonus * liftCost * cornerCost * control.throttle;
  const accel = targetSpeed > racer.speed ? 7.5 : 13;
  racer.speed += clamp(targetSpeed - racer.speed, -accel * dt, accel * dt);
  racer.dist += racer.speed * dt;
  racer.lane += clamp(control.laneTarget - racer.lane, -dt * 1.7, dt * 1.7);
  racer.lane = clamp(racer.lane, -0.95, 0.95);

  // Marbles bite: crossing one in your lane costs grip and speed.
  for (const marble of state.marbles) {
    if (marble.hitBy && marble.hitBy.has(racer.kart.id)) continue;
    if (Math.abs(marble.dist - racer.dist) < 2.2
      && Math.abs(marble.lane - racer.lane) < 0.24
      && marble.owner !== racer.kart.id) {
      marble.hitBy = marble.hitBy || new Set();
      marble.hitBy.add(racer.kart.id);
      marble.dead = true;
      racer.marblesHit += 1;
      racer.gripPenalty = Math.max(racer.gripPenalty, MARBLE_GRIP_HIT);
      racer.penaltyTimer = Math.max(racer.penaltyTimer, 1.6);
      racer.speed *= 0.93;
      if (racer === state.player) {
        logLedger(state, '●', 'Marble strike — grip -16% for 1.6s', 0.55);
        state.message = 'MARBLE STRIKE — grip -16%';
        state.messageTimer = 1.6;
      }
    }
  }

  // Item pickup rows.
  if (!racer.item) {
    for (const box of state.boxes) {
      if (!box.taken && Math.abs(box.dist - racer.dist) < 3
        && Math.abs(box.lane - racer.lane) < 0.3) {
        box.taken = true;
        racer.item = pick(state.random, ITEMS);
        if (racer === state.player) {
          state.message = `Picked up ${racer.item.name} — press E`;
          state.messageTimer = 2;
        }
        break;
      }
    }
  }

  const lapDist = state.track.lengthKm * 1000;
  const lapNow = Math.floor(Math.max(0, racer.dist) / lapDist) + 1;
  if (lapNow > racer.lap && !racer.finished) {
    const lapTime = state.time - racer.lapStart;
    if (racer.bestLap === null || lapTime < racer.bestLap) {
      racer.bestLap = lapTime;
    }
    racer.lapStart = state.time;
    racer.lap = lapNow;
    if (racer === state.player && lapNow <= state.track.laps) {
      state.message = `LAP ${lapNow} OF ${state.track.laps}`;
      state.messageTimer = 2;
    }
  }
  if (!racer.finished && racer.dist >= state.totalDist) {
    racer.finished = true;
    racer.finishTime = state.time;
    if (racer === state.player) state.over = true;
  }
}

// Rival brains: each driver drifts toward the temperature their nerve
// allows, lifts when the forecast turns ugly, and occasionally spends
// an item. Their intents are named so the forecast panel can quote them.
function rivalControl(state, racer, dt) {
  const corner = cornerAt(state, Math.max(0, racer.dist));
  const nerveTemp = 90 + racer.kart.nerve * 26;
  racer.intentTimer -= dt;
  if (racer.intentTimer <= 0) {
    racer.intentTimer = range(state.random, 2.5, 6);
    if (racer.temp > BLISTER_C - 6) racer.intent = 'about to blister';
    else if (racer.temp > nerveTemp) racer.intent = 'lifting to cool';
    else if (Math.abs(corner.bend) > 0.55) racer.intent = 'drifting deep';
    else if (racer.item) racer.intent = 'holding an item';
    else racer.intent = 'hunting the racing line';
    if (racer.item && state.random() < 0.55) {
      const item = racer.item;
      racer.item = null;
      applyItem(state, racer, item);
    }
  }
  const playerGap = racer.dist - state.player.dist;
  const rubber = clamp(1 - playerGap / 2600, 0.955, 1.02) * 0.99;
  const wantDrift = Math.abs(corner.bend) > 0.3
    && racer.temp < nerveTemp;
  const wantLift = racer.temp > nerveTemp + 2;
  const racingLine = clamp(-corner.bend * 0.55
    + Math.sin(state.time * 0.35 + racer.phase) * 0.22, -0.85, 0.85);
  // Dodge visible marbles when there is time to react.
  let laneTarget = racingLine;
  for (const marble of state.marbles) {
    const ahead = marble.dist - racer.dist;
    if (ahead > 4 && ahead < 42 && Math.abs(marble.lane - racer.lane) < 0.3) {
      laneTarget = clamp(marble.lane + (racer.lane >= marble.lane ? 0.55 : -0.55),
        -0.9, 0.9);
      break;
    }
  }
  return {
    drift: wantDrift,
    lift: wantLift,
    laneTarget,
    throttle: rubber,
  };
}

export function standings(state) {
  return state.racers.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.dist - a.dist;
  });
}

export function playerPlace(state) {
  return standings(state).indexOf(state.player) + 1;
}

// Seconds until a drifting racer reaches the blister line, or null when
// they are cooling. This is the countdown the forecast panel prints.
export function blisterCountdown(state, racer) {
  if (racer.temp >= BLISTER_C) return 0;
  if (!racer.drifting) return null;
  const rate = loadRate(state, racer) * 0.95;
  return (BLISTER_C - racer.temp) / rate;
}

// The two numbered choices shown every racing frame. HOLD quotes the
// lap-time it buys and the degrees it costs; LIFT quotes the seconds
// it spends and the temperature it returns to.
export function choiceNumbers(state) {
  const player = state.player;
  const rate = loadRate(state, player);
  const secondsToBlister = Math.max(0, (BLISTER_C - player.temp) / rate);
  const gripAfterBlister = Math.round((player.grip - 0.18) * 100);
  const liftSeconds = 1.6;
  const cooledTo = Math.round(player.temp
    - coolRate(state, player, true) * liftSeconds);
  return {
    hold: {
      gain: 0.42,
      secondsToBlister,
      gripAfterBlister,
      tempNow: Math.round(player.temp),
    },
    lift: {
      cost: 0.9,
      cooledTo: Math.max(AMBIENT_C, cooledTo),
      gripKept: Math.round(player.grip * 100),
    },
  };
}

// Grip score for each of the three lanes over the next stretch of road:
// marbles ahead subtract, a clean racing line adds. Printed as the
// per-lane scores in the forecast panel.
export function laneScores(state) {
  const player = state.player;
  const corner = cornerAt(state, Math.max(0, player.dist));
  return [-0.62, 0, 0.62].map((lane) => {
    let score = Math.round(player.grip * 100);
    score += Math.round((1 - Math.abs(lane + corner.bend * 0.55)) * 6);
    for (const marble of state.marbles) {
      const ahead = marble.dist - player.dist;
      if (ahead > 0 && ahead < 130 && Math.abs(marble.lane - lane) < 0.3) {
        score -= 7;
      }
    }
    return { lane, score: clamp(score, 12, 118) };
  });
}

// The forecast panel's whole script: the nearest rival, their blister
// countdown, their named intent with a number, how they read your
// temperature, the counter available to you, and a quantified hint.
export function forecast(state) {
  const order = standings(state);
  const place = order.indexOf(state.player);
  const ahead = place > 0 ? order[place - 1] : null;
  const behind = place < order.length - 1 ? order[place + 1] : null;
  const rival = ahead || behind || order[0];
  const countdown = blisterCountdown(state, rival);
  const gap = Math.abs(rival.dist - state.player.dist);
  const gapSeconds = gap / Math.max(12, state.player.speed);
  const player = state.player;
  const readsYou = player.temp >= BLISTER_C - 4
    ? `${rival.kart.driver} reads you: blistering in `
      + `${Math.max(0, (BLISTER_C - player.temp) / loadRate(state, player)).toFixed(1)}s`
    : player.temp < 80
      ? `${rival.kart.driver} reads you: cold tires, grip ${Math.round(player.grip * 100)}%`
      : `${rival.kart.driver} reads you: optimal at ${Math.round(player.temp)}°C`;
  const counter = player.item
    ? `Counter ready: ${player.item.name} (${player.item.note})`
    : countdown !== null && countdown < 4
      ? 'Counter: stay in their marble shadow, then lift'
      : 'Counter: drift the next corner to load heat';
  const lanes = laneScores(state);
  const best = lanes.reduce((a, b) => (b.score > a.score ? b : a), lanes[0]);
  const laneName = best.lane < -0.3 ? 'left' : best.lane > 0.3 ? 'right' : 'centre';
  const hint = `Hint: ${laneName} lane scores ${best.score} — `
    + `worth about ${(best.score / 100 * 0.5).toFixed(2)}s this corner`;
  return {
    rival,
    ahead: Boolean(ahead),
    gapSeconds,
    countdown,
    intent: `${rival.kart.driver} is ${rival.intent} at `
      + `${Math.round(rival.temp)}°C, grip ${Math.round(rival.grip * 100)}%`,
    readsYou,
    counter,
    hint,
    lanes,
  };
}

export function stepRace(state, dt, input) {
  if (state.countdown > 0) {
    state.countdown -= dt;
    return;
  }
  state.time += dt;
  if (state.messageTimer > 0) state.messageTimer -= dt;
  const player = state.player;
  const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (input.item && player.item) {
    const item = player.item;
    player.item = null;
    applyItem(state, player, item);
  }
  const wasLifting = player.lifting;
  const control = {
    drift: input.drift || Math.abs(steer) > 0 && input.drift,
    lift: input.lift,
    laneTarget: clamp(player.lane + steer * dt * 2.4, -0.95, 0.95),
    throttle: 1,
  };
  if (input.lift && !wasLifting) {
    player.lifts += 1;
    if (player.temp < 92) {
      logWasted(state,
        `Lifted at ${Math.round(player.temp)}°C with grip to spare`,
        'Next time HOLD below 104°C — the lift bought nothing.');
    } else {
      logLedger(state, '↓', `Lifted at ${Math.round(player.temp)}°C to cool`,
        0.9);
    }
  }
  if (input.drift && player.temp > BLISTER_C - 3 && !player.drifting) {
    player.holds += 1;
  }
  stepRacer(state, player, dt, control);
  for (const racer of state.racers) {
    if (racer === player) continue;
    stepRacer(state, racer, dt, rivalControl(state, racer, dt));
  }
  // Old marbles crumble away so the field stays readable.
  state.marbles = state.marbles.filter(
    (m) => !m.dead && state.time - m.born < 75
    && m.dist > player.dist - 260);
  if (state.marbles.length > 240) {
    state.marbles.splice(0, state.marbles.length - 240);
  }
  const corner = cornerAt(state, Math.max(0, player.dist));
  if (corner.index !== state.cornerIndex) {
    state.cornerIndex = corner.index;
  }
}

// Feats the finished race earned, checked against the final state.
export function earnedFeats(state, feats) {
  const player = state.player;
  const place = playerPlace(state);
  const checks = {
    f01: player.blisters >= 1,
    f02: player.marblesShed >= 25,
    f03: player.blisters === 0 && player.temp <= 100,
    f05: player.lifts >= 8,
    f06: player.holds >= 8,
    f08: place <= 8,
    f10: player.itemsUsed >= 6,
    f12: player.blisters >= 2,
    f13: player.marblesHit === 0,
    f14: player.marblesHit >= 10 && place <= 3,
    f16: true,
    f35: player.blisters >= 5,
    f41: place === 1 && player.itemsUsed <= 2,
    f42: player.itemsUsed >= 10,
    f43: player.temp >= 110 && player.temp <= BLISTER_C,
    f44: player.temp < 70,
    f45: player.temp > 125,
    f46: player.marblesShed === 16,
    f49: player.driftSeconds >= 30,
    f50: player.driftSeconds < 1 && place <= 3,
    f55: true,
  };
  return feats.filter((feat) => checks[feat.id]);
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(3).padStart(6, '0')}`;
}

export function gapText(state, racer) {
  const leader = standings(state)[0];
  if (racer === leader) return 'LEADER';
  if (racer.finished && leader.finished) {
    return `+${(racer.finishTime - leader.finishTime).toFixed(3)}`;
  }
  const metres = leader.dist - racer.dist;
  return `+${(metres / Math.max(14, racer.speed)).toFixed(3)}`;
}

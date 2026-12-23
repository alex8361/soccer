"use strict";
/* Soccer — 2 player, static + PeerJS (same idea as Battleship).
   Host runs the physics; the guest sends key presses and receives
   the game state about 30 times a second. No server needed. */

const $ = (s) => document.querySelector(s);
const canvas = $("#game");
const canvas3dEl = $("#game3d");
const ctx = canvas.getContext("2d");

const W = 2100, H = 1250;
const FIELD = { x: 110, y: 90, w: 1880, h: 1070 };        // playing lines
const GOAL_H = 370;   // big goals                                     // goal mouth height
const GOAL_Y = H / 2 - GOAL_H / 2;
const PLAYER_R = 24, BALL_R = 15;
const GAME_SECONDS = 120;

const PEER_OPTS = {
  config: {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      {
        urls: [
          "turn:openrelay.metered.ca:80",
          "turn:openrelay.metered.ca:443",
          "turn:openrelay.metered.ca:443?transport=tcp",
          "turns:openrelay.metered.ca:443?transport=tcp",
        ],
        username: "openrelayproject",
        credential: "openrelayproject",
      },
    ],
  },
};

/* ---------------- state ---------------- */
let mode = "menu";
let difficulty = "easy";   // easy | normal | hard (vs Computer)
const DIFF_COINS = { easy: 30, normal: 50, hard: 80 };
function oppGoalH() { return mode === "cpu" && difficulty === "hard" ? 225 : GOAL_H; }           // menu | host | guest | cpu | local
let peer = null, conn = null, roomCode = "";
let myIndex = 0;             // 0 = blue (left), 1 = red (right)
let names = ["Blue", "Red"];
const COUNTRIES = [
  ["🇺🇸", "America"], ["🇹🇼", "Taiwan"], ["🇯🇵", "Japan"], ["🇰🇷", "Korea"],
  ["🇧🇷", "Brazil"], ["🇦🇷", "Argentina"], ["🇫🇷", "France"], ["🇩🇪", "Germany"],
  ["🇪🇸", "Spain"], ["🇮🇹", "Italy"], ["🏴󠁧󠁢󠁥󠁮󠁧󠁿", "England"], ["🇵🇹", "Portugal"],
  ["🇳🇱", "Netherlands"], ["🇲🇽", "Mexico"], ["🇨🇦", "Canada"], ["🇦🇺", "Australia"],
  ["🇨🇳", "China"], ["🇮🇳", "India"],
];
let countries = [0, 4];   // America vs Brazil by default
try {
  const saved = JSON.parse(localStorage.getItem("soc-countries") || "null");
  if (Array.isArray(saved)) countries = saved;
} catch (e) {}
function flagOf(i) { return COUNTRIES[countries[i]] ? COUNTRIES[countries[i]][0] : "🏳️"; }
function countryOf(i) { return COUNTRIES[countries[i]] ? COUNTRIES[countries[i]][1] : ""; }
let lastScore = [0, 0];
let confetti = [];
let guestTarget = null;
/* ---------------- coins + store ---------------- */
const STORE = {
  balls: [
    { id: "classic", name: "Classic Ball", icon: "⚽", price: 0, base: "#f8f8f8", patch: "#161616" },
    { id: "fire", name: "Fire Ball", icon: "🔥", price: 150, base: "#ff7a1a", patch: "#7a1500" },
    { id: "ice", name: "Ice Ball", icon: "❄️", price: 150, base: "#cdefff", patch: "#1d6fd1" },
    { id: "rainbow", name: "Rainbow Ball", icon: "🌈", price: 250, base: "#ff9ff3", patch: "#6c2bd9" },
    { id: "gold", name: "Gold Ball", icon: "🏆", price: 400, base: "#ffd83d", patch: "#8a6d00" },
    { id: "galaxy", name: "Galaxy Ball", icon: "🌌", price: 500, base: "#1b1040", patch: "#ffd83d" },
    { id: "lightning", name: "Lightning Ball", icon: "⚡", price: 350, base: "#fff176", patch: "#1565d8" },
    { id: "candy", name: "Candy Ball", icon: "🍭", price: 300, base: "#ffb3d9", patch: "#d81b60" },
    { id: "lava", name: "Lava Ball", icon: "🌋", price: 650, base: "#3a0d00", patch: "#ff5722" },
    { id: "diamond", name: "Diamond Ball", icon: "💎", price: 800, base: "#d8f6ff", patch: "#00acc1" },
  ],
  players: [
    { id: "classic", name: "Blue vs Red", icon: "👕", price: 0,
      kits: [["#1565d8", "#0f4da8", "#0d2f66"], ["#d8232a", "#a8151d", "#5e0d12"]] },
    { id: "forest", name: "Green vs Yellow", icon: "🌲", price: 200,
      kits: [["#16a34a", "#0f7a37", "#083d1e"], ["#ffd83d", "#d9a400", "#5c4a00"]] },
    { id: "royal", name: "Purple vs Orange", icon: "👑", price: 300,
      kits: [["#7c3aed", "#5b21b6", "#2e1065"], ["#ff8c1a", "#d96a00", "#5c2e00"]] },
    { id: "stealth", name: "Black vs Gold", icon: "🕶️", price: 450,
      kits: [["#1f2937", "#111827", "#000000"], ["#eab308", "#a16207", "#422006"]] },
    { id: "candy", name: "Pink vs Teal", icon: "🍬", price: 600,
      kits: [["#ec4899", "#be185d", "#500724"], ["#14b8a6", "#0f766e", "#042f2e"]] },
    { id: "ocean", name: "Ocean vs Coral", icon: "🌊", price: 250,
      kits: [["#0284c7", "#075985", "#082f49"], ["#ff7a59", "#e64a19", "#5c1a00"]] },
    { id: "lime", name: "Lime vs Grape", icon: "🍇", price: 400,
      kits: [["#84cc16", "#4d7c0f", "#1a2e05"], ["#9333ea", "#6b21a8", "#2e1065"]] },
    { id: "silver", name: "Silver vs Bronze", icon: "🥈", price: 550,
      kits: [["#c0c8d4", "#8d99ae", "#3d4756"], ["#b0793f", "#7c4a1e", "#2e1a08"]] },
    { id: "rainbowkit", name: "Rainbow vs Storm", icon: "🌈", price: 750,
      kits: [["#ff5d8f", "#c2185b", "#4a0e2e"], ["#37474f", "#102027", "#000000"]] },
  ],
  backgrounds: [
    { id: "day", name: "Blue Sky", icon: "☀️", price: 0,
      sky: ["#1d6fd1", "#3d9be9", "#6fc3f7", "#a5dcff", "#cdefff"], fog: 0xa5dcff },
    { id: "sunset", name: "Sunset", icon: "🌅", price: 200,
      sky: ["#3b2a6d", "#8a3b8f", "#e05a7a", "#ff9a5c", "#ffd9a0"], fog: 0xffc9a3 },
    { id: "night", name: "Night Game", icon: "🌙", price: 300,
      sky: ["#050914", "#0b1a3a", "#14305e", "#1d4470", "#2a5a8a"], fog: 0x14305e },
    { id: "snow", name: "Snow Day", icon: "⛄", price: 400,
      sky: ["#7fb2d9", "#a8cfe8", "#cfe6f5", "#e8f4fb", "#ffffff"], fog: 0xe8f4fb },
    { id: "desert", name: "Desert", icon: "🏜️", price: 500,
      sky: ["#2a7ab8", "#5cb8d9", "#a8dcd0", "#f2d492", "#ffe9b3"], fog: 0xf2d492 },
    { id: "aurora", name: "Aurora Night", icon: "🌌", price: 600,
      sky: ["#02120f", "#06382e", "#0a6b4f", "#2ee6a8", "#b8ffe0"], fog: 0x0a4a3a },
    { id: "beach", name: "Beach Day", icon: "🏖️", price: 350,
      sky: ["#1a9be0", "#4fc3f7", "#9be7ff", "#d8f7ff", "#fff3c4"], fog: 0xbdefff },
    { id: "storm", name: "Thunderstorm", icon: "⛈️", price: 450,
      sky: ["#1c2433", "#33415c", "#546a8a", "#8296b3", "#b8c6d9"], fog: 0x546a8a },
    { id: "candyland", name: "Candy Land", icon: "🍬", price: 700,
      sky: ["#7b1fa2", "#c2185b", "#ff5d8f", "#ffb3d9", "#ffe3f2"], fog: 0xffb3d9 },
  ],
  moves: [
    { id: "rainbow", name: "Rainbow Flick", icon: "🌈", price: 0 },
    { id: "lob", name: "Mega Lob", icon: "🐸", price: 300 },
    { id: "fastshot", name: "Super Fast Shot", icon: "🚀", price: 350 },
    { id: "header", name: "Power Header", icon: "💥", price: 400 },
    { id: "bicycle", name: "Bicycle Kick", icon: "🤸", price: 450 },
    { id: "tornado", name: "Tornado Spin", icon: "🌀", price: 500 },
  ],
};
const storeState = (() => {
  const load = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  return {
    coins: load("soc-coins", 0),
    owned: load("soc-owned", { balls: ["classic"], players: ["classic"], backgrounds: ["day"], moves: ["rainbow"] }),
    equip: load("soc-equip", { balls: "classic", players: "classic", backgrounds: "day", moves: "rainbow" }),
  };
})();
if (!storeState.owned.moves) storeState.owned.moves = ["rainbow"];
if (!storeState.equip.moves) storeState.equip.moves = "rainbow";
let specialMoves = [storeState.equip.moves, "rainbow"];   // per player; CPU keeps rainbow
function moveItem(id) { return STORE.moves.find((m) => m.id === id) || STORE.moves[0]; }
function saveStore() {
  try {
    localStorage.setItem("soc-coins", JSON.stringify(storeState.coins));
    localStorage.setItem("soc-owned", JSON.stringify(storeState.owned));
    localStorage.setItem("soc-equip", JSON.stringify(storeState.equip));
  } catch (e) {}
  const c = $("#coin-count"), sc = $("#store-coin-count");
  if (c) c.textContent = storeState.coins;
  if (sc) sc.textContent = storeState.coins;
}
function storeItem(cat) {
  return STORE[cat].find((x) => x.id === storeState.equip[cat]) || STORE[cat][0];
}
let coinsAwarded = false;
      // latest state from host (guest smooths toward it)
let sendTimer = 0, inputTimer = 0;

const blankInput = () => ({ up: false, down: false, left: false, right: false, kick: false, jump: false, rainbow: false, slide: false, steal: false, dribble: false, sprint: false });
let inputs = [blankInput(), blankInput()];   // what each player is pressing
let prevKick = [false, false];
let prevJump = [false, false];
let prevRainbow = [false, false];
let prevSlide = [false, false];
let prevSteal = [false, false];
let prevDribble = [false, false];

function newPlayer(i) {
  return {
    x: i === 0 ? FIELD.x + 340 : FIELD.x + FIELD.w - 340,
    y: H / 2, vx: 0, vy: 0,
    dir: i === 0 ? 0 : Math.PI,   // facing angle
    kickCd: 0, runPhase: 0, moving: false, z: 0, vz: 0, kickT: 0, aim: i === 0 ? 0 : Math.PI, strafe: 0, rainbowCd: 0, flickT: 0, slideT: 0, slideCd: 0, slideDir: 0, fallT: 0, stealCd: 0, evadeT: 0, dribbleCd: 0,
  };
}
function newGoalie(i) {
  return {
    x: i === 0 ? FIELD.x + 58 : FIELD.x + FIELD.w - 58,
    y: H / 2, vx: 0, vy: 0, dir: i === 0 ? 0 : Math.PI, aim: i === 0 ? 0 : Math.PI,
    runPhase: 0, moving: false, strafe: 0, z: 0, vz: 0, kickT: 0, flickT: 0, slideT: 0, fallT: 0, saveT: 0,
  };
}
function newDefender(i, slot) {
  const d = newGoalie(i);
  d.team = i; d.slot = slot || 0;
  d.x = i === 0 ? FIELD.x + 260 : FIELD.x + FIELD.w - (slot ? 150 : 260);   // bigger box line; 2nd defender on small box line
  return d;
}
function makeDefenders() {
  const list = [newDefender(0, 0), newDefender(1, 0)];
  if (mode === "cpu" && difficulty !== "easy") list.push(newDefender(1, 1));   // opponent gets 2 defenders
  return list;
}
let game = null;
function resetGame(keepScore) {
  game = {
    players: [newPlayer(0), newPlayer(1)],
    goalies: [newGoalie(0), newGoalie(1)],   // automatic, one in front of each goal
    defenders: makeDefenders(),  // pace on the bigger box line
    ball: { x: W / 2, y: H / 2, vx: 0, vy: 0, spin: 0, z: 0, vz: 0, trail: 0, owner: -1 },  // owner: first touch keeps it; only steal/slide wins it back
    score: keepScore && game ? game.score : [0, 0],
    timeLeft: keepScore && game ? game.timeLeft : GAME_SECONDS,
    phase: "play",          // play | goal | over
    phaseT: 0,
    scorer: -1,
  };
  prevKick = [false, false];
  prevJump = [false, false];
  prevRainbow = [false, false];
  updateScoreboard();
}
resetGame(false);

/* ---------------- sound ---------------- */
let audio = null;
function beep(freq, dur, type, vol, when) {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    const t = audio.currentTime + (when || 0);
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type || "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(audio.destination);
    o.start(t); o.stop(t + dur);
  } catch (e) { /* no sound, no problem */ }
}
const sndKick = () => beep(140, 0.12, "triangle", 0.2);
const sndWhistle = () => { beep(2200, 0.16, "square", 0.05); beep(2200, 0.22, "square", 0.05, 0.2); };
const sndGoal = () => [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.28, "triangle", 0.16, i * 0.13));

/* ---------------- physics (host / cpu / local) ---------------- */
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function stepPlayer(p, inp, dt) {
  if (p.slideCd > 0) p.slideCd = Math.max(0, p.slideCd - dt);
  if (p.stealCd > 0) p.stealCd = Math.max(0, p.stealCd - dt);
  if (p.evadeT > 0) p.evadeT = Math.max(0, p.evadeT - dt);
  if (p.dribbleCd > 0) p.dribbleCd = Math.max(0, p.dribbleCd - dt);
  if (p.fallT > 0) {                       // knocked down by a slide tackle
    p.fallT -= dt;
    p.moving = false; p.strafe = 0;
    p.vx *= Math.max(0, 1 - dt * 6); p.vy *= Math.max(0, 1 - dt * 6);
    p.x += p.vx * dt; p.y += p.vy * dt;
    return;
  }
  if (p.slideT > 0) {                      // sliding: fast lunge, no steering
    p.slideT -= dt;
    const sp = 620 * Math.max(0.25, p.slideT / 0.45);
    p.vx = Math.cos(p.slideDir) * sp;
    p.vy = Math.sin(p.slideDir) * sp;
    p.moving = true; p.strafe = 0;
    p.x = clamp(p.x + p.vx * dt, FIELD.x + PLAYER_R - 14, FIELD.x + FIELD.w - PLAYER_R + 14);
    p.y = clamp(p.y + p.vy * dt, FIELD.y + PLAYER_R, FIELD.y + FIELD.h - PLAYER_R);
    return;
  }
  let dx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  let dy = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
  const len = Math.hypot(dx, dy);
  p.moving = len > 0;
  p.strafe = 0;
  if (len > 0) {
    dx /= len; dy /= len;
    p.aim = Math.atan2(dy, dx);            // kicks can still aim 8 ways
    if (dx !== 0) {
      const target = dx > 0 ? 0 : Math.PI; // face left or right (side profile)
      let turn = target - p.dir;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      p.dir += Math.max(-dt * 14, Math.min(dt * 14, turn));
    } else {
      p.strafe = dy;                       // pure Up/Down = sidestep sideways
    }
    if (dx !== 0 && dy !== 0) p.strafe = dy * 0.6;
    p.runPhase += dt * 13;   // same leg speed for both
  }
  const TOP_SPEED = 300;   // hard top speed, identical for both players
  const accel = 2400;
  p.vx += (dx * TOP_SPEED - p.vx) * Math.min(1, accel * dt / TOP_SPEED);
  p.vy += (dy * TOP_SPEED - p.vy) * Math.min(1, accel * dt / TOP_SPEED);
  if (p.evadeT <= 0) {     // dribble dash is the only burst, and both players have it
    const v = Math.hypot(p.vx, p.vy);
    if (v > TOP_SPEED) { p.vx *= TOP_SPEED / v; p.vy *= TOP_SPEED / v; }
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, FIELD.x + PLAYER_R - 14, FIELD.x + FIELD.w - PLAYER_R + 14);
  p.y = clamp(p.y, FIELD.y + PLAYER_R, FIELD.y + FIELD.h - PLAYER_R);
  // jumping: z is height above the grass
  if (p.z > 0 || p.vz > 0) {
    p.z += p.vz * dt;
    p.vz -= 1550 * dt;
    if (p.z <= 0) { p.z = 0; p.vz = 0; }
  }
  if (p.kickCd > 0) p.kickCd -= dt;
  if (p.kickT > 0) p.kickT -= dt;
  if (p.flickT > 0) p.flickT -= dt;
  if (p.rainbowCd > 0) p.rainbowCd = Math.max(0, p.rainbowCd - dt);
}

function tryKick(i) {
  const p = game.players[i], b = game.ball;
  if (p.kickCd > 0) return;
  if (b.owner != null && b.owner >= 0 && b.owner !== i) return;   // opponent's ball: steal or slide first
  const d = Math.hypot(b.x - p.x, b.y - p.y);
  const airborne = p.z > 26;
  if ((b.z || 0) > 55 && !(airborne && Math.abs((b.z || 0) - p.z) < 85)) return;
  if (d > PLAYER_R + BALL_R + (airborne ? 30 : 18)) return;
  p.kickCd = 0.35;
  p.kickT = 0.34;   // drives the 3D kick animation
  b.owner = -1;     // kicked ball is loose again
  const power = airborne ? 940 : 760;   // a header flies faster!
  if (airborne) beep(520, 0.14, "triangle", 0.16);
  if ((b.z || 0) > 20) { b.vz = -120; b.trail = 0; }
  const aim = p.aim == null ? p.dir : p.aim;
  b.vx = Math.cos(aim) * power + p.vx * 0.35;
  b.vy = Math.sin(aim) * power + p.vy * 0.35;
  sndKick();
}

const RAINBOW_COOLDOWN = 30;
function tryRainbow(i) {
  const p = game.players[i], b = game.ball;
  if (p.rainbowCd > 0 || (b.z || 0) > 30) return;
  if (b.owner != null && b.owner >= 0 && b.owner !== i) return;
  const d = Math.hypot(b.x - p.x, b.y - p.y);
  if (d > PLAYER_R + BALL_R + 20) return;
  const move = specialMoves[i] || "rainbow";
  b.owner = move === "rainbow" || move === "lob" ? i : -1;
  p.rainbowCd = RAINBOW_COOLDOWN;
  p.flickT = 0.55;
  p.kickT = 0.34;
  p.kickCd = 0.4;
  const aim = p.aim == null ? p.dir : p.aim;
  const ca = Math.cos(aim), sa = Math.sin(aim);
  if (move === "fastshot") {            // 🚀 rocket straight at goal
    b.vx = ca * 1450; b.vy = sa * 1450; b.vz = 180; b.trail = 1.3;
    [300, 600, 1200].forEach((f, k) => beep(f, 0.14, "sawtooth", 0.14, k * 0.05));
  } else if (move === "bicycle") {      // 🤸 flip and smash it over everyone
    p.flickT = 0.9; p.vz = 520; p.z = Math.max(p.z, 2);
    b.vx = ca * 950; b.vy = sa * 950; b.vz = 620; b.trail = 1.5;
    [500, 900, 1400, 1900].forEach((f, k) => beep(f, 0.15, "triangle", 0.15, k * 0.06));
  } else if (move === "tornado") {      // 🌀 spinning curving shot
    b.vx = ca * 850 - sa * 420; b.vy = sa * 850 + ca * 420; b.vz = 420; b.trail = 1.6; b.spin = 14;
    [400, 700, 1000, 700, 1100].forEach((f, k) => beep(f, 0.13, "sine", 0.15, k * 0.06));
  } else if (move === "header") {       // 💥 leap and head it fast
    p.vz = 640; p.z = Math.max(p.z, 2);
    b.z = 70; b.vx = ca * 1100; b.vy = sa * 1100; b.vz = 120; b.trail = 1.2;
    beep(180, 0.2, "triangle", 0.22); beep(900, 0.14, "square", 0.08, 0.05);
  } else if (move === "lob") {          // 🐸 giant lob over the defense
    b.vx = ca * 330 + p.vx * 0.3; b.vy = sa * 330 + p.vy * 0.3; b.vz = 980; b.trail = 1.6;
    [520, 780, 1040].forEach((f, k) => beep(f, 0.18, "sine", 0.14, k * 0.09));
  } else {                              // 🌈 default rainbow flick
    b.vx = ca * 170 + p.vx * 0.3;
    b.vy = sa * 170 + p.vy * 0.3;
    b.vz = 650;
    b.trail = 1.3;
    [660, 880, 1100, 1320].forEach((f, k) => beep(f, 0.16, "triangle", 0.13, k * 0.07));
  }
}

const SLIDE_COOLDOWN = 4;
function trySlide(i) {
  const p = game.players[i];
  if (p.slideCd > 0 || p.slideT > 0 || p.fallT > 0 || p.z > 0) return;
  p.slideT = 0.45;
  p.slideCd = SLIDE_COOLDOWN;
  p.slideDir = p.aim == null ? p.dir : p.aim;
  beep(180, 0.22, "sawtooth", 0.05);
}
function checkSlideHits(i) {
  const p = game.players[i], opp = game.players[1 - i], b = game.ball;
  if (opp.evadeT > 0) return;   // dribble dash dodges the slide too
  if (p.slideT <= 0) return;
  // win the ball: knock it away in the slide direction
  if ((b.z || 0) < 42 && Math.hypot(b.x - p.x, b.y - p.y) < PLAYER_R + BALL_R + 16) {
    b.owner = i;   // slide tackle wins the ball
    b.vx = Math.cos(p.slideDir) * 640 + p.vx * 0.25;
    b.vy = Math.sin(p.slideDir) * 640 + p.vy * 0.25;
    sndKick();
  }
  // tackle the opponent: they fall down and lose the ball
  if (opp.fallT <= 0 && opp.z < 24 && Math.hypot(opp.x - p.x, opp.y - p.y) < PLAYER_R * 2 + 14) {
    opp.fallT = 1.3;
    opp.vx = Math.cos(p.slideDir) * 300;
    opp.vy = Math.sin(p.slideDir) * 300;
    if (Math.hypot(b.x - opp.x, b.y - opp.y) < 90 && (b.z || 0) < 42) {
      b.owner = i;
      b.vx = Math.cos(p.slideDir) * 520;
      b.vy = Math.sin(p.slideDir) * 520;
    }
    beep(90, 0.25, "triangle", 0.22);
    beep(1200, 0.12, "square", 0.05, 0.05);   // referee whistle chirp
  }
}

let goalieT = 0;
function stepGoalies(dt) {
  goalieT += dt;
  const b = game.ball;
  game.goalies.forEach((g, i) => {
    if (g.saveT > 0) g.saveT -= dt;
    // patrol side to side across the goal mouth at all times, never stopping
    const gh = i === 1 ? oppGoalH() : GOAL_H;
    const patrol = H / 2 + Math.sin(goalieT / 0.8 + i * 2.1) * (gh / 2 - 42);
    const targetY = clamp(patrol, H / 2 - gh / 2 + 42, H / 2 + gh / 2 - 42);
    const dy = targetY - g.y;
    g.vy = clamp(dy * 5, -320, 320);   // fast pacing goalies
    g.y += g.vy * dt;
    g.moving = Math.abs(g.vy) > 8;
    g.strafe = g.moving ? Math.sign(g.vy) : 0;    // sidestepping across the goal
    if (g.moving) g.runPhase += dt * 13;
    // step out a little when the ball gets close
    const distBall = Math.hypot(b.x - g.x, b.y - g.y);
    const homeX = i === 0 ? FIELD.x + 58 : FIELD.x + FIELD.w - 58;
    const outX = homeX + (i === 0 ? 1 : -1) * (distBall < 330 ? 42 : 0);
    g.vx = (outX - g.x) * 4;
    g.x += g.vx * dt;
  });
  // defenders: pace side to side on the bigger box line, just like the goalie
  (game.defenders || []).forEach((g, i) => {
    if (g.saveT > 0) g.saveT -= dt;
    const patrol = H / 2 + Math.sin(goalieT / 0.8 + i * 2.1 + Math.PI) * (290 - 42);
    const targetY = clamp(patrol, H / 2 - 290 + 42, H / 2 + 290 - 42);
    const dy = targetY - g.y;
    g.vy = clamp(dy * 5, -320, 320);
    g.y += g.vy * dt;
    g.moving = Math.abs(g.vy) > 8;
    g.strafe = g.moving ? Math.sign(g.vy) : 0;
    if (g.moving) g.runPhase += dt * 13;
    g.x = g.team === 0 ? FIELD.x + 260 : FIELD.x + FIELD.w - (g.slot ? 150 : 260);
  });
}

const STEAL_COOLDOWN = 3;
function trySteal(i) {
  const p = game.players[i], opp = game.players[1 - i], b = game.ball;
  if (p.stealCd > 0 || p.fallT > 0 || p.slideT > 0 || p.z > 0) return;
  p.stealCd = STEAL_COOLDOWN;
  p.kickT = 0.3;   // poke animation
  const dBall = Math.hypot(b.x - p.x, b.y - p.y);
  const dOpp = Math.hypot(opp.x - p.x, opp.y - p.y);
  if (opp.evadeT > 0 || (b.z || 0) > 42 || dBall > 105 || dOpp > 150) { beep(200, 0.08, "sine", 0.05); return; }  // whiff / evaded
  // poke it away from the opponent, toward your own feet / running direction
  const aim = p.aim == null ? p.dir : p.aim;
  b.vx = Math.cos(aim) * 250 + p.vx * 0.45;
  b.vy = Math.sin(aim) * 250 + p.vy * 0.45;
  b.owner = i;   // steal wins the ball
  b.stealGrace = 0.65; b.stealOwner = i;          // you keep it while it settles at your feet
  opp.kickCd = Math.max(opp.kickCd, 0.55);        // opponent can't instantly win it back
  opp.vx += Math.cos(aim) * 90; opp.vy += Math.sin(aim) * 90;   // little stumble
  beep(760, 0.12, "triangle", 0.16);
  beep(1140, 0.14, "triangle", 0.12, 0.07);
}

const DRIBBLE_COOLDOWN = 4;
function tryDribble(i) {
  const p = game.players[i], b = game.ball;
  if (p.dribbleCd > 0 || p.fallT > 0 || p.slideT > 0 || p.z > 0) return;
  p.dribbleCd = DRIBBLE_COOLDOWN;
  p.evadeT = 0.85;                       // steals and slides can't touch you
  const dir = i === 0 ? 1 : -1;          // dash toward the goal you attack (Blue: to the right)
  p.vx = dir * 760;
  p.dir = dir > 0 ? 0 : Math.PI;
  p.aim = p.dir;
  if (b.owner === i || Math.hypot(b.x - p.x, b.y - p.y) < 95) {
    b.owner = i;
    b.vx = dir * 700; b.vy *= 0.2;       // ball glued ahead while you burst past
  }
  beep(520, 0.1, "sawtooth", 0.07);
  beep(880, 0.14, "sawtooth", 0.07, 0.07);
}

function stepBall(dt) {
  const b = game.ball;
  if ((b.z || 0) > 0 || (b.vz || 0) > 0) {
    b.z += b.vz * dt;
    b.vz -= 1020 * dt;
    if (b.z <= 0) { b.z = 0; b.vz = Math.abs(b.vz) > 240 ? -b.vz * 0.42 : 0; }
  }
  if (b.trail > 0) b.trail -= dt;
  if (b.stealGrace > 0) b.stealGrace -= dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const friction = Math.pow((b.z || 0) > 12 ? 0.86 : 0.32, dt);   // air vs grass
  b.vx *= friction; b.vy *= friction;
  if (Math.hypot(b.vx, b.vy) < 6) { b.vx = 0; b.vy = 0; }
  b.spin += Math.hypot(b.vx, b.vy) * dt / BALL_R;

  const mouthL = (b.z || 0) < 95 && b.y > GOAL_Y + 6 && b.y < GOAL_Y + GOAL_H - 6;
  const oh = oppGoalH();
  const mouthR = (b.z || 0) < 95 && b.y > H / 2 - oh / 2 + 6 && b.y < H / 2 + oh / 2 - 6;
  // top / bottom walls
  if (b.y < FIELD.y + BALL_R) { b.y = FIELD.y + BALL_R; b.vy = Math.abs(b.vy) * 0.72; }
  if (b.y > FIELD.y + FIELD.h - BALL_R) { b.y = FIELD.y + FIELD.h - BALL_R; b.vy = -Math.abs(b.vy) * 0.72; }
  // left / right: goal or bounce
  if (b.x < FIELD.x + BALL_R) {
    if (mouthL) {
      if (b.x < FIELD.x - 26) return goalScored(1);
    } else { b.x = FIELD.x + BALL_R; b.vx = Math.abs(b.vx) * 0.72; }
  }
  if (b.x > FIELD.x + FIELD.w - BALL_R) {
    if (mouthR) {
      if (b.x > FIELD.x + FIELD.w + 26) return goalScored(0);
    } else { b.x = FIELD.x + FIELD.w - BALL_R; b.vx = -Math.abs(b.vx) * 0.72; }
  }
  // goal posts
  for (const [px, ph] of [[FIELD.x, GOAL_H], [FIELD.x + FIELD.w, oppGoalH()]]) {
    for (const py of [H / 2 - ph / 2, H / 2 + ph / 2]) {
      const dx = b.x - px, dy = b.y - py, d = Math.hypot(dx, dy);
      if (d > 0 && d < BALL_R + 7) {
        const nx = dx / d, ny = dy / d;
        b.x = px + nx * (BALL_R + 7); b.y = py + ny * (BALL_R + 7);
        const dot = b.vx * nx + b.vy * ny;
        if (dot < 0) { b.vx -= 1.8 * dot * nx; b.vy -= 1.8 * dot * ny; beep(900, 0.08, "square", 0.05); }
      }
    }
  }
  // goalie + defender blocks (rainbow over them works)
  const blockers = game.goalies.map((g, i) => [g, i]).concat((game.defenders || []).map((g) => [g, g.team]));
  for (const [g, side] of blockers) {
    if ((b.z || 0) > 72) continue;
    const dx = b.x - g.x, dy = b.y - g.y, d = Math.hypot(dx, dy);
    const min = 34 + BALL_R;
    if (d > 0 && d < min) {
      const out = side === 0 ? 1 : -1;
      b.x = g.x + (dx / d) * min; b.y = g.y + (dy / d) * min;
      b.owner = -1;                                  // save makes it loose
      b.vx = out * 560;                              // punched away from goal
      b.vy = (dy / d) * 430 + g.vy * 0.4;
      if (g.saveT <= 0) { g.saveT = 0.6; g.kickT = 0.34; beep(240, 0.16, "triangle", 0.2); }
    }
  }
  // possession ends if the owner lets the ball get far away (loose ball)
  if (b.owner != null && b.owner >= 0 && (b.z || 0) <= 28) {
    const ow = game.players[b.owner];
    if (Math.hypot(b.x - ow.x, b.y - ow.y) > 240 && Math.hypot(b.vx, b.vy) < 260) b.owner = -1;
  }
  // dribbling: a player close to a slow ball keeps it at their feet with
  // little touches in whatever direction they move — left, right, and
  // up/down the field (sidestepping) too
  if ((b.z || 0) <= 28 && (b.vz || 0) <= 220 && Math.hypot(b.vx, b.vy) < 560) {
    let owner = null, ownerD = 1e9;
    game.players.forEach((p, pi) => {
      if (p.z > 38 || p.fallT > 0 || p.slideT > 0 || (p.kickT > 0 && b.owner !== pi)) return;
      if (b.owner != null && b.owner >= 0 && b.owner !== pi) return;   // opponent's ball: only steal/slide gets it
      if ((b.stealGrace || 0) > 0 && b.stealOwner !== pi) return;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < PLAYER_R + BALL_R + (b.owner === pi ? 130 : 44) && d < ownerD) { owner = p; ownerD = d; }
    });
    if (owner) {
      b.owner = game.players.indexOf(owner);   // first touch claims possession
      const sp = Math.hypot(owner.vx, owner.vy);
      if (sp > 24) {
        const sprinting = sp > 300;
        const ahead = PLAYER_R + BALL_R + (sprinting ? 10 : -5);  // ball stays tight at the feet; sprint = slightly bigger touches
        const tx = owner.x + (owner.vx / sp) * ahead;
        const ty = owner.y + (owner.vy / sp) * ahead;
        b.vx = owner.vx + (tx - b.x) * 18;
        b.vy = owner.vy + (ty - b.y) * 18;
      } else {
        b.vx *= 0.72; b.vy *= 0.72;   // settle at the feet when standing
      }
    }
  }
  // players block the ball (but cannot take an opponent's owned ball by bumping)
  game.players.forEach((p, pi) => {
    if (b.owner != null && b.owner >= 0 && b.owner !== pi) return;
    if (p.z > 38) return;   // jumped clean over the ball
    if ((b.z || 0) > 28 || (b.vz || 0) > 220) return;   // rainbow flick rising / overhead
    const dx = b.x - p.x, dy = b.y - p.y;
    const d = Math.hypot(dx, dy), min = PLAYER_R + BALL_R;
    if (d > 0 && d < min) {
      const nx = dx / d, ny = dy / d;
      b.x = p.x + nx * min; b.y = p.y + ny * min;
      const push = Math.max(0, p.vx * nx + p.vy * ny);
      b.vx = nx * (push * 1.15 + 40) + b.vx * 0.25;
      b.vy = ny * (push * 1.15 + 40) + b.vy * 0.25;
    }
  });
}

function goalScored(scorer) {
  game.score[scorer]++;
  game.scorer = scorer;
  game.phase = "goal";
  game.phaseT = 2.4;
  sndGoal(); sndWhistle();
  burstConfetti(scorer === 0 ? FIELD.x + FIELD.w : FIELD.x);
  updateScoreboard();
}

function kickoff() {
  const score = game.score, timeLeft = game.timeLeft;
  const cds = game.players.map((pl) => pl.rainbowCd);
  game.players = [newPlayer(0), newPlayer(1)];
  game.players.forEach((pl, i) => { pl.rainbowCd = cds[i]; });
  game.ball = { x: W / 2, y: H / 2, vx: 0, vy: 0, spin: 0, z: 0, vz: 0, trail: 0 };
  game.score = score; game.timeLeft = timeLeft;
  game.phase = "play"; game.scorer = -1;
  prevKick = [false, false];
  prevJump = [false, false];
  prevRainbow = [false, false];
  prevSlide = [false, false];
  prevSteal = [false, false];
  prevDribble = [false, false];
}

function simulate(dt) {
  if (game.phase === "goal") {
    game.phaseT -= dt;
    game.ball.x += game.ball.vx * dt * 0.3;
    game.ball.y += game.ball.vy * dt * 0.3;
    if (game.phaseT <= 0) {
      if (game.score[0] >= 5 || game.score[1] >= 5 || game.timeLeft <= 0) endGame(); else kickoff();   // first to 5 wins
    }
    return;
  }
  if (game.phase !== "play") return;

  game.timeLeft -= dt;
  if (game.timeLeft <= 0) { game.timeLeft = 0; endGame(); return; }

  for (let i = 0; i < 2; i++) {
    const pl = game.players[i];
    if (inputs[i].jump && !prevJump[i] && pl.z === 0 && pl.fallT <= 0 && pl.slideT <= 0) { pl.vz = 560; beep(300, 0.1, "sine", 0.06); }
    prevJump[i] = inputs[i].jump;
    stepPlayer(pl, inputs[i], dt);
    if (inputs[i].kick && !prevKick[i]) tryKick(i);
    prevKick[i] = inputs[i].kick;
    if (inputs[i].rainbow && !prevRainbow[i]) tryRainbow(i);
    prevRainbow[i] = inputs[i].rainbow;
    if (inputs[i].slide && !prevSlide[i]) trySlide(i);
    prevSlide[i] = inputs[i].slide;
    if (inputs[i].steal && !prevSteal[i]) trySteal(i);
    prevSteal[i] = inputs[i].steal;
    if (inputs[i].dribble && !prevDribble[i]) tryDribble(i);
    prevDribble[i] = inputs[i].dribble;
    checkSlideHits(i);
  }
  // players bump into each other
  const [a, b] = game.players;
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
  if (d > 0 && d < PLAYER_R * 2 && a.z < 38 && b.z < 38) {
    const push = (PLAYER_R * 2 - d) / 2, nx = dx / d, ny = dy / d;
    // the ball owner can't be shoved off the ball — only steal/slide wins it
    if (game.ball.owner === 0) { b.x += nx * push * 2; b.y += ny * push * 2; }
    else if (game.ball.owner === 1) { a.x -= nx * push * 2; a.y -= ny * push * 2; }
    else {
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
    }
  }
  stepGoalies(dt);
  stepBall(dt);
}

let celebT = 0;
function endGame() {
  game.phase = "over";
  sndWhistle();
  celebT = performance.now();
  const winner = game.score[0] === game.score[1] ? -1 : game.score[0] > game.score[1] ? 0 : 1;
  if (winner >= 0) {
    // victory lap first: winner runs across the field holding their country flag
    showOverlay(false);
    burstConfetti(W / 2); burstConfetti(FIELD.x + 200); burstConfetti(FIELD.x + FIELD.w - 200);
    [523, 659, 784, 1046].forEach((f, k) => beep(f, 0.35, "triangle", 0.16, k * 0.16));
    setTimeout(showEnd, 5200);
  } else showEnd();
}

/* ---------------- computer player (red) ---------------- */
let cpuTimer = 0, cpuWander = null;
function cpuThink(dt) {
  const me = game.players[1], b = game.ball;
  if (game.phase !== "play") { inputs[1] = blankInput(); return; }
  cpuTimer -= dt;
  if (cpuTimer > 0) return;          // slow reactions: only rethinks a few times a second
  cpuTimer = difficulty === "hard" ? 0.22 : difficulty === "normal" ? 0.3 : 0.38;
  const inp = blankInput();
  if (Math.random() < (difficulty === "hard" ? 0.12 : difficulty === "normal" ? 0.2 : 0.3)) {
    cpuWander = { x: me.x + (Math.random() - 0.5) * 520, y: me.y + (Math.random() - 0.5) * 420 };
  } else cpuWander = null;
  // Aim: get behind the ball (on the right side of it), then shoot left.
  const targetGoal = { x: FIELD.x, y: H / 2 };
  const gx = targetGoal.x - b.x, gy = targetGoal.y - b.y;
  const gl = Math.hypot(gx, gy) || 1;
  const behindX = b.x - (gx / gl) * (PLAYER_R + BALL_R - 4);
  const behindY = b.y - (gy / gl) * (PLAYER_R + BALL_R - 4);
  const ballComingFast = b.vx > 260 && b.x > W * 0.55;
  let tx = cpuWander ? cpuWander.x : behindX, ty = cpuWander ? cpuWander.y : behindY;
  if (ballComingFast && Math.random() < (difficulty === "hard" ? 0.75 : difficulty === "normal" ? 0.55 : 0.4)) { tx = b.x + 30; ty = b.y; }
  const dx = tx - me.x, dy = ty - me.y;
  if (dx < -8) inp.left = true; else if (dx > 8) inp.right = true;
  if (dy < -8) inp.up = true; else if (dy > 8) inp.down = true;
  inp.sprint = false;   // computer gets no speed boost
  const distBall = Math.hypot(b.x - me.x, b.y - me.y);
  const aligned = me.x > b.x - 6;                            // ball is goal-side of me
  if (distBall < 86 && Math.hypot(b.vx, b.vy) > 430 && me.z === 0 && Math.random() < 0.3) inp.jump = true;
  const oppDist = Math.hypot(game.players[0].x - me.x, game.players[0].y - me.y);
  if (me.rainbowCd <= 0 && distBall < PLAYER_R + BALL_R + 16 && oppDist < 150 && Math.random() < 0.06) {
    me.aim = Math.PI;   // flick it over you, toward your goal
    inp.rainbow = true;
  }
  if (me.dribbleCd <= 0 && game.ball.owner === 1 && oppDist < 170 && Math.random() < 0.18) inp.dribble = true;
  if (me.stealCd <= 0 && oppDist < 130 && distBall > 40 && distBall < 105 && Math.random() < 0.14) {
    me.aim = Math.PI;
    inp.steal = true;
  }
  if (distBall < PLAYER_R + BALL_R + 14 && aligned && Math.random() < 0.55) {
    // sloppy aim: often kicks wide of your goal
    me.aim = Math.atan2(targetGoal.y - me.y, targetGoal.x - me.x) + (Math.random() - 0.5) * (difficulty === "hard" ? 0.4 : difficulty === "normal" ? 0.6 : 0.85);
    inp.kick = true;
  }
  inputs[1] = inp;
}

/* ---------------- drawing ---------------- */
function drawField() {
  // grass stripes
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? "#2e9e44" : "#35ad4d";
    ctx.fillRect(i * (W / 12), 0, W / 12, H);
  }
  ctx.strokeStyle = "rgba(255,255,255,.92)";
  ctx.lineWidth = 4;
  ctx.strokeRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);
  // halfway line + center circle
  ctx.beginPath(); ctx.moveTo(W / 2, FIELD.y); ctx.lineTo(W / 2, FIELD.y + FIELD.h); ctx.stroke();
  ctx.beginPath(); ctx.arc(W / 2, H / 2, 78, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.arc(W / 2, H / 2, 6, 0, Math.PI * 2); ctx.fill();
  // penalty boxes
  ctx.strokeRect(FIELD.x, H / 2 - 290, 260, 580);
  ctx.strokeRect(FIELD.x + FIELD.w - 180, H / 2 - 290, 260, 580);
  ctx.strokeRect(FIELD.x, H / 2 - 145, 105, 290);
  ctx.strokeRect(FIELD.x + FIELD.w - 72, H / 2 - 145, 105, 290);
  // corner arcs
  for (const [cx, cy, a0] of [[FIELD.x, FIELD.y, 0], [FIELD.x + FIELD.w, FIELD.y, Math.PI / 2],
                              [FIELD.x + FIELD.w, FIELD.y + FIELD.h, Math.PI], [FIELD.x, FIELD.y + FIELD.h, -Math.PI / 2]]) {
    ctx.beginPath(); ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2); ctx.stroke();
  }
  drawGoal(FIELD.x, -1, "#1565d8");
  drawGoal(FIELD.x + FIELD.w, 1, "#d8232a");
}
function drawGoal(x, side, color) {
  const depth = 34;
  const gx = side < 0 ? x - depth : x;
  ctx.fillStyle = "rgba(255,255,255,.28)";
  ctx.fillRect(gx, GOAL_Y, depth, GOAL_H);
  ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1.5;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(gx + (depth / 4) * i, GOAL_Y); ctx.lineTo(gx + (depth / 4) * i, GOAL_Y + GOAL_H); ctx.stroke();
  }
  for (let i = 1; i < 8; i++) {
    ctx.beginPath(); ctx.moveTo(gx, GOAL_Y + (GOAL_H / 8) * i); ctx.lineTo(gx + depth, GOAL_Y + (GOAL_H / 8) * i); ctx.stroke();
  }
  ctx.strokeStyle = color; ctx.lineWidth = 6;
  ctx.strokeRect(gx, GOAL_Y, depth, GOAL_H);
  ctx.fillStyle = "#fff";
  for (const py of [GOAL_Y, GOAL_Y + GOAL_H]) {
    ctx.beginPath(); ctx.arc(x, py, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.stroke();
  }
}

function drawPlayer(p, i) {
  const jersey = i >= 2 ? (i === 2 ? "#ffd83d" : "#22c55e") : (i === 0 ? "#1565d8" : "#d8232a");
  const shorts = i >= 2 ? "#151515" : (i === 0 ? "#0d3f86" : "#7d1015");
  const groundY = p.y;
  const lift = p.z || 0;
  p = Object.assign({}, p, { y: p.y - lift });   // body rises, shadow stays
  const scale = 1 + lift / 300;
  // shadow (shrinks as you jump higher)
  ctx.fillStyle = "rgba(0,0,0,.25)";
  ctx.beginPath(); ctx.ellipse(p.x, groundY + PLAYER_R - 2, PLAYER_R * 0.95 * (1 - lift / 260), 9 * (1 - lift / 320), 0, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(p.x, p.y); ctx.scale(scale, scale); ctx.translate(-p.x, -p.y);
  // running legs
  const swing = lift > 10 ? 3 : (p.moving ? Math.sin(p.runPhase) * 11 : 0);
  ctx.strokeStyle = shorts; ctx.lineWidth = 9; ctx.lineCap = "round";
  for (const s of [1, -1]) {
    const lx = p.x + Math.cos(p.dir) * swing * s - Math.sin(p.dir) * 9 * s;
    const ly = p.y + 12 + Math.sin(p.dir) * swing * s + Math.cos(p.dir) * 9 * s;
    ctx.beginPath(); ctx.moveTo(p.x, p.y + 8); ctx.lineTo(lx, ly + 8); ctx.stroke();
    ctx.fillStyle = "#111";
    ctx.beginPath(); ctx.arc(lx, ly + 9, 6, 0, Math.PI * 2); ctx.fill();
  }
  // body
  ctx.fillStyle = jersey;
  ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3.5; ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.stroke();
  // white stripe + number
  ctx.save();
  ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R - 2, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,.85)";
  ctx.fillRect(p.x - PLAYER_R, p.y + 6, PLAYER_R * 2, 8);
  ctx.restore();
  ctx.fillStyle = "#fff";
  ctx.font = "900 19px system-ui, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(i >= 2 ? "1" : String(i + 1), p.x, p.y - 6);
  // head, looking the way they run
  const hx = p.x + Math.cos(p.dir) * 7, hy = p.y - 4 + Math.sin(p.dir) * 7;
  ctx.fillStyle = "#f2c094";
  ctx.beginPath(); ctx.arc(hx, hy, 10.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#3a2410";
  ctx.beginPath(); ctx.arc(hx - Math.cos(p.dir) * 3, hy - 3 - Math.sin(p.dir) * 3, 9, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  // "you" arrow
  if ((mode === "host" || mode === "guest" || mode === "cpu") && i === myIndex && game.phase === "play") {
    const bob = Math.sin(performance.now() / 220) * 4;
    ctx.fillStyle = "#ffd83d";
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_R - 12 + bob);
    ctx.lineTo(p.x - 10, p.y - PLAYER_R - 26 + bob);
    ctx.lineTo(p.x + 10, p.y - PLAYER_R - 26 + bob);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // name (on the grass, under the shadow)
  ctx.font = "700 14px system-ui, sans-serif";
  ctx.fillStyle = "rgba(0,0,0,.45)";
  const label = i >= 4 ? "DEFENDER" : i >= 2 ? "GOALIE" : names[i];
  const tw = ctx.measureText(label).width;
  ctx.fillRect(p.x - tw / 2 - 6, groundY + PLAYER_R + 6, tw + 12, 20);
  ctx.fillStyle = "#fff";
  ctx.fillText(label, p.x, groundY + PLAYER_R + 17);
}

function drawBall(b) {
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.beginPath(); ctx.ellipse(b.x, b.y + BALL_R - 1, BALL_R * 0.95, 6, 0, 0, Math.PI * 2); ctx.fill();
  b = Object.assign({}, b, { y: b.y - (b.z || 0) });
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#222"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = "#222";
  for (let k = 0; k < 5; k++) {
    const a = b.spin + (k * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * BALL_R * 0.58, b.y + Math.sin(a) * BALL_R * 0.58, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath(); ctx.arc(b.x, b.y, 4.6, 0, Math.PI * 2); ctx.fill();
}

function burstConfetti(x) {
  if (typeof burstConfetti3 === "function" && burstConfetti3(x)) return;
  const colors = ["#ffd83d", "#ff5d5d", "#4da3ff", "#7dff8a", "#ff9ff3"];
  for (let i = 0; i < 90; i++) {
    confetti.push({
      x, y: H / 2 + (Math.random() - 0.5) * GOAL_H,
      vx: (Math.random() - 0.5) * 520, vy: -Math.random() * 420 - 60,
      size: 5 + Math.random() * 7, rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 12, color: colors[i % colors.length], life: 2.2,
    });
  }
}
function drawConfetti(dt) {
  confetti = confetti.filter((c) => (c.life -= dt) > 0);
  for (const c of confetti) {
    c.vy += 620 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt;
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
    ctx.fillStyle = c.color; ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
    ctx.restore();
  }
}

function draw2D(dt) {
  drawField();
  drawPlayer(game.goalies[0], 2);
  drawPlayer(game.goalies[1], 3);
  (game.defenders || []).forEach((d) => drawPlayer(d, d.team === 0 ? 4 : 5));
  drawPlayer(game.players[0], 0);
  drawPlayer(game.players[1], 1);
  drawBall(game.ball);
  drawConfetti(dt);
  const banner = $("#banner");
  if (game.phase === "goal") {
    banner.textContent = "⚽ GOAL! " + names[game.scorer] + " scores!";
    banner.classList.remove("hidden");
  } else if (game.phase === "over") {
    banner.classList.add("hidden");
  } else {
    banner.classList.add("hidden");
  }
}

/* ---------------- scoreboard / screens ---------------- */
function fmtClock(s) {
  s = Math.max(0, Math.ceil(s));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
function updateScoreboard() {
  $("#score-blue").textContent = game.score[0];
  $("#score-red").textContent = game.score[1];
  $("#name-blue").textContent = flagOf(0) + " " + names[0];
  $("#name-red").textContent = names[1] + " " + flagOf(1);
  $("#clock").textContent = fmtClock(game.timeLeft);
  for (let i = 0; i < 2; i++) {
    const pill = $(i === 0 ? "#rainbow-blue" : "#rainbow-red");
    if (!pill) continue;
    const cd = game.players[i].rainbowCd || 0;
    const mv = moveItem(specialMoves[i]);
    pill.textContent = cd > 0
      ? mv.icon + " " + names[i] + " " + mv.name + " in " + Math.ceil(cd) + "s"
      : mv.icon + " " + names[i] + " " + mv.name + " ready (C/E)";
    pill.classList.toggle("ready", cd <= 0);
  }
}
function showOverlay(show) { $("#overlay").classList.toggle("hidden", !show); }
function setStatus(t) { $("#status").textContent = t || ""; }
function playingUI(on) {
  $("#touch-controls").classList.toggle("playing", on && mode !== "local");
}

function showMenu(msg) {
  mode = "menu";
  teardownPeer();
  names = ["Blue", "Red"];
  resetGame(false);
  $("#panel-title").textContent = "Play soccer with a friend!";
  $("#panel-msg").innerHTML = "Move with the <b>arrow keys</b>. <b>Space</b> jumps, <b>X</b> kicks. Hold <b>Shift</b> to run fast.";
  $("#menu-buttons").classList.remove("hidden");
  $("#name-row").classList.remove("hidden");
  $("#country-row").classList.remove("hidden");
  $("#lobby").classList.add("hidden");
  $("#end-buttons").classList.add("hidden");
  setStatus(msg || "");
  showOverlay(true);
  playingUI(false);
}

function showEnd() {
  const [a, b] = game.score;
  let coinMsg = "";
  if (!coinsAwarded && a !== b && (mode === "local" || (a > b ? 0 : 1) === myIndex)) {
    coinsAwarded = true;
    storeState.coins += mode === "cpu" ? DIFF_COINS[difficulty] : 50;
    saveStore();
    coinMsg = "<br>🪙 <b>+50 coins!</b> You now have <b>" + storeState.coins + "</b> coins — spend them in the Store.";
  }
  const title = a === b ? "🤝 It's a tie!" : "🏆 " + names[a > b ? 0 : 1] + " wins!";
  $("#panel-title").textContent = title;
  $("#panel-msg").innerHTML = "Final score: <b>" + names[0] + " " + a + " — " + b + " " + names[1] + "</b>" + coinMsg;
  $("#menu-buttons").classList.add("hidden");
  $("#name-row").classList.add("hidden");
  $("#country-row").classList.add("hidden");
  $("#lobby").classList.add("hidden");
  $("#end-buttons").classList.remove("hidden");
  setStatus("");
  showOverlay(true);
  playingUI(false);
}

function startMatch() {
  coinsAwarded = false;
  resetGame(false);
  showOverlay(false);
  playingUI(true);
  sndWhistle();
  canvas.focus && canvas.focus();
}

/* ---------------- keyboard + touch ---------------- */
const keysDown = new Set();
const GAME_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Spacebar"];
window.addEventListener("keydown", (e) => {
  if (GAME_KEYS.includes(e.key) && mode !== "menu") e.preventDefault();
  if (!e.repeat) { keysDown.add(e.key); refreshInputs(true); }
});
window.addEventListener("keyup", (e) => { keysDown.delete(e.key); refreshInputs(true); });
window.addEventListener("blur", () => { keysDown.clear(); refreshInputs(true); });

const touch = blankInput();
function refreshInputs(sendNow) {
  const k = keysDown;
  if (mode === "local") {
    inputs[0] = {
      up: k.has("w") || k.has("W"), down: k.has("s") || k.has("S"),
      left: k.has("a") || k.has("A"), right: k.has("d") || k.has("D"),
      kick: k.has("f") || k.has("F"), jump: k.has("g") || k.has("G"), rainbow: k.has("h") || k.has("H"), slide: false, steal: k.has("t") || k.has("T"), dribble: k.has("y") || k.has("Y"), sprint: k.has("Shift"),
    };
    inputs[1] = {
      up: k.has("ArrowUp"), down: k.has("ArrowDown"),
      left: k.has("ArrowLeft"), right: k.has("ArrowRight"),
      kick: k.has("/") || k.has("Enter"), jump: k.has("."), rainbow: k.has(","), slide: false, steal: k.has("n") || k.has("N"), dribble: k.has("u") || k.has("U"), sprint: k.has("Shift"),
    };
  } else if (mode === "host" || mode === "cpu" || mode === "guest") {
    const mine = {
      up: k.has("ArrowUp") || k.has("w") || k.has("W") || touch.up,
      down: k.has("ArrowDown") || k.has("s") || k.has("S") || touch.down,
      left: k.has("ArrowLeft") || k.has("a") || k.has("A") || touch.left,
      right: k.has("ArrowRight") || k.has("d") || k.has("D") || touch.right,
      kick: k.has("x") || k.has("X") || k.has("k") || k.has("K") || touch.kick,
      jump: k.has(" ") || touch.jump,
      rainbow: k.has("c") || k.has("C") || k.has("e") || k.has("E") || touch.rainbow,
      slide: false,
      dribble: k.has("v") || k.has("V") || k.has("b") || k.has("B") || touch.dribble,
      steal: k.has("r") || k.has("R") || k.has("f") || k.has("F") || touch.steal,
      sprint: k.has("Shift"),
    };
    inputs[myIndex] = mine;
    if (mode === "guest" && sendNow) sendInput();
  }
}

document.querySelectorAll(".dpad-btn").forEach((btn) => {
  const dir = btn.dataset.dir;
  const on = (e) => { e.preventDefault(); touch[dir] = true; refreshInputs(true); };
  const off = (e) => { e.preventDefault(); touch[dir] = false; refreshInputs(true); };
  btn.addEventListener("pointerdown", on);
  btn.addEventListener("pointerup", off);
  btn.addEventListener("pointerleave", off);
  btn.addEventListener("pointercancel", off);
});
const stealBtn = $("#btn-steal");
stealBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); touch.steal = true; refreshInputs(true); });
["pointerup", "pointerleave", "pointercancel"].forEach((ev) =>
  stealBtn.addEventListener(ev, (e) => { e.preventDefault(); touch.steal = false; refreshInputs(true); }));
const dribbleBtn = $("#btn-dribble");
dribbleBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); touch.dribble = true; refreshInputs(true); });
["pointerup", "pointerleave", "pointercancel"].forEach((ev) =>
  dribbleBtn.addEventListener(ev, (e) => { e.preventDefault(); touch.dribble = false; refreshInputs(true); }));
const rainbowBtn = $("#btn-rainbow");
rainbowBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); touch.rainbow = true; refreshInputs(true); });
["pointerup", "pointerleave", "pointercancel"].forEach((ev) =>
  rainbowBtn.addEventListener(ev, (e) => { e.preventDefault(); touch.rainbow = false; refreshInputs(true); }));
const jumpBtn = $("#btn-jump");
jumpBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); touch.jump = true; refreshInputs(true); });
["pointerup", "pointerleave", "pointercancel"].forEach((ev) =>
  jumpBtn.addEventListener(ev, (e) => { e.preventDefault(); touch.jump = false; refreshInputs(true); }));
const kickBtn = $("#btn-kick");
kickBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); touch.kick = true; refreshInputs(true); });
["pointerup", "pointerleave", "pointercancel"].forEach((ev) =>
  kickBtn.addEventListener(ev, (e) => { e.preventDefault(); touch.kick = false; refreshInputs(true); }));

/* ---------------- PeerJS online play ---------------- */
function genCode() {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let c = "";
  for (let i = 0; i < 4; i++) c += chars[Math.floor(Math.random() * chars.length)];
  return c;
}
function myName() {
  return ($("#player-name").value || "").trim().slice(0, 12) || "Player";
}
function teardownPeer() {
  try { if (conn) conn.close(); } catch (e) {}
  try { if (peer) peer.destroy(); } catch (e) {}
  conn = null; peer = null; guestTarget = null;
}

function attachConn(c, isHost) {
  conn = c;
  c.on("open", () => {
    c.send({ t: "hello", name: myName(), country: countries[isHost ? 0 : 1], move: storeState.equip.moves });
    if (isHost) {
      // guest connected: kick off as soon as we know their name (or right away)
      setTimeout(() => { if (mode === "host" && conn && conn.open) startMatch(); }, 350);
    }
  });
  c.on("data", (msg) => {
    if (!msg || typeof msg !== "object") return;
    if (msg.t === "hello") {
      names[isHost ? 1 : 0] = String(msg.name || "Player").slice(0, 12);
      if (msg.country != null) { countries[isHost ? 1 : 0] = Number(msg.country) || 0; refreshStadiumFlags(); }
      specialMoves = isHost ? [storeState.equip.moves, msg.move || "rainbow"] : [msg.move || "rainbow", storeState.equip.moves];
      applyMove();
      updateScoreboard();
      if (!isHost && mode === "guest") startMatch();
    } else if (msg.t === "input" && isHost) {
      inputs[1] = Object.assign(blankInput(), msg.input);
    } else if (msg.t === "state" && !isHost) {
      guestTarget = msg.state;
      if (msg.names) { names = msg.names; }
      if (msg.countries) { countries = msg.countries; refreshStadiumFlags(); }
      if (msg.specialMoves) specialMoves = msg.specialMoves;
    } else if (msg.t === "rematch" && isHost) {
      startMatch();
    } else if (msg.t === "rematch" && !isHost) {
      startMatch();
    }
  });
  c.on("close", () => {
    if (mode === "host" || mode === "guest") {
      showMenu("Your friend disconnected. Create or join a new game!");
    }
  });
  c.on("error", () => {
    if (mode === "host" || mode === "guest") setStatus("Connection problem — try again.");
  });
}

function createOnline() {
  teardownPeer();
  mode = "host"; myIndex = 0;
  names = [myName(), "Red"];
  roomCode = genCode();
  $("#menu-buttons").classList.add("hidden");
  $("#name-row").classList.add("hidden");
  $("#country-row").classList.add("hidden");
  $("#end-buttons").classList.add("hidden");
  $("#lobby").classList.remove("hidden");
  $("#panel-title").textContent = "🌐 Online game";
  $("#panel-msg").textContent = "You are Blue. You shoot at the red goal on the right.";
  $("#room-code").textContent = roomCode;
  $("#lobby-msg").textContent = "Waiting for your friend to join…";
  setStatus("");
  showOverlay(true);
  resetGame(false);

  let attempts = 0;
  const attempt = () => {
    peer = new Peer("alex-soccer-" + roomCode, PEER_OPTS);
    peer.on("connection", (c) => {
      if (conn && conn.open) { try { c.close(); } catch (e) {} return; }
      attachConn(c, true);
    });
    peer.on("disconnected", () => { try { peer.reconnect(); } catch (e) {} });
    peer.on("error", (err) => {
      if (err && err.type === "unavailable-id" && attempts++ < 6) {
        roomCode = genCode();
        $("#room-code").textContent = roomCode;
        try { peer.destroy(); } catch (e) {}
        attempt();
      } else if (mode === "host") {
        setStatus("Could not start the online game. Check your internet and try again.");
      }
    });
  };
  attempt();
}

function joinOnline(code) {
  code = (code || "").trim().toUpperCase();
  if (code.length !== 4) { setStatus("Type the 4-letter code from your friend."); return; }
  teardownPeer();
  mode = "guest"; myIndex = 1;
  names = ["Blue", myName()];
  roomCode = code;
  setStatus("Joining game " + code + "…");
  resetGame(false);

  peer = new Peer(PEER_OPTS);
  let settled = false;
  const fail = (text) => {
    if (settled) return;
    settled = true;
    showMenu(text);
    $("#join-code").value = code;
  };
  const timer = setTimeout(() => fail("Could not find that game. Check the code and try again."), 15000);
  peer.on("open", () => {
    const c = peer.connect("alex-soccer-" + code, { reliable: true });
    attachConn(c, false);
    c.on("open", () => { settled = true; clearTimeout(timer); setStatus(""); });
  });
  peer.on("error", (err) => {
    if (err && err.type === "peer-unavailable") { clearTimeout(timer); fail("No game with code " + code + ". Ask your friend for the code again."); }
    else if (!settled) { clearTimeout(timer); fail("Could not join. Check your internet and try again."); }
  });
}

function sendInput() {
  if (mode === "guest" && conn && conn.open) {
    conn.send({ t: "input", input: inputs[1] });
  }
}
function sendState() {
  if (mode !== "host" || !conn || !conn.open) return;
  conn.send({
    t: "state",
    names, countries, specialMoves,
    state: {
      players: game.players.map((p) => ({ x: p.x, y: p.y, z: p.z, kickT: p.kickT, strafe: p.strafe, rainbowCd: p.rainbowCd, flickT: p.flickT, slideT: p.slideT, fallT: p.fallT, dir: p.dir, moving: p.moving, runPhase: p.runPhase })),
      goalies: game.goalies.map((g) => ({ x: g.x, y: g.y, strafe: g.strafe, moving: g.moving, runPhase: g.runPhase, kickT: g.kickT })),
      defenders: game.defenders.map((g) => ({ x: g.x, y: g.y, strafe: g.strafe, moving: g.moving, runPhase: g.runPhase, kickT: g.kickT })),
      ball: { x: game.ball.x, y: game.ball.y, z: game.ball.z || 0, trail: game.ball.trail || 0, spin: game.ball.spin, owner: game.ball.owner },
      score: game.score, timeLeft: game.timeLeft,
      phase: game.phase, scorer: game.scorer,
    },
  });
}

/* guest: smooth toward the host's latest state */
function applyGuestState(dt) {
  if (!guestTarget) return;
  const s = guestTarget;
  const t = Math.min(1, dt * 18);
  s.players.forEach((sp, i) => {
    const p = game.players[i];
    p.x += (sp.x - p.x) * t;
    p.y += (sp.y - p.y) * t;
    p.z = sp.z || 0; p.kickT = sp.kickT || 0; p.strafe = sp.strafe || 0; p.moving = sp.moving;
    p.rainbowCd = sp.rainbowCd || 0; p.flickT = sp.flickT || 0; p.slideT = sp.slideT || 0; p.fallT = sp.fallT || 0;
    p.dir = sp.dir; p.moving = sp.moving; p.runPhase = sp.runPhase;
  });
  (s.goalies || []).forEach((sg, i) => {
    const g = game.goalies[i];
    g.x += (sg.x - g.x) * t; g.y += (sg.y - g.y) * t;
    g.strafe = sg.strafe || 0; g.moving = sg.moving; g.runPhase = sg.runPhase || 0; g.kickT = sg.kickT || 0;
  });
  if (s.defenders && game.defenders.length !== s.defenders.length) game.defenders = s.defenders.map((sg, i) => newDefender(i === 0 ? 0 : 1, i > 1 ? 1 : 0));
  (s.defenders || []).forEach((sg, i) => {
    const g = game.defenders[i];
    g.x += (sg.x - g.x) * t; g.y += (sg.y - g.y) * t;
    g.strafe = sg.strafe || 0; g.moving = sg.moving; g.runPhase = sg.runPhase || 0; g.kickT = sg.kickT || 0;
  });
  game.ball.x += (s.ball.x - game.ball.x) * t;
  game.ball.y += (s.ball.y - game.ball.y) * t;
  game.ball.spin = s.ball.spin; game.ball.z = s.ball.z || 0; game.ball.trail = s.ball.trail || 0; game.ball.owner = s.ball.owner;
  if (s.score[0] !== lastScore[0] || s.score[1] !== lastScore[1]) {
    if (s.phase === "goal") { sndGoal(); burstConfetti(s.scorer === 0 ? FIELD.x + FIELD.w : FIELD.x); }
    lastScore = s.score.slice();
  }
  game.score = s.score; game.timeLeft = s.timeLeft;
  const wasOver = game.phase === "over";
  game.phase = s.phase; game.scorer = s.scorer;
  if (game.phase === "over" && !wasOver) { celebT = performance.now(); sndWhistle(); setTimeout(showEnd, game.score[0] === game.score[1] ? 0 : 5200); }
  updateScoreboard();
}


/* ---------------- 3D realistic rendering (Three.js) ----------------
   The game logic stays in flat 2100x1250 coordinates; this turns it into
   a 3D stadium: x -> field length, y -> field width, jump z -> height.
   If WebGL or the Three.js CDN is unavailable, draw2D() is the fallback. */
const S3 = 0.1;                                   // logical px -> 3D units
const X3 = (x) => (x - W / 2) * S3;
const Z3 = (y) => (y - H / 2) * S3;
let renderer3 = null, scene3 = null, camera3 = null, failed3 = false;
let players3 = [], goalies3 = [], defenders3 = [], ball3 = null, arrow3 = null, confetti3 = [], flagMats3 = [], celebFlag3 = null, celebFlagMat3 = null, goals3 = [];
let prevBall3 = null, flags3 = [];

function canvasTexture(w, h, drawFn) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  drawFn(c.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = 8;
  return tex;
}
function mat(color, rough, metal) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough == null ? 0.75 : rough, metalness: metal || 0 });
}
function box(w, h, d, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x || 0, y || 0, z || 0);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function ball_(r, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 22), material);
  m.position.set(x || 0, y || 0, z || 0);
  m.castShadow = true;
  return m;
}
function limb(r, len, material) {
  // a capsule hanging down from its pivot (shoulder / hip / knee / elbow)
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), material);
  m.position.y = -len / 2;
  m.castShadow = true;
  g.add(m);
  return g;
}

function grassTexture() {
  return canvasTexture(1024, 640, (g, w, h) => {
    const stripes = 14;
    for (let i = 0; i < stripes; i++) {
      g.fillStyle = i % 2 ? "#14532d" : "#1a6b3c";
      g.fillRect((w / stripes) * i, 0, w / stripes + 1, h);
    }
    // mowing sheen + thousands of grass speckles for a real-turf feel
    for (let i = 0; i < 26000; i++) {
      const x = Math.random() * w, y = Math.random() * h;
      g.fillStyle = Math.random() < 0.5 ? "rgba(6,50,24,.45)" : "rgba(70,160,95,.22)";
      g.fillRect(x, y, 1.6, 2.6);
    }
    const grad = g.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, w / 1.6);
    grad.addColorStop(0, "rgba(200,255,210,.05)");
    grad.addColorStop(1, "rgba(0,30,12,.34)");
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
}
function crowdTexture() {
  return canvasTexture(1024, 256, (g, w, h) => {
    g.fillStyle = "#26324a"; g.fillRect(0, 0, w, h);
    const colors = ["#f2c094", "#e8e8e8", "#d8232a", "#1565d8", "#ffd83d", "#7dff8a", "#ff9ff3", "#333"];
    for (let row = 0; row < 16; row++) {
      for (let i = 0; i < 170; i++) {
        const x = (i / 170) * w + (row % 2) * 3, y = 12 + row * 15;
        g.fillStyle = colors[Math.floor(Math.random() * colors.length)];
        g.beginPath(); g.arc(x, y, 3.4, 0, Math.PI * 2); g.fill();       // head
        g.fillRect(x - 3.6, y + 3, 7.2, 7);                              // body
      }
    }
  });
}
function adTexture(text, bg, fg) {
  return canvasTexture(512, 96, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.font = "900 58px system-ui, sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, w / 2, h / 2 + 2);
  });
}
function netTexture() {
  const tex = canvasTexture(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 2;
    for (let i = 0; i <= 8; i++) {
      g.beginPath(); g.moveTo((w / 8) * i, 0); g.lineTo((w / 8) * i, h); g.stroke();
      g.beginPath(); g.moveTo(0, (h / 8) * i); g.lineTo(w, (h / 8) * i); g.stroke();
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
function soccerBallTexture() {
  const ball = storeItem("balls");
  return canvasTexture(512, 256, (g, w, h) => {
    g.fillStyle = ball.base; g.fillRect(0, 0, w, h);
    g.fillStyle = ball.patch;
    const pent = (cx, cy, r, rot) => {
      g.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = rot + (i * Math.PI * 2) / 5;
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.closePath(); g.fill();
    };
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 8; col++)
        pent(col * 64 + (row % 2 ? 32 : 0), row * 64 + 30, 19, row * 0.7 + col);
    g.strokeStyle = "rgba(0,0,0,.18)"; g.lineWidth = 2;
    for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke(); }
  });
}
function numberTexture(num, bg) {
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = "#fff"; g.font = "900 84px system-ui, sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(String(num), w / 2, h / 2 + 4);
  });
}
function nameSprite() {
  const c = document.createElement("canvas");
  c.width = 320; c.height = 80;
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  spr.scale.set(5.6, 1.4, 1);
  spr.userData = { canvas: c, tex, shown: "" };
  return spr;
}
function setSpriteName(spr, name, color) {
  if (spr.userData.shown === name) return;
  spr.userData.shown = name;
  const g = spr.userData.canvas.getContext("2d");
  g.clearRect(0, 0, 320, 80);
  g.font = "800 40px system-ui, sans-serif";
  const tw = Math.min(300, g.measureText(name).width + 36);
  g.fillStyle = color;
  g.beginPath();
  if (g.roundRect) g.roundRect(160 - tw / 2, 12, tw, 56, 28); else g.rect(160 - tw / 2, 12, tw, 56);
  g.fill();
  g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(name, 160, 42);
  spr.userData.tex.needsUpdate = true;
}

function lineStrip(x1, y1, x2, y2, width) {
  const len = Math.hypot(x2 - x1, y2 - y1) * S3;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(len, (width || 3.5) * S3),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 })
  );
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = -Math.atan2(y2 - y1, x2 - x1);
  m.position.set(X3((x1 + x2) / 2), 0.03, Z3((y1 + y2) / 2));
  m.receiveShadow = true;
  scene3.add(m);
  return m;
}
function spot(x, y, r) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r * S3, 24), mat(0xffffff, 0.55));
  m.rotation.x = -Math.PI / 2;
  m.position.set(X3(x), 0.035, Z3(y));
  m.receiveShadow = true;
  scene3.add(m);
}

function buildGoal(sideX, dirOut, color) {
  const g = new THREE.Group();
  const postMat = mat(0xf5f5f5, 0.35, 0.15);
  const topY = 9.6, depth = 5.2;   // tall, deep, big goals
  const zA = Z3(GOAL_Y), zB = Z3(GOAL_Y + GOAL_H);
  for (const z of [zA, zB]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, topY, 18), postMat);
    post.position.set(0, topY / 2, z); post.castShadow = true; g.add(post);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, topY * 0.82, 10), postMat);
    back.position.set(dirOut * depth, (topY * 0.82) / 2, z); g.add(back);
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, depth, 10), postMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(dirOut * depth / 2, topY - 0.35, z); g.add(topBar);
  }
  const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, zB - zA, 18), postMat);
  cross.rotation.x = Math.PI / 2;
  cross.position.set(0, topY, (zA + zB) / 2); cross.castShadow = true; g.add(cross);
  // colored band on the crossbar so each goal reads as blue / red
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 3.2, 18), mat(color, 0.5));
  band.rotation.x = Math.PI / 2;
  band.position.set(0, topY, (zA + zB) / 2); g.add(band);
  // net: back, sides, sloped top
  const netMat = new THREE.MeshBasicMaterial({
    map: netTexture(), transparent: true, opacity: 0.75,
    side: THREE.DoubleSide, depthWrite: false,
  });
  netMat.map.repeat.set(6, 3);
  const backNet = new THREE.Mesh(new THREE.PlaneGeometry(zB - zA, topY * 0.86), netMat);
  backNet.rotation.y = Math.PI / 2;
  backNet.position.set(dirOut * depth, (topY * 0.86) / 2, (zA + zB) / 2); g.add(backNet);
  for (const z of [zA, zB]) {
    const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(depth, topY * 0.9), netMat);
    sideNet.position.set(dirOut * depth / 2, (topY * 0.9) / 2, z); g.add(sideNet);
  }
  const topNet = new THREE.Mesh(new THREE.PlaneGeometry(depth, zB - zA), netMat);
  topNet.rotation.x = -Math.PI / 2;
  topNet.rotation.z = dirOut * 0.18;
  topNet.position.set(dirOut * depth / 2, topY - 0.2, (zA + zB) / 2); g.add(topNet);
  g.position.x = X3(sideX);
  scene3.add(g);
  return g;
}

function buildStadium() {
  // ground: pitch + darker apron
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(150, 104),
    new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 0.95 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene3.add(ground);
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(420, 320), mat(0x0a3d22, 1));
  apron.rotation.x = -Math.PI / 2; apron.position.y = -0.06;
  apron.receiveShadow = true;
  scene3.add(apron);

  // painted lines
  const fx = FIELD.x, fy = FIELD.y, fx2 = FIELD.x + FIELD.w, fy2 = FIELD.y + FIELD.h;
  lineStrip(fx, fy, fx2, fy); lineStrip(fx, fy2, fx2, fy2);
  lineStrip(fx, fy, fx, fy2); lineStrip(fx2, fy, fx2, fy2);
  lineStrip(W / 2, fy, W / 2, fy2);
  const ring = new THREE.Mesh(new THREE.RingGeometry(7.45, 7.8, 56), mat(0xffffff, 0.55));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.receiveShadow = true;
  scene3.add(ring);
  spot(W / 2, H / 2, 6);
  for (const s of [0, 1]) {
    const gx = s ? fx2 : fx, dir = s ? -1 : 1;
    for (const [bw, bh] of [[260, 580], [105, 290]]) {
      lineStrip(gx, H / 2 - bh / 2, gx + dir * bw, H / 2 - bh / 2);
      lineStrip(gx, H / 2 + bh / 2, gx + dir * bw, H / 2 + bh / 2);
      lineStrip(gx + dir * bw, H / 2 - bh / 2, gx + dir * bw, H / 2 + bh / 2);
    }
    spot(gx + dir * 190, H / 2, 5);
  }
  goals3 = [buildGoal(fx, -1, 0x1565d8), buildGoal(fx2, 1, 0xd8232a)];

  // corner flags
  for (const [cx, cy] of [[fx, fy], [fx2, fy], [fx, fy2], [fx2, fy2]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 8), mat(0xffd83d, 0.5));
    pole.position.set(X3(cx), 1.7, Z3(cy)); pole.castShadow = true; scene3.add(pole);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.95),
      new THREE.MeshStandardMaterial({ color: 0xff5722, side: THREE.DoubleSide, roughness: 0.8 })
    );
    flag.position.set(X3(cx) + 0.75, 2.95, Z3(cy));
    scene3.add(flag); flags3.push(flag);
  }

  // advertising boards
  const ads = [["🏆 WORLD CUP", "#0b3d91", "#ffd83d"], ["⚽ FOOTBALL UNITES", "#d8232a", "#fff"],
               ["⭐ THE FINAL", "#ffd83d", "#0b3d91"], ["🌍 ONE WORLD", "#0a7a42", "#fff"]];
  let ai = 0;
  const board = (x, z, rotY) => {
    const [text, bg, fg] = ads[ai++ % ads.length];
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(15, 2.1, 0.35),
      new THREE.MeshStandardMaterial({ map: adTexture(text, bg, fg), roughness: 0.6 })
    );
    b.position.set(x, 1.05, z); b.rotation.y = rotY;
    b.castShadow = true; scene3.add(b);
  };
  for (let x = -99; x <= 99; x += 15.4) { board(x, -66, 0); board(x, 66, Math.PI); }
  for (let z = -50; z <= 50; z += 15.4) { board(-113, z, Math.PI / 2); board(113, z, -Math.PI / 2); }

  // stands with crowd + roofs (far side and both ends; near side low so camera sees)
  const crowd = crowdTexture();
  crowd.wrapS = THREE.RepeatWrapping; crowd.repeat.set(3, 1);
  const standMat = new THREE.MeshStandardMaterial({ map: crowd, roughness: 0.9 });
  const concrete = mat(0x8d99ae, 0.9);
  const ribbonTex = canvasTexture(1024, 64, (g, w, h) => {
    g.fillStyle = "#0b3d91"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#ffd83d"; g.font = "900 40px system-ui, sans-serif"; g.textAlign = "center";
    g.fillText("🏆 WORLD CUP FINAL 🏆   ⚽   🏆 WORLD CUP FINAL 🏆", w / 2, 45);
  });
  ribbonTex.wrapS = THREE.RepeatWrapping; ribbonTex.repeat.set(2, 1);
  const stand = (w, x, z, rotY, height) => {
    const g = new THREE.Group();
    // three steep tiers of fans, like a World Cup bowl
    for (let t = 0; t < 3; t++) {
      const th = height / 3;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(w, th + 2, 9), standMat);
      tier.position.set(0, th / 2 + t * th, -t * 6.5);
      tier.rotation.x = 0.38;
      g.add(tier);
      // LED ribbon board between tiers
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(w, 1.7, 0.4),
        new THREE.MeshBasicMaterial({ map: ribbonTex }));
      ribbon.position.set(0, (t + 1) * th + 0.6, -t * 6.5 + 4.6);
      g.add(ribbon);
    }
    const base = box(w, 2.2, 15, concrete, 0, 1.1, 2); g.add(base);
    // sweeping white roof with truss edge + floodlight ring underneath
    const roof = box(w + 6, 0.7, 30, mat(0xf2f5f8, 0.55), 0, height + 6.5, -9);
    roof.rotation.x = 0.14; g.add(roof);
    const truss = box(w + 6, 1.6, 0.8, mat(0x9fb4c8, 0.5, 0.5), 0, height + 4.6, 4.5);
    g.add(truss);
    for (let px = -w / 2 + 6; px < w / 2; px += 15) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.1, 0.4),
        new THREE.MeshBasicMaterial({ color: 0xfff6cf }));
      lamp.position.set(px, height + 3.4, 4.2);
      g.add(lamp);
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, height + 6.5, 8), concrete);
      p.position.set(px, (height + 6.5) / 2, -20); g.add(p);
    }
    g.position.set(x, 0, z); g.rotation.y = rotY;
    scene3.add(g);
  };
  stand(260, 0, -92, 0, 30);
  stand(180, -142, 0, Math.PI / 2, 26);
  stand(180, 142, 0, -Math.PI / 2, 26);
  // no near stand: it would block the perfectly-side camera

  // floodlights
  for (const [x, z] of [[-119, -75], [119, -75], [-119, 75], [119, 75]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 27, 10), mat(0x555f6e, 0.6, 0.4));
    pole.position.set(x, 13.5, z); pole.castShadow = true; scene3.add(pole);
    const head = box(4.6, 2.6, 0.5, mat(0x222831, 0.6), x, 27.6, z);
    head.lookAt(0, 0, 0); scene3.add(head);
    const lamps = new THREE.Mesh(
      new THREE.PlaneGeometry(4.1, 2.1),
      new THREE.MeshBasicMaterial({ color: 0xfff6cf })
    );
    lamps.position.copy(head.position);
    lamps.lookAt(0, 0, 0);
    lamps.translateZ(0.3);
    scene3.add(lamps);
  }
  // clouds
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.9 });
  for (let i = 0; i < 7; i++) {
    const cloud = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const puff = ball_(3.4 + Math.random() * 3, cloudMat, j * 4.4 - 6, Math.random() * 1.6, Math.random() * 3);
      puff.scale.y = 0.55; puff.castShadow = false;
      cloud.add(puff);
    }
    cloud.position.set(-90 + i * 30 + Math.random() * 10, 42 + Math.random() * 12, -95 - Math.random() * 30);
    scene3.add(cloud);
  }
}

function flagTexture(i) {
  return canvasTexture(512, 320, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, i === 0 ? "#1565d8" : "#d8232a");
    grad.addColorStop(1, i === 0 ? "#0b3d91" : "#8f1219");
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#ffd83d"; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16);
    g.textAlign = "center";
    g.font = "150px system-ui, sans-serif";
    g.fillText(flagOf(i), w / 2, 185);
    g.fillStyle = "#fff"; g.font = "900 52px system-ui, sans-serif";
    g.fillText(countryOf(i).toUpperCase(), w / 2, 278);
  });
}
function refreshStadiumFlags() {
  flagMats3.forEach((m, i) => { m.map = flagTexture(i); m.needsUpdate = true; });
}
function buildBackdrop() {
  // sun with glow, low over the far stand
  const sunTex = canvasTexture(256, 256, (g) => {
    const grad = g.createRadialGradient(128, 128, 8, 128, 128, 128);
    grad.addColorStop(0, "rgba(255,248,190,.95)");
    grad.addColorStop(0.22, "rgba(255,230,150,.95)");
    grad.addColorStop(0.5, "rgba(255,190,90,.35)");
    grad.addColorStop(1, "rgba(255,180,80,0)");
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  });
  const sunSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, transparent: true, depthWrite: false }));
  sunSpr.scale.set(95, 95, 1);
  sunSpr.position.set(-118, 58, -190);
  scene3.add(sunSpr);
  // layered mountains behind the stadium
  const mtn = (color, baseY, peakY, z, seed) => {
    const shape = new THREE.Shape();
    shape.moveTo(-260, baseY);
    for (let x = -260; x <= 260; x += 26) {
      const t = Math.abs(Math.sin(x * 0.021 + seed)) * 0.7 + Math.abs(Math.sin(x * 0.007 + seed * 2)) * 0.5;
      shape.lineTo(x, baseY + (peakY - baseY) * t);
    }
    shape.lineTo(260, baseY);
    shape.closePath();
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape),
      new THREE.MeshBasicMaterial({ color, fog: false }));
    mesh.position.z = z;
    scene3.add(mesh);
  };
  mtn(0x2f7d52, 6, 52, -205, 1.7);
  mtn(0x1a5c3a, 2, 38, -185, 4.2);
  mtn(0x0f4529, -2, 26, -165, 2.6);
  // snow caps sparkle on the far range
  for (let i = 0; i < 26; i++) {
    const cap = new THREE.Mesh(new THREE.CircleGeometry(1.6 + Math.random() * 2.2, 10),
      new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.7, fog: false }));
    cap.position.set(-240 + i * 19 + Math.random() * 8, 34 + Math.random() * 14, -204);
    scene3.add(cap);
  }
  // city skyline silhouettes at both ends
  const cityMat = new THREE.MeshBasicMaterial({ color: 0x14532d, fog: false });
  const winMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8, fog: false });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const bw = 9 + Math.random() * 10, bh = 16 + Math.random() * 30;
      const bx = side * (168 + i * 13 + Math.random() * 5);
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 6), cityMat);
      b.position.set(bx, bh / 2 - 2, -150 - Math.random() * 25);
      scene3.add(b);
      for (let wy = 4; wy < bh - 3; wy += 4.5)
        for (let wx = -bw / 2 + 2; wx < bw / 2 - 1; wx += 3.2)
          if (Math.random() < 0.55) {
            const win = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.8), winMat);
            win.position.set(bx + wx, wy - 2, b.position.z + 3.05);
            scene3.add(win);
          }
    }
  }
  // trees ringing the apron
  const trunkMat = mat(0x6b4a2a, 0.95);
  const leafMats = [mat(0x1f7a3d, 0.95), mat(0x2e9e4f, 0.95), mat(0x176b32, 0.95)];
  const tree = (x, z, sc) => {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 3.4, 8), trunkMat);
    trunk.position.y = 1.7; trunk.castShadow = true; g.add(trunk);
    for (let i = 0; i < 3; i++) {
      const blob = ball_(2.5 - i * 0.55, leafMats[i % 3], (Math.random() - 0.5) * 1.6, 4.4 + i * 1.5, (Math.random() - 0.5) * 1.6);
      blob.castShadow = true; g.add(blob);
    }
    g.position.set(x, 0, z); g.scale.setScalar(sc);
    scene3.add(g);
  };
  for (let x = -150; x <= 150; x += 17) { tree(x + Math.random() * 6, -112 - Math.random() * 10, 1.1 + Math.random() * 0.7); }
  for (let z = -95; z <= 95; z += 19) {
    tree(-158 - Math.random() * 8, z, 1 + Math.random() * 0.7);
    tree(158 + Math.random() * 8, z, 1 + Math.random() * 0.7);
  }
  // giant stadium screen above the far stand
  const screenTex = canvasTexture(1024, 320, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#0b3d91"); grad.addColorStop(0.55, "#1565d8"); grad.addColorStop(1, "#d8232a");
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 8; g.strokeRect(14, 14, w - 28, h - 28);
    g.fillStyle = "#fff"; g.textAlign = "center";
    g.font = "900 118px system-ui, sans-serif";
    g.fillText("🏆 WORLD CUP 🏆", w / 2, 148);
    g.font = "800 58px system-ui, sans-serif"; g.fillStyle = "#ffd83d";
    g.fillText("THE FINAL · BLUE vs RED", w / 2, 238);
  });
  const frame = box(76, 25, 1.6, mat(0x1b2432, 0.6), 0, 44, -104);
  scene3.add(frame);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(72, 22.5),
    new THREE.MeshBasicMaterial({ map: screenTex }));
  screen.position.set(0, 44, -103.1);
  scene3.add(screen);
  for (const sx of [-32, 32]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 34, 10), mat(0x555f6e, 0.6, 0.4));
    post.position.set(sx, 17, -105); scene3.add(post);
  }
  // the two teams' country flags, huge, either side of the giant screen
  flagMats3 = [0, 1].map((i) => new THREE.MeshBasicMaterial({ map: flagTexture(i), side: THREE.DoubleSide }));
  [-58, 58].forEach((fxPos, i) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 30, 10), mat(0xdfe6ee, 0.5, 0.4));
    pole.position.set(fxPos - 11, 30, -100); scene3.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(22, 14), flagMats3[i]);
    flag.position.set(fxPos, 38, -100);
    scene3.add(flag); flags3.push(flag);
  });
  // colourful banners + flags along the far stand roof
  const bannerCols = [0xd8232a, 0xffd83d, 0x1565d8, 0x22c55e, 0xff7ab6, 0xff8c1a];
  for (let i = 0; i < 12; i++) {
    const bx = -110 + i * 20;
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(15, 3.4),
      new THREE.MeshStandardMaterial({ color: bannerCols[i % bannerCols.length], side: THREE.DoubleSide, roughness: 0.85 }));
    banner.position.set(bx, 31.5, -84);
    scene3.add(banner); flags3.push(banner);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 8.5, 8), mat(0xdfe6ee, 0.5, 0.4));
    pole.position.set(bx + 8.6, 40, -98); scene3.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.7),
      new THREE.MeshStandardMaterial({ color: bannerCols[(i + 3) % bannerCols.length], side: THREE.DoubleSide, roughness: 0.85 }));
    flag.position.set(bx + 10.9, 43.2, -98);
    scene3.add(flag); flags3.push(flag);
  }
  // floodlight glow halos
  const glowTex = canvasTexture(128, 128, (g) => {
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,250,215,.95)");
    grad.addColorStop(0.4, "rgba(255,240,180,.4)");
    grad.addColorStop(1, "rgba(255,240,180,0)");
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  });
  for (const [x, z] of [[-119, -75], [119, -75], [-119, 75], [119, 75]]) {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false }));
    glow.scale.set(17, 17, 1);
    glow.position.set(x, 27.6, z);
    scene3.add(glow);
  }
  // extra puffy clouds, pink-tinted by the sunset
  const cloudMats = [
    new THREE.MeshStandardMaterial({ color: 0x7cc98f, roughness: 1, transparent: true, opacity: 0.92 }),
    new THREE.MeshStandardMaterial({ color: 0xd8f2ff, roughness: 1, transparent: true, opacity: 0.9 }),
  ];
  for (let i = 0; i < 9; i++) {
    const cloud = new THREE.Group();
    for (let j = 0; j < 5; j++) {
      const puff = ball_(3 + Math.random() * 3.6, cloudMats[i % 2], j * 4.6 - 9, Math.random() * 2, Math.random() * 3.4);
      puff.scale.y = 0.52; puff.castShadow = false;
      cloud.add(puff);
    }
    cloud.position.set(-170 + i * 42 + Math.random() * 14, 52 + Math.random() * 20, -130 - Math.random() * 45);
    scene3.add(cloud);
  }
}

function fabricTexture(baseCss, stripeCss) {
  const tex = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = baseCss; g.fillRect(0, 0, w, h);
    g.fillStyle = stripeCss;
    for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 13, h);       // tonal kit stripes
    for (let i = 0; i < 5200; i++) {                                 // fabric grain
      g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.06)";
      g.fillRect(Math.random() * w, Math.random() * h, 1.4, 1.4);
    }
    g.fillStyle = "rgba(255,255,255,.10)";
    for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);           // mesh weave
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}
function skinTexture(baseCss) {
  const tex = canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = baseCss; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = Math.random() < 0.5 ? "rgba(255,235,210,.07)" : "rgba(120,60,30,.06)";
      g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
function tapered(rTop, rBottom, len, material) {
  // limb segment hanging down from its pivot, thicker at the top (muscle taper)
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, len, 18), material);
  m.position.y = -len / 2;
  m.castShadow = true;
  g.add(m);
  const cap = ball_(rTop, material, 0, 0, 0);
  cap.scale.y = 0.72;
  g.add(cap);
  return g;
}
function sponsorTexture(text) {
  return canvasTexture(512, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = "rgba(255,255,255,.96)";
    g.font = "900 72px system-ui, sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, w / 2, h / 2);
  });
}

function buildPlayer3(i) {
  const blue = i % 2 === 0;
  const goalie = i === 2 || i === 3;
  const kit = storeItem("players").kits[blue ? 0 : 1];
  const jerseyCss = goalie ? (blue ? "#ffd83d" : "#22c55e") : kit[0];
  const jerseyDark = goalie ? (blue ? "#d9a400" : "#15803d") : kit[1];
  const shortsCss = goalie ? "#151515" : kit[2];
  const skinCss = blue ? "#eebd93" : "#b97a52";
  const hairC = blue ? 0x2a1a0c : 0x111111;
  const skin = new THREE.MeshStandardMaterial({ map: skinTexture(skinCss), roughness: 0.58 });
  const skinShade = mat(blue ? 0xd9a678 : 0x9c623e, 0.62);
  const jerseyMat = new THREE.MeshStandardMaterial({ map: fabricTexture(jerseyCss, jerseyDark), roughness: 0.78 });
  const shortsMat = new THREE.MeshStandardMaterial({ map: fabricTexture(shortsCss, blue ? "#0a2450" : "#47090e"), roughness: 0.85 });
  const sockMat = mat(blue ? 0xf4f6f8 : 0xc81e26, 0.88);
  const shoeMat = mat(blue ? 0x10151f : 0xf5c518, 0.38, 0.08);
  const white = mat(0xffffff, 0.65);

  const root = new THREE.Group();          // at ground, faces +X locally
  const body = new THREE.Group();          // leans / twists / bobs
  // realistic human body proportions; only the head is oversized
  root.add(body);

  /* ---- torso: lathe profile (waist -> chest -> shoulders), jersey fabric ---- */
  const profile = [
    [0.02, 3.42], [0.66, 3.46], [0.74, 3.78], [0.78, 4.2],
    [0.86, 4.72], [0.88, 5.08], [0.76, 5.38], [0.42, 5.56], [0.2, 5.62],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const torso = new THREE.Mesh(new THREE.LatheGeometry(profile, 30), jerseyMat);
  torso.scale.set(0.74, 1, 1.12);
  torso.castShadow = true;
  body.add(torso);
  // chest sponsor, crest, maker mark, back number + name bar
  const sponsor = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.38),
    new THREE.MeshStandardMaterial({ map: sponsorTexture(blue ? "WAVES" : "FLAMES"), transparent: true, roughness: 0.8 })
  );
  sponsor.rotation.y = Math.PI / 2;
  sponsor.position.set(0.64, 4.62, 0);
  body.add(sponsor);
  const crest = new THREE.Mesh(new THREE.CircleGeometry(0.17, 24), mat(0xffd83d, 0.5));
  crest.rotation.y = Math.PI / 2;
  crest.position.set(0.6, 5.12, 0.48);
  body.add(crest);
  const maker = box(0.04, 0.09, 0.3, white, 0.6, 5.14, -0.5);
  body.add(maker);
  const num = new THREE.Mesh(
    new THREE.PlaneGeometry(1.05, 1.05),
    new THREE.MeshStandardMaterial({ map: numberTexture(goalie ? 1 : i >= 4 ? 4 : i + 1, jerseyCss), roughness: 0.78 })
  );
  num.rotation.y = -Math.PI / 2;
  num.position.set(-0.66, 4.55, 0);
  body.add(num);
  const nameBar = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 0.26),
    new THREE.MeshStandardMaterial({ map: sponsorTexture(blue ? "BLUE" : "RED"), transparent: true, roughness: 0.8 })
  );
  nameBar.rotation.y = -Math.PI / 2;
  nameBar.position.set(-0.64, 5.28, 0);
  body.add(nameBar);
  // collar + hem
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.1, 10, 24), white);
  collar.rotation.x = Math.PI / 2; collar.position.y = 5.58; collar.scale.set(0.8, 1.1, 1);
  body.add(collar);
  const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.78, 0.2, 26, 1, true), white);
  hem.position.y = 3.52; hem.scale.set(0.74, 1, 1.12);
  body.add(hem);

  /* ---- shorts: waistband, seat, two leg openings with side stripes ---- */
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.86, 0.85, 26), shortsMat);
  seat.position.y = 3.22; seat.scale.set(0.76, 1, 1.14); seat.castShadow = true;
  body.add(seat);
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.76, 0.22, 26, 1, true), white);
  waist.position.y = 3.62; waist.scale.set(0.75, 1, 1.13);
  body.add(waist);

  /* ---- neck + head with a real face ---- */
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.34, 0.62, 18), skin);
  neck.position.y = 5.78; neck.castShadow = true;
  body.add(neck);
  const headG = new THREE.Group();
  headG.position.y = 6.42;
  headG.scale.set(1.98, 2.08, 1.98);       // extra-big pro-player face on a realistic body
  const skull = ball_(0.62, skin, 0, 0.05, 0);
  skull.scale.set(0.94, 1.08, 0.88);
  headG.add(skull);
  const jaw = ball_(0.46, skin, 0.1, -0.34, 0);
  jaw.scale.set(0.92, 0.82, 0.82);
  headG.add(jaw);
  for (const s of [1, -1]) {
    const cheek = ball_(0.24, skin, 0.4, -0.14, 0.34 * s);
    cheek.scale.set(0.7, 0.85, 0.9);
    headG.add(cheek);
    // eye: white, iris, pupil, upper lid line, brow
    const eyeW = ball_(0.115, white, 0.53, 0.14, 0.23 * s);
    eyeW.scale.set(0.55, 0.82, 1.05);
    headG.add(eyeW);
    headG.add(ball_(0.062, mat(blue ? 0x4a2f18 : 0x1c1208, 0.35), 0.585, 0.14, 0.23 * s));
    headG.add(ball_(0.03, mat(0x050505, 0.3), 0.625, 0.14, 0.23 * s));
    const brow = box(0.07, 0.075, 0.3, mat(hairC, 0.9), 0.55, 0.34, 0.24 * s);
    brow.rotation.x = -0.14 * s;
    headG.add(brow);
    // ear with inner shade
    const ear = ball_(0.16, skin, -0.04, 0.02, 0.55 * s);
    ear.scale.set(0.62, 1, 0.42);
    headG.add(ear);
    const inner = ball_(0.085, skinShade, -0.02, 0.02, 0.63 * s);
    inner.scale.set(0.5, 0.9, 0.3);
    headG.add(inner);
    // sideburn
    headG.add(box(0.2, 0.34, 0.07, mat(hairC, 0.92), 0.22, 0.08, 0.53 * s));
  }
  // nose: bridge + tip + nostrils
  const bridge = box(0.3, 0.42, 0.17, skin, 0.55, 0.02, 0);
  bridge.rotation.z = -0.22;
  headG.add(bridge);
  headG.add(ball_(0.14, skin, 0.66, -0.16, 0));
  for (const s of [1, -1]) headG.add(ball_(0.045, skinShade, 0.63, -0.27, 0.09 * s));
  // lips
  const lipMat = mat(blue ? 0xb4654f : 0x8f4a38, 0.55);
  const lipTop = ball_(0.13, lipMat, 0.52, -0.42, 0); lipTop.scale.set(0.55, 0.42, 1.5);
  const lipBot = ball_(0.14, lipMat, 0.5, -0.52, 0); lipBot.scale.set(0.55, 0.5, 1.35);
  headG.add(lipTop, lipBot);
  /* Professional-player heads:
     Blue = slicked-back hair, skin fade, headband, trimmed beard.
     Red  = curly top, skin fade, goatee, gold earring. */
  const hairMat = mat(hairC, 0.92);
  const fadeMat = mat(blue ? 0x4a3421 : 0x2b2b2b, 0.95);
  // skin-fade sides (shorter, lighter hair low on the head)
  for (const s of [1, -1]) {
    const fade = ball_(0.6, fadeMat, -0.08, 0.16, 0.3 * s);
    fade.scale.set(0.92, 0.78, 0.62);
    headG.add(fade);
  }
  const hair = ball_(0.66, hairMat, -0.1, 0.34, 0);
  hair.scale.set(0.96, 0.8, 0.9);
  headG.add(hair);
  // stubble speckle over the jaw
  const stubbleTex = canvasTexture(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = "rgba(30,20,14,.55)";
    for (let i = 0; i < 2400; i++) g.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6);
  });
  const stubble = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 24, 18),
    new THREE.MeshStandardMaterial({ map: stubbleTex, transparent: true, roughness: 0.95 })
  );
  stubble.position.set(0.13, -0.36, 0);
  stubble.scale.set(0.88, 0.74, 0.84);
  headG.add(stubble);
  headG.add(lipTop, lipBot);
  if (blue) {
    // slicked-back strands sweeping from hairline to crown
    for (let k = -3; k <= 3; k++) {
      const strand = ball_(0.16, hairMat, 0.16 - Math.abs(k) * 0.03, 0.66 - Math.abs(k) * 0.055, k * 0.17);
      strand.scale.set(2.6, 0.5, 0.72);
      strand.rotation.z = 0.34;
      headG.add(strand);
    }
    // headband
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.11, 10, 30), mat(0x0d2f66, 0.8));
    band.rotation.x = Math.PI / 2 - 0.18;
    band.position.set(-0.02, 0.42, 0);
    band.scale.set(0.96, 0.9, 1);
    headG.add(band);
    const bandStripe = new THREE.Mesh(new THREE.TorusGeometry(0.61, 0.035, 8, 30), white);
    bandStripe.rotation.copy(band.rotation);
    bandStripe.position.copy(band.position);
    bandStripe.scale.copy(band.scale);
    headG.add(bandStripe);
    // trimmed full beard around jaw and chin
    const beard = ball_(0.52, hairMat, 0.1, -0.46, 0);
    beard.scale.set(0.84, 0.68, 0.88);
    headG.add(beard);
    headG.add(lipTop, lipBot);
  } else {
    // curly top: cluster of tight curls
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.42;
      const curl = ball_(0.13 + Math.random() * 0.07, hairMat,
        -0.05 + Math.cos(a) * r, 0.72 + Math.random() * 0.24 - r * 0.32, Math.sin(a) * r * 1.05);
      headG.add(curl);
    }
    // goatee: mustache + chin beard
    const mustache = ball_(0.16, hairMat, 0.52, -0.34, 0);
    mustache.scale.set(0.55, 0.42, 1.7);
    headG.add(mustache);
    const goatee = ball_(0.3, hairMat, 0.34, -0.62, 0);
    goatee.scale.set(0.8, 0.95, 0.78);
    headG.add(goatee);
    headG.add(lipTop, lipBot);
    // gold earring
    const earring = new THREE.Mesh(
      new THREE.TorusGeometry(0.09, 0.028, 8, 18),
      mat(0xffc933, 0.3, 0.85)
    );
    earring.position.set(-0.04, -0.2, 0.62);
    headG.add(earring);
  }
  // eye shine
  for (const s of [1, -1]) headG.add(ball_(0.022, white, 0.64, 0.19, 0.26 * s));
  body.add(headG);

  /* ---- arms: deltoid, bicep, tapered forearm, hand with fingers ---- */
  const arms = [];
  for (const s of [1, -1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(0, 5.28, 0.98 * s);
    const delt = ball_(0.44, jerseyMat, 0, -0.08, 0.08 * s);
    delt.scale.set(0.9, 1.05, 0.95);
    shoulder.add(delt);
    const sleeve = tapered(0.4, 0.34, 0.72, jerseyMat);
    sleeve.position.y = -0.18;
    shoulder.add(sleeve);
    const sleeveTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.37, 0.16, 18, 1, true), white);
    sleeveTrim.position.y = -0.86;
    shoulder.add(sleeveTrim);
    const upper = tapered(0.34, 0.26, 0.95, skin);
    upper.position.y = -0.72;
    shoulder.add(upper);
    const bicep = ball_(0.34, skin, 0.1, -1.05, 0);
    bicep.scale.set(0.9, 1.35, 0.9);
    shoulder.add(bicep);
    const elbow = new THREE.Group();
    elbow.position.y = -1.62;
    elbow.add(ball_(0.24, skin, 0, 0, 0));
    elbow.add(tapered(0.27, 0.19, 0.95, skin));
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.22, 14), white);
    wrist.position.y = -1.02;
    elbow.add(wrist);
    // hand: palm, four curled fingers, thumb
    const hand = new THREE.Group();
    hand.position.y = -1.18;
    const palm = box(0.34, 0.52, 0.44, skin, 0.02, -0.2, 0);
    hand.add(palm);
    for (let f = 0; f < 4; f++) {
      const finger = tapered(0.075, 0.06, 0.34, skin);
      finger.position.set(0.06, -0.44, -0.16 + f * 0.105);
      finger.rotation.z = 0.5;                                            // relaxed curl
      hand.add(finger);
    }
    const thumb = tapered(0.085, 0.065, 0.32, skin);
    thumb.position.set(0.14, -0.28, 0.24 * s);
    thumb.rotation.x = 0.7 * s;
    hand.add(thumb);
    elbow.add(hand);
    shoulder.add(elbow);
    shoulder.rotation.x = 0.1 * s;
    body.add(shoulder);
    arms.push({ shoulder, elbow, side: s });
  }

  /* ---- legs: quad thigh, knee, calf + sock, shaped cleat with studs ---- */
  const legs = [];
  for (const s of [1, -1]) {
    const hip = new THREE.Group();
    hip.position.set(0, 3.3, 0.46 * s);
    const shortLeg = tapered(0.52, 0.46, 0.95, shortsMat);
    shortLeg.position.y = 0.08;
    hip.add(shortLeg);
    const shortHem = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.48, 0.18, 20, 1, true), white);
    shortHem.position.y = -0.82;
    hip.add(shortHem);
    const stripeSide = box(0.5, 0.95, 0.07, white, 0, -0.35, 0.5 * s);
    hip.add(stripeSide);
    const thigh = tapered(0.44, 0.3, 1.15, skin);
    thigh.position.y = -0.55;
    hip.add(thigh);
    const quad = ball_(0.4, skin, 0.16, -1.05, 0);
    quad.scale.set(0.85, 1.5, 0.9);
    hip.add(quad);
    const knee = new THREE.Group();
    knee.position.y = -1.68;
    const kneecap = ball_(0.27, skin, 0.12, 0, 0);
    kneecap.scale.set(0.75, 0.95, 0.95);
    knee.add(kneecap);
    const calf = ball_(0.34, sockMat, -0.14, -0.42, 0);
    calf.scale.set(0.85, 1.55, 0.88);
    knee.add(calf);
    knee.add(tapered(0.31, 0.2, 1.25, sockMat));
    const sockBand = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.34, 0.22, 18, 1, true), white);
    sockBand.position.y = -0.24;
    knee.add(sockBand);
    // cleat: shaped upper, toe, heel, laces, sole, studs
    const shoe = new THREE.Group();
    shoe.position.set(0.08, -1.38, 0);
    const upperShoe = ball_(0.52, shoeMat, 0.18, -0.12, 0);
    upperShoe.scale.set(1.55, 0.62, 0.72);
    shoe.add(upperShoe);
    const heel = box(0.5, 0.52, 0.58, shoeMat, -0.42, -0.1, 0);
    shoe.add(heel);
    const toeStripe = box(0.16, 0.3, 0.6, white, 0.78, -0.16, 0);
    shoe.add(toeStripe);
    for (let l = 0; l < 3; l++) {
      const lace = box(0.09, 0.07, 0.42, white, 0.42 - l * 0.24, 0.14 - l * 0.03, 0);
      lace.rotation.z = -0.35;
      shoe.add(lace);
    }
    const sole = box(1.5, 0.16, 0.66, mat(0x1b1b1b, 0.55), 0.16, -0.42, 0);
    shoe.add(sole);
    for (const sx of [-0.42, 0.05, 0.55]) {
      for (const sz of [-0.2, 0.2]) {
        const stud = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 10), mat(0x333333, 0.5));
        stud.rotation.x = Math.PI;
        stud.position.set(sx, -0.58, sz);
        shoe.add(stud);
      }
    }
    knee.add(shoe);
    hip.add(knee);
    body.add(hip);
    legs.push({ hip, knee, side: s });
  }
  root.scale.setScalar(1.24);
  const label = nameSprite();
  label.position.y = 9.8;
  root.add(label);
  root.userData = { body, headG, arms, legs, label };
  scene3.add(root);
  return root;
}

function init3D() {
  if (renderer3) return true;
  if (failed3 || typeof THREE === "undefined") {
    if (canvas3dEl) canvas3dEl.style.display = "none";
    return false;
  }
  try {
    renderer3 = new THREE.WebGLRenderer({ canvas: canvas3dEl, antialias: true });
  } catch (e) {
    failed3 = true;
    if (canvas3dEl) canvas3dEl.style.display = "none";
    return false;
  }
  canvas.style.display = "none";   // 3D is live; hide the 2D fallback canvas
  renderer3.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer3.setSize(W, H, false);
  renderer3.shadowMap.enabled = true;
  renderer3.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer3.outputEncoding = THREE.sRGBEncoding;
  renderer3.toneMapping = THREE.ACESFilmicToneMapping;
  renderer3.toneMappingExposure = 1.12;

  scene3 = new THREE.Scene();
  applyBackground();
  camera3 = new THREE.PerspectiveCamera(44, W / H, 0.1, 600);
  camera3.position.set(0, 42, 178);          // perfectly sideways: dead-center, straight across
  camera3.lookAt(0, 2, 0);

  scene3.add(new THREE.HemisphereLight(0xcfe8ff, 0x2e7d3a, 0.85));
  const sun = new THREE.DirectionalLight(0xfff2d9, 1.65);
  sun.position.set(-45, 72, 38);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -62; sun.shadow.camera.right = 62;
  sun.shadow.camera.top = 48; sun.shadow.camera.bottom = -48;
  sun.shadow.camera.far = 220;
  sun.shadow.bias = -0.0004;
  scene3.add(sun);
  const fill = new THREE.DirectionalLight(0xbfe0ff, 0.35);
  fill.position.set(50, 40, -30);
  scene3.add(fill);

  buildStadium();
  buildBackdrop();
  players3 = [buildPlayer3(0), buildPlayer3(1)];
  goalies3 = [buildPlayer3(2), buildPlayer3(3)];   // yellow / green goalie kits
  defenders3 = [buildPlayer3(4), buildPlayer3(5), buildPlayer3(5)]; // defender pool (extra for Normal/Hard)
  ball3 = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_R * S3 * 0.88, 36, 28),
    new THREE.MeshStandardMaterial({ map: soccerBallTexture(), roughness: 0.42 })
  );
  ball3.castShadow = true;
  scene3.add(ball3);
  arrow3 = new THREE.Mesh(
    new THREE.ConeGeometry(0.85, 1.7, 20),
    new THREE.MeshStandardMaterial({ color: 0xffd83d, emissive: 0x8a6d00, roughness: 0.4 })
  );
  arrow3.rotation.x = Math.PI;
  scene3.add(arrow3);
  // victory-lap flag the winner carries across the field
  celebFlag3 = new THREE.Group();
  const cpole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 13, 8), mat(0xdfe6ee, 0.5, 0.4));
  cpole.position.y = 6.5; celebFlag3.add(cpole);
  celebFlagMat3 = new THREE.MeshBasicMaterial({ map: flagTexture(0), side: THREE.DoubleSide });
  const cflag = new THREE.Mesh(new THREE.PlaneGeometry(11, 6.9), celebFlagMat3);
  cflag.position.set(-5.6, 9.4, 0); celebFlag3.add(cflag);
  celebFlag3.visible = false;
  scene3.add(celebFlag3);
  return true;
}

function animatePlayer3(root, p, i, now) {
  const u = root.userData;
  root.position.set(X3(p.x), (p.z || 0) * S3, Z3(p.y));
  root.rotation.y = -p.dir;
  const airborne = (p.z || 0) > 8;
  const speed = Math.hypot(p.vx || 0, p.vy || 0);
  const running = p.moving && !airborne;
  const swing = running ? Math.sin(p.runPhase) : 0;
  const swingAmp = running ? Math.min(1, 0.45 + speed / 420) : 0;
  u.body.position.y = running ? Math.abs(Math.cos(p.runPhase)) * 0.22 : Math.sin(now / 480 + i * 2) * 0.05;
  u.body.rotation.z = airborne ? -0.08 : -(running ? 0.13 + speed / 2600 : 0.02);
  u.body.rotation.x = (p.strafe || 0) * 0.16;
  u.body.rotation.y = (running ? swing * 0.16 : 0) + (p.kickT > 0 ? -0.35 * Math.sin((1 - p.kickT / 0.34) * Math.PI) : 0);
  if (p.flickT > 0) u.body.rotation.y += (1 - p.flickT / 0.55) * Math.PI * 2;   // flick spin
  if (p.slideT > 0) {                       // slide tackle: lean right back, low
    const k = Math.sin(Math.min(1, (0.45 - p.slideT) / 0.45) * Math.PI);
    u.body.rotation.z = 0.95 * k;
    u.body.position.y = -1.5 * k;
  }
  if (p.fallT > 0) {                        // tackled: flat on the grass, then get up
    const k = Math.min(1, p.fallT / 0.45, (1.3 - p.fallT) / 0.18 + 0.2);
    u.body.rotation.z = 1.45 * Math.max(0, Math.min(1, k));
    u.body.position.y = -2.2 * Math.max(0, Math.min(1, k));
  }
  const toBall = Math.atan2(game.ball.y - p.y, game.ball.x - p.x);
  let headTurn = toBall - p.dir;
  while (headTurn > Math.PI) headTurn -= Math.PI * 2;
  while (headTurn < -Math.PI) headTurn += Math.PI * 2;
  u.headG.rotation.y = Math.max(-0.85, Math.min(0.85, -headTurn));
  u.headG.rotation.z = airborne ? 0.12 : (running ? 0.1 : Math.sin(now / 900 + i) * 0.05);
  const kickCurve = p.kickT > 0 ? Math.sin((1 - p.kickT / 0.34) * Math.PI) : 0;
  u.legs.forEach((leg, li) => {
    const phase = swing * (li === 0 ? 1 : -1);
    if (p.slideT > 0) {
      leg.hip.rotation.z = li === 1 ? -1.5 : 0.55;        // tackling leg stretched out
      leg.knee.rotation.z = li === 1 ? 0.05 : 1.15;
    } else if (p.fallT > 0) {
      leg.hip.rotation.z = li === 0 ? -0.35 : 0.3;
      leg.knee.rotation.z = 0.45;
    } else if (airborne) {
      leg.hip.rotation.z = li === 0 ? -0.85 : 0.45;      // tucked jump
      leg.knee.rotation.z = li === 0 ? 0.9 : 0.55;
    } else if (kickCurve > 0 && li === 1) {
      leg.hip.rotation.z = -1.55 * kickCurve;            // big kick swing
      leg.knee.rotation.z = 0.25 * kickCurve;
    } else {
      leg.hip.rotation.z = -phase * 0.95 * swingAmp;
      leg.knee.rotation.z = Math.max(0, -phase) * 1.05 * swingAmp + 0.06;
    }
    leg.hip.rotation.x = (p.strafe || 0) * (li === 0 ? 1 : -1) *
      (0.3 + 0.28 * Math.sin(p.runPhase)) * (running ? 1 : 0);
  });
  u.arms.forEach((arm, ai) => {
    const phase = swing * (ai === 0 ? -1 : 1);
    if (airborne) {
      arm.shoulder.rotation.z = -0.5;
      arm.shoulder.rotation.x = arm.side * 1.9;          // arms up!
      arm.elbow.rotation.z = -0.35;
    } else {
      arm.shoulder.rotation.z = -phase * 0.8 * swingAmp + (kickCurve > 0 ? 0.5 * kickCurve : 0);
      arm.shoulder.rotation.x = arm.side * 0.16;
      arm.elbow.rotation.z = -0.55 - Math.max(0, phase) * 0.5 * swingAmp;
    }
  });
  setSpriteName(u.label, i >= 4 ? "DEFENDER" : i >= 2 ? "GOALIE" : names[i], i >= 2 && i < 4 ? "rgba(20,20,20,.92)" : (i % 2 === 0 ? "rgba(21,101,216,.92)" : "rgba(216,35,42,.92)"));
}

function burstConfetti3(x) {
  if (!init3D()) return false;
  const colors = [0xffd83d, 0xff5d5d, 0x4da3ff, 0x7dff8a, 0xff9ff3];
  for (let i = 0; i < 110; i++) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.06, 0.28),
      new THREE.MeshBasicMaterial({ color: colors[i % colors.length], side: THREE.DoubleSide })
    );
    m.position.set(X3(x), 3 + Math.random() * 3, Z3(H / 2) + (Math.random() - 0.5) * GOAL_H * S3);
    m.userData = {
      vx: (Math.random() - 0.5) * 26, vy: 9 + Math.random() * 13, vz: (Math.random() - 0.5) * 26,
      rx: (Math.random() - 0.5) * 11, rz: (Math.random() - 0.5) * 11, life: 2.4,
    };
    scene3.add(m);
    confetti3.push(m);
  }
  return true;
}

function updateBanner() {
  const banner = $("#banner");
  if (game.phase === "goal") {
    banner.textContent = "⚽ GOAL! " + names[game.scorer] + " scores!";
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }
}

function draw3D(dt) {
  const now = performance.now();
  const winner = game.phase === "over" && game.score[0] !== game.score[1] ? (game.score[0] > game.score[1] ? 0 : 1) : -1;
  if (winner >= 0 && celebFlag3) {
    // victory lap: winner runs across the whole field holding their country flag
    const lap = ((now - celebT) / 5200) % 1;
    const cx = FIELD.x + 60 + lap * (FIELD.w - 120);
    const fake = Object.assign({}, game.players[winner], {
      x: cx, y: H / 2 + Math.sin(lap * Math.PI * 4) * 60, dir: 0, aim: 0,
      moving: true, vx: 320, vy: 0, z: Math.abs(Math.sin(now / 160)) * 26,
      runPhase: now / 85, kickT: 0, flickT: 0, slideT: 0, fallT: 0, strafe: 0,
    });
    animatePlayer3(players3[winner], fake, winner, now);
    animatePlayer3(players3[1 - winner], game.players[1 - winner], 1 - winner, now);
    celebFlag3.visible = true;
    celebFlag3.position.set(X3(cx) + 1.2, (fake.z || 0) * S3 + 2.5, Z3(fake.y));
    celebFlag3.rotation.z = Math.sin(now / 200) * 0.12;
    if (celebFlagMat3.userData.winner !== winner) {
      celebFlagMat3.userData.winner = winner;
      celebFlagMat3.map = flagTexture(winner); celebFlagMat3.needsUpdate = true;
    }
    if (Math.random() < dt * 2.2) burstConfetti(cx);
  } else {
    if (celebFlag3) celebFlag3.visible = false;
    animatePlayer3(players3[0], game.players[0], 0, now);
    animatePlayer3(players3[1], game.players[1], 1, now);
  }
  animatePlayer3(goalies3[0], game.goalies[0], 2, now);
  animatePlayer3(goalies3[1], game.goalies[1], 3, now);
  defenders3.forEach((m, di) => {
    const d = (game.defenders || [])[di];
    m.visible = !!d;
    if (d) animatePlayer3(m, d, d.team === 0 ? 4 : 5, now);
  });
  if (goals3[1]) goals3[1].scale.z = oppGoalH() / GOAL_H;   // Hard: smaller opponent goal
  // ball position + rolling rotation from its movement
  const bx = X3(game.ball.x), bz = Z3(game.ball.y);
  ball3.position.set(bx, BALL_R * S3 * 0.88 + (game.ball.z || 0) * S3, bz);
  if ((game.ball.trail || 0) > 0 && (game.ball.z || 0) > 12) {
    const cols = [0xff5d5d, 0xffd83d, 0x7dff8a, 0x4da3ff, 0xff9ff3];
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8),
      new THREE.MeshBasicMaterial({ color: cols[Math.floor(now / 60) % cols.length], transparent: true, opacity: 0.85 }));
    m.position.copy(ball3.position);
    m.userData = { vx: 0, vy: -1.5, vz: 0, rx: 0, rz: 0, life: 0.55 };
    scene3.add(m); confetti3.push(m);
  }
  if (prevBall3 && dt > 0) {
    const dx = bx - prevBall3.x, dz = bz - prevBall3.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.0001) {
      const axis = new THREE.Vector3(dz / dist, 0, -dx / dist);
      ball3.rotateOnWorldAxis(axis, dist / (BALL_R * S3 * 0.88));
    }
  }
  prevBall3 = { x: bx, z: bz };
  // "you" arrow over your player
  const showArrow = (mode === "host" || mode === "guest" || mode === "cpu") && game.phase === "play";
  arrow3.visible = !!showArrow;
  if (showArrow) {
    const me = game.players[myIndex];
    arrow3.position.set(X3(me.x), 9.6 + (me.z || 0) * S3 + Math.sin(now / 220) * 0.45, Z3(me.y));
  }
  // corner flags flutter
  flags3.forEach((f, i) => { f.rotation.y = Math.sin(now / 260 + i * 1.7) * 0.45; });
  // confetti physics
  confetti3 = confetti3.filter((m) => {
    m.userData.life -= dt;
    if (m.userData.life <= 0) { scene3.remove(m); return false; }
    m.userData.vy -= 17 * dt;
    m.position.x += m.userData.vx * dt;
    m.position.y = Math.max(0.15, m.position.y + m.userData.vy * dt);
    m.position.z += m.userData.vz * dt;
    m.rotation.x += m.userData.rx * dt;
    m.rotation.z += m.userData.rz * dt;
    return true;
  });
  // perfectly sideways camera: fixed dead-center, looking straight across
  camera3.position.set(0, 42, 178);
  camera3.lookAt(0, 2, 0);
  renderer3.render(scene3, camera3);
  updateBanner();
}

function draw(dt) {
  if (init3D()) { draw3D(dt); return; }
  draw2D(dt);
}

/* ---------------- buttons ---------------- */
function applyBackground() {
  if (!scene3 || typeof THREE === "undefined") return;
  const bg = storeItem("backgrounds");
  scene3.background = canvasTexture(16, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, bg.sky[0]);
    grad.addColorStop(0.38, bg.sky[1]);
    grad.addColorStop(0.66, bg.sky[2]);
    grad.addColorStop(0.86, bg.sky[3]);
    grad.addColorStop(1, bg.sky[4]);
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
  scene3.fog = new THREE.Fog(bg.fog, 150, 320);
}
function applyBall() {
  if (ball3) { ball3.material.map = soccerBallTexture(); ball3.material.needsUpdate = true; }
}
function applyPlayers() {
  if (!scene3 || !players3.length) return;
  players3.forEach((p) => scene3.remove(p));
  defenders3.forEach((p) => scene3.remove(p));
  players3 = [buildPlayer3(0), buildPlayer3(1)];
  defenders3 = [buildPlayer3(4), buildPlayer3(5), buildPlayer3(5)];
}
function applyMove() {
  specialMoves[myIndex] = storeState.equip.moves;
  if (mode === "local") specialMoves = [storeState.equip.moves, storeState.equip.moves];
  const btn = $("#btn-rainbow");
  if (btn) btn.textContent = moveItem(storeState.equip.moves).icon;
  updateScoreboard();
}
function renderStore() {
  saveStore();
  for (const cat of ["balls", "players", "backgrounds", "moves"]) {
    const box = $("#store-" + cat);
    box.innerHTML = "";
    for (const item of STORE[cat]) {
      const owned = storeState.owned[cat].includes(item.id);
      const equipped = storeState.equip[cat] === item.id;
      const div = document.createElement("div");
      div.className = "store-item" + (equipped ? " equipped" : "");
      const btn = document.createElement("button");
      btn.textContent = equipped ? "✓ Using" : owned ? "Use" : "🪙 " + item.price;
      btn.disabled = equipped || (!owned && storeState.coins < item.price);
      btn.addEventListener("click", () => {
        if (!owned) {
          if (storeState.coins < item.price) return;
          storeState.coins -= item.price;
          storeState.owned[cat].push(item.id);
          beep(880, 0.12, "triangle", 0.16); beep(1320, 0.16, "triangle", 0.14, 0.09);
        }
        storeState.equip[cat] = item.id;
        saveStore();
        if (cat === "balls") applyBall();
        if (cat === "players") applyPlayers();
        if (cat === "backgrounds") applyBackground();
        if (cat === "moves") applyMove();
        renderStore();
      });
      div.innerHTML = '<div class="icon">' + item.icon + '</div><div class="iname">' + item.name + "</div>";
      div.appendChild(btn);
      box.appendChild(div);
    }
  }
}
$("#btn-full").addEventListener("click", () => {
  const el = document.documentElement;
  if (document.fullscreenElement) document.exitFullscreen();
  else if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
});
$("#btn-store").addEventListener("click", () => { renderStore(); $("#store").classList.remove("hidden"); });
$("#btn-store-close").addEventListener("click", () => $("#store").classList.add("hidden"));
$("#store").addEventListener("click", (e) => { if (e.target.id === "store") $("#store").classList.add("hidden"); });
saveStore();
for (const sel of ["#country-me", "#country-opp"]) {
  const el = $(sel);
  if (!el || !el.appendChild) continue;
  COUNTRIES.forEach(([flag, name], i) => {
    const opt = document.createElement("option");
    opt.value = i; opt.textContent = flag + " " + name;
    el.appendChild(opt);
  });
}
$("#country-me").value = countries[0];
$("#country-opp").value = countries[1];
function applyCountries() {
  countries = [Number($("#country-me").value) || 0, Number($("#country-opp").value) || 0];
  try { localStorage.setItem("soc-countries", JSON.stringify(countries)); } catch (e) {}
  refreshStadiumFlags();
  updateScoreboard();
}
$("#country-me").addEventListener("change", applyCountries);
$("#country-opp").addEventListener("change", applyCountries);
$("#btn-create").addEventListener("click", createOnline);
$("#btn-join").addEventListener("click", () => joinOnline($("#join-code").value));
$("#join-code").addEventListener("keydown", (e) => { if (e.key === "Enter") joinOnline($("#join-code").value); });
$("#btn-cpu").addEventListener("click", () => {
  const d = $("#difficulty");
  d.classList.toggle("hidden");
  if (!d.classList.contains("hidden")) d.scrollIntoView({ behavior: "smooth", block: "center" });
});
for (const diff of ["easy", "normal", "hard"]) {
  $("#btn-diff-" + diff).addEventListener("click", () => {
    difficulty = diff;
    teardownPeer(); mode = "cpu"; myIndex = 0;
    specialMoves = [storeState.equip.moves, "rainbow"]; applyMove();
    names = [myName(), "Computer (" + diff + ")"];
    $("#difficulty").classList.add("hidden");
    startMatch();
  });
}
$("#btn-local").addEventListener("click", () => {
  teardownPeer(); mode = "local"; myIndex = 0;
  specialMoves = [storeState.equip.moves, storeState.equip.moves]; applyMove();
  names = ["Blue (WASD)", "Red (Arrows)"];
  startMatch();
});
$("#btn-copy").addEventListener("click", async () => {
  const link = location.origin + location.pathname + "?room=" + roomCode;
  try {
    await navigator.clipboard.writeText(link);
    $("#btn-copy").textContent = "✅ Link copied!";
  } catch (e) {
    $("#lobby-msg").textContent = "Send your friend this link: " + link;
  }
  setTimeout(() => { $("#btn-copy").textContent = "📋 Copy invite link"; }, 2500);
});
$("#btn-rematch").addEventListener("click", () => {
  if (mode === "host" || mode === "guest") {
    if (conn && conn.open) conn.send({ t: "rematch" });
    startMatch();
  } else if (mode === "cpu" || mode === "local") {
    startMatch();
  } else {
    showMenu("");
  }
});
$("#btn-menu").addEventListener("click", () => showMenu(""));

/* invite link: ?room=ABCD pre-fills the join box */
const roomParam = new URLSearchParams(location.search).get("room");
if (roomParam) {
  $("#join-code").value = roomParam.toUpperCase().slice(0, 4);
  setStatus("Your friend invited you! Type your name, then tap Join game.");
}

/* ---------------- main loop ---------------- */
let lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - lastT) / 1000;
  lastT = now;
  dt = Math.min(dt, 0.05);

  if (mode === "host" || mode === "cpu" || mode === "local") {
    if (mode === "cpu") cpuThink(dt);
    // fixed-ish substeps keep fast kicks from tunneling through walls
    const steps = 3;
    for (let i = 0; i < steps; i++) simulate(dt / steps);
    updateScoreboard();
    if (mode === "host") {
      sendTimer += dt;
      if (sendTimer > 1 / 30) { sendTimer = 0; sendState(); }
    }
  } else if (mode === "guest") {
    applyGuestState(dt);
    inputTimer += dt;
    if (inputTimer > 0.1) { inputTimer = 0; sendInput(); }
  }
  draw(dt);
}
requestAnimationFrame(frame);
updateScoreboard();

import type { ProjectFileEntry } from '../src/utils/projectSchema';

export type GameEngineMode = '2d' | '3d' | 'pixel-art';

export interface GameDesignBrief {
  title: string;
  engineMode: GameEngineMode;
  genre:
    | 'fighting-arena'
    | 'space-shooter'
    | 'racing-3d'
    | 'pixel-platformer'
    | 'topdown-rpg'
    | 'puzzle-match'
    | 'arcade-survival';
  instructions: string;
  accentHex: string;
  secondaryHex: string;
  playerLabel: string;
}

export function buildStructuredGameBrief(rawQuery: string): GameDesignBrief {
  const clean = (rawQuery || '')
    .replace(/^\/(?:jogo|jogos|game|arcade)\s+/i, '')
    .replace(/^\[(?:2D Arcade|3D Three\.js|Pixel Art)\]\s*/i, '')
    .trim();

  const fullText = `${rawQuery || ''} ${clean}`.toLowerCase();
  const is3D = /\b3d|three\.?js|webgl|corrida\s*3d\b/i.test(fullText);
  const isPixel = /\bpixel|pixel[-_\s]*art|retr[oô]|plataforma|crystal|cristal\b/i.test(fullText);
  const isFighting = /\blut[ae]\w*|fight\w*|combate|batalha|porrad\w*|soco\w*|murr\w*|chut\w*|tap[ae]\w*|golpe\w*|poder\w*|mortal|kombat|street\s*fighter|tekken|boxe|mma|karate|kung\s*fu|samurai|ninja\b/i.test(fullText);
  const isRpg = /\brpg|masmorra|dungeon|espada|her[oó]i|top[-_\s]?down|aventura\b/i.test(fullText);
  const isPuzzle = /\bpuzzle|quebra[-_\s]?cabe[çc]a|gemas|match|l[oó]gica|blocos|tetris\b/i.test(fullText);
  const isRacing = /\bcorrida|carro|drift|pista|racing|velocidade|f1|moto\b/i.test(fullText);
  const isShooter = /\bnave|espac|star|asteroide|tiro|shooter\b/i.test(fullText);

  if (isFighting) {
    const mode: GameEngineMode = is3D ? '3d' : isPixel ? 'pixel-art' : '2d';
    return {
      title: mode === '3d' ? 'APEX CLASH 3D' : mode === 'pixel-art' ? 'PIXEL KOMBAT' : 'APEX CLASH ARENA',
      engineMode: mode,
      genre: 'fighting-arena',
      instructions: 'Mova (A/D ou ◀/▶), defenda (S/Shift/DEF) e encaixe Soco (J), Chute (K), Tapa (L) e Poder Especial (U/Espaço). Melhor de 3 rounds!',
      accentHex: '#e05267',
      secondaryHex: '#38bdf8',
      playerLabel: 'ROUND',
    };
  }

  if (isPuzzle) {
    return {
      title: 'LOID GEM MATRIX PUZZLE',
      engineMode: '2d',
      genre: 'puzzle-match',
      instructions: 'Combine pares/sequências adjacentes de gemas para fazer combos antes do tempo acabar!',
      accentHex: '#e05267',
      secondaryHex: '#a855f7',
      playerLabel: 'COMBO',
    };
  }

  if (isRpg) {
    return {
      title: 'OBSIDIAN DUNGEON RPG',
      engineMode: isPixel ? 'pixel-art' : '2d',
      genre: 'topdown-rpg',
      instructions: 'Explore a arena, desvie dos espectros e ataque com Espaço/Botão Ação ou WASD.',
      accentHex: '#e05267',
      secondaryHex: '#22c55e',
      playerLabel: 'HP',
    };
  }

  if (isPixel && !isRacing) {
    return {
      title: 'CRYSTAL PIXEL RUNNER',
      engineMode: 'pixel-art',
      genre: 'pixel-platformer',
      instructions: 'Salte sobre espinhos e colete cristais dourados. Use W/↑/Espaço para pular e ←/→ para mover.',
      accentHex: '#38bdf8',
      secondaryHex: '#f59e0b',
      playerLabel: 'ONDA',
    };
  }

  if (is3D || isRacing) {
    return {
      title: 'NEON DRIFT 3D',
      engineMode: is3D ? '3d' : '2d',
      genre: 'racing-3d',
      instructions: 'Desvie das barreiras e colete orbes de turbo. Use setas/A-D, arraste ou botões touch.',
      accentHex: '#e05267',
      secondaryHex: '#38bdf8',
      playerLabel: 'TURBO',
    };
  }

  return {
    title: isShooter ? 'STAR STRIKER ARCADE' : 'LOID ARCADE OVERDRIVE',
    engineMode: '2d',
    genre: isShooter ? 'space-shooter' : 'arcade-survival',
    instructions: 'Mova com WASD/Setas ou arraste o dedo. Atire automaticamente e vença ondas + chefes.',
    accentHex: '#e05267',
    secondaryHex: '#38bdf8',
    playerLabel: 'VIDAS',
  };
}

function escapeHtml(s: string): string {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function buildModularGameFiles(rawQuery: string): ProjectFileEntry[] {
  const brief = buildStructuredGameBrief(rawQuery);
  const is3D = brief.engineMode === '3d';
  const isPixel = brief.engineMode === 'pixel-art';
  const isFighting = brief.genre === 'fighting-arena';

  const indexHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
  <title>${escapeHtml(brief.title)}</title>
  <link rel="stylesheet" href="./assets/css/game.css" />
</head>
<body data-state="menu">
  <canvas id="gameCanvas"></canvas>

  ${isFighting ? `<div class="fight-hud">
    <div class="fighter-col">
      <div class="fighter-meta"><span>VOCÊ</span><span id="pRounds">●●</span></div>
      <div class="hp-track"><div class="hp-fill p1" id="pHp"></div></div>
      <div class="en-track"><div class="en-fill" id="pEn"></div></div>
    </div>
    <div class="round-core">
      <div class="round-timer" id="hudStatus">99</div>
      <div class="round-score">PTS <strong id="hudScore">0</strong></div>
    </div>
    <div class="fighter-col right">
      <div class="fighter-meta"><span id="eRounds">●●</span><span>RIVAL IA</span></div>
      <div class="hp-track"><div class="hp-fill p2" id="eHp"></div></div>
      <div class="en-track"><div class="en-fill e2" id="eEn"></div></div>
    </div>
    <div class="hud-actions">
      <button type="button" class="hud-btn" id="muteBtn" aria-label="Alternar som">SOM</button>
      <button type="button" class="hud-btn" id="pauseBtn" aria-label="Pausar jogo">❚❚</button>
    </div>
  </div>
  <div class="fight-callout" id="fightCallout" aria-live="polite"></div>

  <div class="touch-controls fight-controls" aria-label="Controles táteis de luta">
    <div class="touch-left">
      <button type="button" class="tbtn" id="touchLeft" aria-label="Mover esquerda">◀</button>
      <button type="button" class="tbtn" id="touchRight" aria-label="Mover direita">▶</button>
      <button type="button" class="tbtn tbtn-guard" id="touchGuard" aria-label="Defender">DEF</button>
    </div>
    <div class="touch-right fight-moves">
      <button type="button" class="tbtn tbtn-move" id="touchPunch" aria-label="Soco">SOCO</button>
      <button type="button" class="tbtn tbtn-move" id="touchKick" aria-label="Chute">CHUTE</button>
      <button type="button" class="tbtn tbtn-move" id="touchSlap" aria-label="Tapa">TAPA</button>
      <button type="button" class="tbtn tbtn-action" id="touchAction" aria-label="Poder Especial">PODER</button>
    </div>
  </div>` : `<div class="hud">
    <span class="hud-pill">PONTOS: <strong id="hudScore">0</strong></span>
    <span class="hud-pill" id="hudStatus">${escapeHtml(brief.playerLabel)}: 3</span>
    <div class="hud-actions">
      <button type="button" class="hud-btn" id="muteBtn" aria-label="Alternar som">SOM</button>
      <button type="button" class="hud-btn" id="pauseBtn" aria-label="Pausar jogo">❚❚</button>
    </div>
  </div>

  <div class="touch-controls" aria-label="Controles táteis">
    <div class="touch-left">
      <button type="button" class="tbtn" id="touchLeft" aria-label="Mover esquerda">◀</button>
      <button type="button" class="tbtn" id="touchRight" aria-label="Mover direita">▶</button>
    </div>
    <div class="touch-right">
      <button type="button" class="tbtn tbtn-action" id="touchAction" aria-label="Pular ou Turbo">${isPixel ? 'PULAR' : 'TURBO'}</button>
    </div>
  </div>`}

  <div class="overlay" id="overlay">
    <div class="overlay-card">
      <h1 id="overlayTitle">${escapeHtml(brief.title)}</h1>
      <p id="overlayDesc">${escapeHtml(brief.instructions)}</p>
      <button type="button" class="btn-main" id="startBtn">INICIAR</button>
    </div>
  </div>

  ${is3D ? '<script src="https://unpkg.com/three@0.160.0/build/three.min.js"></script>\n  ' : ''}<script type="module" src="./src/main.js"></script>
</body>
</html>
`;

  const gameCss = `* { box-sizing: border-box; margin: 0; padding: 0; user-select: none; -webkit-user-select: none; }
html, body {
  width: 100%; height: 100%; overflow: hidden;
  background: #07070c; color: #f3f2f4;
  font-family: system-ui, -apple-system, sans-serif;
  touch-action: manipulation;
}
canvas {
  display: block; width: 100%; height: 100%;
  touch-action: none;
  ${isPixel ? 'image-rendering: pixelated; image-rendering: crisp-edges;' : ''}
}
.hud {
  position: fixed; top: 10px; left: 10px; right: 10px; z-index: 15;
  display: flex; justify-content: space-between; align-items: center; gap: 8px;
  pointer-events: none; font-size: 12px; font-weight: 700;
}
.hud-actions { display: flex; gap: 6px; pointer-events: auto; }
.hud-pill {
  background: rgba(12, 12, 20, 0.86);
  border: 1px solid rgba(255, 255, 255, 0.14);
  padding: 6px 11px; border-radius: 10px;
}
.hud-btn {
  min-width: 44px; min-height: 38px; padding: 0 10px; border-radius: 10px;
  background: rgba(20, 20, 30, 0.9); border: 1px solid rgba(255, 255, 255, 0.18);
  color: #fff; font-size: 11px; font-weight: 700; cursor: pointer;
}
.touch-controls {
  position: fixed; bottom: 12px; left: 12px; right: 12px; z-index: 15;
  display: flex; justify-content: space-between; align-items: center;
  pointer-events: none;
}
.touch-left, .touch-right { display: flex; gap: 10px; pointer-events: auto; }
.tbtn {
  min-width: 50px; min-height: 46px; padding: 0 14px; border-radius: 12px;
  background: rgba(20, 20, 32, 0.82); border: 1px solid rgba(255, 255, 255, 0.22);
  color: #fff; font-size: 14px; font-weight: 800; cursor: pointer; touch-action: none;
}
.tbtn-action { background: rgba(200, 50, 73, 0.85); border-color: rgba(255, 255, 255, 0.28); font-size: 11px; }
.tbtn-guard { background: rgba(30, 41, 59, 0.88); font-size: 11px; padding: 0 10px; }
.tbtn-move { background: rgba(18, 22, 36, 0.88); font-size: 10px; padding: 0 10px; min-width: 50px; }
.tbtn:active { transform: scale(0.95); }
.fight-hud {
  position: fixed; top: 8px; left: 8px; right: 8px; z-index: 15;
  display: grid; grid-template-columns: minmax(0,1fr) auto minmax(0,1fr) auto; gap: 8px; align-items: center;
  pointer-events: none; font-size: 11px; font-weight: 800;
}
.fighter-col { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.fighter-meta { display: flex; justify-content: space-between; font-size: 10px; letter-spacing: .04em; color: #f1f5f9; }
.hp-track { height: 11px; border-radius: 6px; background: rgba(15,23,42,.88); border: 1px solid rgba(255,255,255,.18); overflow: hidden; }
.hp-fill { height: 100%; width: 100%; transition: width 120ms ease; }
.hp-fill.p1 { background: linear-gradient(90deg, #38bdf8, #22d3ee); }
.hp-fill.p2 { background: linear-gradient(90deg, #f43f5e, #fb7185); margin-left: auto; }
.en-track { height: 5px; border-radius: 4px; background: rgba(15,23,42,.85); overflow: hidden; }
.en-fill { height: 100%; width: 35%; background: linear-gradient(90deg, #f59e0b, #fde047); transition: width 120ms ease; }
.en-fill.e2 { margin-left: auto; }
.round-core { text-align: center; background: rgba(10,12,20,.9); border: 1px solid rgba(255,255,255,.16); border-radius: 10px; padding: 4px 9px; }
.round-timer { font-size: 16px; line-height: 1.1; color: #fde047; font-variant-numeric: tabular-nums; }
.round-score { font-size: 9px; color: #94a3b8; }
.fight-callout {
  position: fixed; top: 34%; left: 50%; transform: translate(-50%,-50%); z-index: 16;
  font-size: clamp(22px, 6vw, 40px); font-weight: 900; letter-spacing: .06em; color: #fde047;
  text-shadow: 0 4px 20px rgba(0,0,0,.85); pointer-events: none; text-align: center;
}
.fight-controls { flex-wrap: wrap; gap: 6px; }
.fight-moves { display: grid; grid-template-columns: repeat(2, auto); gap: 6px; }
@media (min-width: 640px) { .fight-moves { display: flex; } }
.overlay {
  position: fixed; inset: 0; z-index: 25;
  display: flex; align-items: center; justify-content: center;
  background: rgba(6, 6, 11, 0.84); padding: 14px; overflow-y: auto;
}
.overlay-card {
  width: 100%; max-width: 310px; background: #12121c;
  border: 1px solid rgba(200, 50, 73, 0.45);
  border-radius: 16px; padding: 16px; text-align: center;
}
.overlay-card h1 { font-size: 18px; color: ${brief.accentHex}; margin-bottom: 6px; }
.overlay-card p { font-size: 12px; line-height: 1.45; color: #cbd5e1; margin-bottom: 12px; }
.btn-main {
  min-height: 44px; padding: 0 22px; border-radius: 10px; border: 0;
  background: #c83249; color: #fff; font-weight: 800; font-size: 13px; cursor: pointer;
}
`;

  const configJs = `export const GAME_CONFIG = ${JSON.stringify(
    {
      title: brief.title,
      engineMode: brief.engineMode,
      genre: brief.genre,
      accentHex: brief.accentHex,
      secondaryHex: brief.secondaryHex,
      maxDpr: 1.35,
      initialLives: 3,
      spawnShieldSeconds: 2.8,
    },
    null,
    2
  )};
`;

  const audioJs = `let audioCtx = null;

export function playTone(freq = 520, duration = 0.08, type = 'triangle') {
  if (window.gameMuted) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx = audioCtx || new Ctx();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.07, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch {
    // WebAudio blocked or unsupported
  }
}
`;

  const inputJs = `export function createInputController(canvas, callbacks) {
  const keys = Object.create(null);
  let pointerXNorm = null;
  let pointerActive = false;

  const setKey = (k, isDown) => {
    keys[k] = isDown;
    if (isDown && (k === 'p' || k === 'P' || k === 'Escape')) {
      callbacks.onTogglePause();
    }
    if (isDown && (k === ' ' || k === 'u' || k === 'U' || k === 'ArrowUp' || k === 'w' || k === 'W')) {
      callbacks.onAction?.('special');
    }
    if (isDown && (k === 'j' || k === 'J' || k === 'z' || k === 'Z')) callbacks.onAttack?.('punch');
    if (isDown && (k === 'k' || k === 'K' || k === 'x' || k === 'X')) callbacks.onAttack?.('kick');
    if (isDown && (k === 'l' || k === 'L' || k === 'c' || k === 'C')) callbacks.onAttack?.('slap');
  };

  window.addEventListener('keydown', (e) => setKey(e.key, true));
  window.addEventListener('keyup', (e) => setKey(e.key, false));

  const bindTouchHold = (id, keyName, onPress) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      keys[keyName] = true;
      onPress?.();
    });
    const release = () => { keys[keyName] = false; };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointerleave', release);
    el.addEventListener('pointercancel', release);
  };

  bindTouchHold('touchLeft', 'ArrowLeft');
  bindTouchHold('touchRight', 'ArrowRight');
  bindTouchHold('touchGuard', 'Shift');
  bindTouchHold('touchPunch', 'j', () => callbacks.onAttack?.('punch'));
  bindTouchHold('touchKick', 'k', () => callbacks.onAttack?.('kick'));
  bindTouchHold('touchSlap', 'l', () => callbacks.onAttack?.('slap'));
  bindTouchHold('touchAction', ' ', () => callbacks.onAction?.('special'));

  canvas.addEventListener('pointerdown', (e) => {
    pointerActive = true;
    pointerXNorm = e.clientX / Math.max(1, window.innerWidth);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pointerActive || e.pointerType === 'touch' || e.buttons > 0) {
      pointerXNorm = e.clientX / Math.max(1, window.innerWidth);
    }
  });
  window.addEventListener('pointerup', () => { pointerActive = false; });

  return {
    keys,
    getPointerXNorm: () => (pointerActive ? pointerXNorm : null),
    resetPointer: () => { pointerXNorm = null; pointerActive = false; },
  };
}
`;

  const entitiesJs = `export function createStarfield(count = 48, width = 360, height = 400) {
  const stars = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      size: i % 3 === 0 ? 2 : 1.3,
      speed: 24 + (i % 5) * 16,
    });
  }
  return stars;
}

export function drawPixelSprite(ctx, pattern, x, y, pixelSize, palette) {
  for (let row = 0; row < pattern.length; row++) {
    const line = pattern[row];
    for (let col = 0; col < line.length; col++) {
      const ch = line[col];
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x + col * pixelSize), Math.round(y + row * pixelSize), pixelSize, pixelSize);
    }
  }
}
`;

  const sceneJs = isFighting
    ? `import { GAME_CONFIG } from '../game/config.js';
import { playTone } from '../systems/audio.js';

const MOVES = {
  punch: { label: 'SOCO!', dmg: 10, range: 2.15, dur: 0.24, enGain: 14, color: 0x38bdf8, freq: 520 },
  kick: { label: 'CHUTE!', dmg: 14, range: 2.55, dur: 0.32, enGain: 18, color: 0xf59e0b, freq: 410 },
  slap: { label: 'TAPA!', dmg: 8, range: 1.95, dur: 0.2, enGain: 12, color: 0xa855f7, freq: 680 },
  special: { label: 'PODER!', dmg: 24, range: 6.2, dur: 0.44, enCost: 35, color: 0x22d3ee, freq: 840 },
};

export function createGameScene(canvas, ui, input) {
  let renderer = null, scene = null, camera = null, ctx2d = null, useFallback2d = false;
  let pMesh = null, eMesh = null, projMeshes = [];
  let W = 360, H = 400;

  let score = 0, timer = 99, hitstop = 0, shake = 0, calloutTimer = 0;
  let pWins = 0, eWins = 0, roundOverTimer = 0;
  let projectiles = [], sparks = [];
  let p = { x: -2.2, hp: 100, en: 35, state: 'idle', move: null, moveT: 0, cd: 0, guard: false, flash: 0 };
  let e = { x: 2.2, hp: 100, en: 20, state: 'idle', move: null, moveT: 0, cd: 0.6, guard: false, flash: 0, aiT: 0.5 };

  const pHpEl = document.getElementById('pHp');
  const eHpEl = document.getElementById('eHp');
  const pEnEl = document.getElementById('pEn');
  const eEnEl = document.getElementById('eEn');
  const pRoundsEl = document.getElementById('pRounds');
  const eRoundsEl = document.getElementById('eRounds');
  const calloutEl = document.getElementById('fightCallout');

  function callout(txt, dur = 0.75) {
    if (!calloutEl) return;
    calloutEl.textContent = txt;
    calloutTimer = dur;
  }

  function syncHud() {
    if (pHpEl) pHpEl.style.width = Math.max(0, p.hp) + '%';
    if (eHpEl) eHpEl.style.width = Math.max(0, e.hp) + '%';
    if (pEnEl) pEnEl.style.width = Math.max(0, Math.min(100, p.en)) + '%';
    if (eEnEl) eEnEl.style.width = Math.max(0, Math.min(100, e.en)) + '%';
    if (pRoundsEl) pRoundsEl.textContent = '●'.repeat(Math.max(0, 2 - eWins)) + '○'.repeat(Math.min(2, eWins));
    if (eRoundsEl) eRoundsEl.textContent = '●'.repeat(Math.max(0, 2 - pWins)) + '○'.repeat(Math.min(2, pWins));
    ui.setStatus(String(Math.max(0, Math.ceil(timer))));
    ui.setScore(score);
  }

  function buildFighter(THREE, bodyHex, accentHex) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.35, metalness: 0.25 });
    const accMat = new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.35 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.35, 0.56), bodyMat);
    torso.position.y = 1.65; g.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), bodyMat);
    head.position.y = 2.65; g.add(head);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.3), accMat);
    visor.position.set(0.18, 2.68, 0); g.add(visor);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.88, 0.32), accMat);
    armR.position.set(0.58, 1.75, 0.22); g.add(armR);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.88, 0.32), bodyMat);
    armL.position.set(0.58, 1.75, -0.22); g.add(armL);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.96, 0.36), bodyMat);
    legR.position.set(0.18, 0.52, 0.2); g.add(legR);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.96, 0.36), bodyMat);
    legL.position.set(-0.18, 0.52, -0.2); g.add(legL);
    g.userData = { torso, head, armR, armL, legR, legL, bodyMat, accMat };
    return g;
  }

  if (GAME_CONFIG.engineMode === '3d') {
    try {
      if (typeof window.THREE !== 'undefined') {
        const THREE = window.THREE;
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, GAME_CONFIG.maxDpr));
        scene = new THREE.Scene();
        scene.background = new THREE.Color('#090b14');
        scene.fog = new THREE.Fog('#090b14', 18, 46);
        camera = new THREE.PerspectiveCamera(46, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 80);
        camera.position.set(0, 3.2, 8.8);
        camera.lookAt(0, 1.5, 0);

        scene.add(new THREE.HemisphereLight(0xcce7ff, 0x1a1026, 1.05));
        const key = new THREE.DirectionalLight(0xffffff, 1.35);
        key.position.set(5, 10, 8); scene.add(key);
        const rim = new THREE.DirectionalLight(0xe05267, 0.95);
        rim.position.set(-6, 5, -6); scene.add(rim);

        const floor = new THREE.Mesh(
          new THREE.CylinderGeometry(7.2, 7.6, 0.35, 36),
          new THREE.MeshStandardMaterial({ color: 0x14192a, roughness: 0.45, metalness: 0.3 })
        );
        floor.position.y = -0.18; scene.add(floor);
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(5.6, 6.0, 48),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; scene.add(ring);

        const outerRing = new THREE.Mesh(
          new THREE.RingGeometry(6.8, 7.05, 48),
          new THREE.MeshBasicMaterial({ color: 0xe05267, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
        );
        outerRing.rotation.x = -Math.PI / 2; outerRing.position.y = 0.01; scene.add(outerRing);

        const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1b233d, roughness: 0.5, metalness: 0.4 });
        const beaconMatP = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        const beaconMatE = new THREE.MeshBasicMaterial({ color: 0xfb7185 });
        [-6.6, -3.4, 3.4, 6.6].forEach((px, idx) => {
          const pH = idx === 1 || idx === 2 ? 7.2 : 5.4;
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, pH, 0.65), pillarMat);
          col.position.set(px, pH / 2 - 0.1, -6.2);
          scene.add(col);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.75), px < 0 ? beaconMatP : beaconMatE);
          cap.position.set(px, pH - 0.1, -6.2);
          scene.add(cap);
        });

        pMesh = buildFighter(THREE, 0x0ea5e9, 0x38bdf8);
        eMesh = buildFighter(THREE, 0xbe123c, 0xfb7185);
        eMesh.rotation.y = Math.PI;
        scene.add(pMesh); scene.add(eMesh);
      } else {
        useFallback2d = true;
      }
    } catch {
      renderer = null;
      useFallback2d = true;
    }
  } else {
    useFallback2d = true;
  }

  if (useFallback2d) ctx2d = canvas.getContext('2d');

  function resize() {
    W = window.innerWidth || 360;
    H = Math.max(200, window.innerHeight || 400);
    const aspect = W / H;
    if (renderer && camera) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, GAME_CONFIG.maxDpr));
      renderer.setSize(W, H, false);
      camera.aspect = aspect;
      // Pull camera back on portrait mobile so both fighters stay comfortably framed inside the viewport
      const zDist = aspect < 1 ? Math.min(26, 9.6 / Math.max(0.42, aspect)) : 9.4;
      const midX = (p.x + e.x) * 0.5;
      camera.position.set(midX * 0.45, aspect < 1 ? 3.9 : 3.2, zDist);
      camera.lookAt(midX * 0.35, 1.5, 0);
      camera.updateProjectionMatrix();
    } else if (ctx2d) {
      const dpr = Math.min(window.devicePixelRatio || 1, GAME_CONFIG.maxDpr);
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function resetRound() {
    timer = 99; roundOverTimer = 0; hitstop = 0; shake = 0;
    p = { x: -2.2, hp: 100, en: Math.max(35, p.en), state: 'idle', move: null, moveT: 0, cd: 0, guard: false, flash: 0 };
    e = { x: 2.2, hp: 100, en: 20, state: 'idle', move: null, moveT: 0, cd: 0.7, guard: false, flash: 0, aiT: 0.55 };
    if (scene) { for (const m of projMeshes) scene.remove(m); }
    projMeshes = []; projectiles = []; sparks = [];
    callout('LUTE!', 0.85);
    syncHud();
  }

  function start() {
    score = 0; pWins = 0; eWins = 0;
    p.en = 35;
    resetRound();
    ui.setState('playing');
    playTone(540, 0.12);
  }

  function performMove(attacker, defender, isPlayer, kind) {
    const spec = MOVES[kind] || MOVES.punch;
    if (attacker.cd > 0 || attacker.moveT > 0 || roundOverTimer > 0) return;
    if (kind === 'special' && attacker.en < (spec.enCost || 35)) {
      if (isPlayer) callout('SEM ENERGIA!', 0.5);
      return;
    }
    if (kind === 'special') attacker.en -= spec.enCost || 35;
    attacker.move = kind;
    attacker.moveT = spec.dur;
    attacker.cd = spec.dur + 0.12;
    playTone(spec.freq, 0.08, kind === 'special' ? 'sawtooth' : 'triangle');

    if (kind === 'special') {
      const dir = isPlayer ? 1 : -1;
      const proj = { x: attacker.x + dir * 0.9, dir, owner: isPlayer ? 'p' : 'e', dmg: spec.dmg, life: 1.4 };
      projectiles.push(proj);
      if (scene && window.THREE) {
        const mesh = new window.THREE.Mesh(
          new window.THREE.SphereGeometry(0.45, 14, 12),
          new window.THREE.MeshBasicMaterial({ color: isPlayer ? 0x22d3ee : 0xfb7185 })
        );
        mesh.position.set(proj.x, 1.7, 0);
        scene.add(mesh);
        projMeshes.push(mesh);
        proj.mesh = mesh;
      }
      if (isPlayer) callout(spec.label, 0.55);
      return;
    }

    if (Math.abs(defender.x - attacker.x) <= spec.range) {
      const blocked = defender.guard;
      const dmg = blocked ? Math.round(spec.dmg * 0.28) : spec.dmg;
      defender.hp = Math.max(0, defender.hp - dmg);
      defender.flash = 0.18;
      defender.x += (isPlayer ? 0.55 : -0.55) * (blocked ? 0.45 : 1);
      defender.x = Math.max(-4.6, Math.min(4.6, defender.x));
      attacker.en = Math.min(100, attacker.en + (spec.enGain || 10));
      hitstop = blocked ? 0.025 : 0.06;
      shake = blocked ? 0.1 : 0.28;
      if (isPlayer) {
        score += blocked ? 20 : dmg * 12;
        callout(blocked ? 'BLOQUEIO!' : spec.label, 0.5);
      }
      for (let i = 0; i < 8; i++) {
        sparks.push({ x: (attacker.x + defender.x) / 2, y: 1.8, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.2) * 5, life: 0.3 });
      }
      syncHud();
    }
  }

  function triggerAttack(kind) {
    if (window.gameState !== 'playing') return;
    performMove(p, e, true, kind || 'punch');
  }

  function triggerAction(kind) {
    if (window.gameState !== 'playing') return;
    performMove(p, e, true, kind === 'special' ? 'special' : 'punch');
  }

  function checkRoundEnd() {
    if (roundOverTimer > 0) return;
    if (p.hp <= 0 || e.hp <= 0 || timer <= 0) {
      const playerWon = p.hp >= e.hp;
      if (playerWon) { pWins++; score += 300; callout('K.O.! VOCÊ VENCEU', 1.4); }
      else { eWins++; callout('K.O.! RIVAL VENCEU', 1.4); }
      roundOverTimer = 1.6;
      syncHud();
      if (pWins >= 2 || eWins >= 2) {
        setTimeout(() => {
          if (window.gameState === 'playing') ui.showGameOver(score);
        }, 1250);
      }
    }
  }

  function step(dt) {
    if (calloutTimer > 0) {
      calloutTimer -= dt;
      if (calloutTimer <= 0 && calloutEl) calloutEl.textContent = '';
    }
    if (hitstop > 0) { hitstop -= dt; dt *= 0.15; }
    shake = Math.max(0, shake - dt * 1.4);

    if (window.gameState === 'playing') {
      if (roundOverTimer > 0) {
        roundOverTimer -= dt;
        if (roundOverTimer <= 0 && pWins < 2 && eWins < 2) resetRound();
      } else {
        timer = Math.max(0, timer - dt);
        p.cd = Math.max(0, p.cd - dt); e.cd = Math.max(0, e.cd - dt);
        p.moveT = Math.max(0, p.moveT - dt); e.moveT = Math.max(0, e.moveT - dt);
        p.flash = Math.max(0, p.flash - dt); e.flash = Math.max(0, e.flash - dt);
        p.en = Math.min(100, p.en + dt * 5); e.en = Math.min(100, e.en + dt * 4);
        p.guard = Boolean(input.keys.Shift || input.keys.s || input.keys.S);

        if (!p.guard && p.moveT <= 0) {
          if (input.keys.ArrowLeft || input.keys.a || input.keys.A) p.x -= 4.2 * dt;
          if (input.keys.ArrowRight || input.keys.d || input.keys.D) p.x += 4.2 * dt;
        }
        p.x = Math.max(-4.6, Math.min(e.x - 1.15, p.x));

        // Rival AI
        e.aiT -= dt;
        const dist = Math.abs(e.x - p.x);
        if (dist > 2.15 && e.moveT <= 0) { e.x -= 2.9 * dt; e.guard = false; }
        else if (e.aiT <= 0) {
          e.aiT = 0.45 + Math.random() * 0.45;
          const r = Math.random();
          if (e.en >= 35 && r < 0.22) performMove(e, p, false, 'special');
          else if (r < 0.5) performMove(e, p, false, 'kick');
          else if (r < 0.78) performMove(e, p, false, 'punch');
          else if (r < 0.9) performMove(e, p, false, 'slap');
          else e.guard = true;
        }
        e.x = Math.min(4.6, Math.max(p.x + 1.15, e.x));

        for (let i = projectiles.length - 1; i >= 0; i--) {
          const pr = projectiles[i];
          pr.x += pr.dir * 8.5 * dt; pr.life -= dt;
          if (pr.mesh) pr.mesh.position.x = pr.x;
          const target = pr.owner === 'p' ? e : p;
          if (Math.abs(pr.x - target.x) < 0.85) {
            const dmg = target.guard ? Math.round(pr.dmg * 0.35) : pr.dmg;
            target.hp = Math.max(0, target.hp - dmg);
            target.flash = 0.22; shake = 0.35; hitstop = 0.06;
            if (pr.owner === 'p') score += dmg * 15;
            if (pr.mesh && scene) scene.remove(pr.mesh);
            projectiles.splice(i, 1); syncHud(); continue;
          }
          if (pr.life <= 0 || Math.abs(pr.x) > 7.2) {
            if (pr.mesh && scene) scene.remove(pr.mesh);
            projectiles.splice(i, 1);
          }
        }
        for (let i = sparks.length - 1; i >= 0; i--) {
          const sp = sparks[i]; sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.life -= dt;
          if (sp.life <= 0) sparks.splice(i, 1);
        }
        syncHud();
        checkRoundEnd();
      }
    }

    if (renderer && scene && camera && pMesh && eMesh) {
      pMesh.position.x = p.x; eMesh.position.x = e.x;
      const pPunch = p.moveT > 0 ? 1.1 : 0;
      const ePunch = e.moveT > 0 ? 1.1 : 0;
      pMesh.userData.armR.rotation.z = pPunch;
      eMesh.userData.armR.rotation.z = ePunch;
      pMesh.userData.legR.rotation.z = p.move === 'kick' && p.moveT > 0 ? 1.25 : 0;
      eMesh.userData.legR.rotation.z = e.move === 'kick' && e.moveT > 0 ? 1.25 : 0;
      pMesh.userData.bodyMat.emissive.setHex(p.flash > 0 ? 0x7dd3fc : p.guard ? 0x0ea5e9 : 0x000000);
      pMesh.userData.bodyMat.emissiveIntensity = p.flash > 0 ? 0.42 : p.guard ? 0.35 : 0;
      eMesh.userData.bodyMat.emissive.setHex(e.flash > 0 ? 0xfda4af : e.guard ? 0xf43f5e : 0x000000);
      eMesh.userData.bodyMat.emissiveIntensity = e.flash > 0 ? 0.42 : e.guard ? 0.35 : 0;
      const sx = (Math.random() - 0.5) * shake * 0.32;
      const aspect = W / Math.max(1, H);
      const zDist = aspect < 1 ? Math.min(26, 9.6 / Math.max(0.42, aspect)) : 9.4;
      const midX = (p.x + e.x) * 0.5;
      camera.position.set(midX * 0.45 + sx, aspect < 1 ? 3.9 : 3.2, zDist);
      camera.lookAt(midX * 0.35, 1.5, 0);
      renderer.render(scene, camera);
      return;
    }

    if (ctx2d) {
      const grad = ctx2d.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#090d1a'); grad.addColorStop(0.75, '#151b30'); grad.addColorStop(1, '#090b12');
      ctx2d.fillStyle = grad; ctx2d.fillRect(0, 0, W, H);
      const gy = H * 0.72;
      ctx2d.fillStyle = '#1e293b'; ctx2d.fillRect(0, gy, W, H - gy);
      ctx2d.fillStyle = '#38bdf8'; ctx2d.fillRect(0, gy, W, 3);
      const sx = (Math.random() - 0.5) * shake * 14;
      const worldToX = (wx) => W / 2 + wx * (W / 12) + sx;
      const drawF = (f, col, dir) => {
        const fx = worldToX(f.x);
        ctx2d.fillStyle = f.flash > 0 ? '#ffffff' : col;
        ctx2d.fillRect(fx - 18, gy - 84, 36, 56);
        ctx2d.beginPath(); ctx2d.arc(fx, gy - 102, 16, 0, Math.PI * 2); ctx2d.fill();
        const reach = f.moveT > 0 ? (f.move === 'kick' ? 46 : 36) : 14;
        ctx2d.fillRect(dir > 0 ? fx + 8 : fx - 8 - reach, f.move === 'kick' ? gy - 44 : gy - 76, reach, 14);
        if (f.guard) {
          ctx2d.strokeStyle = '#fde047'; ctx2d.lineWidth = 3;
          ctx2d.strokeRect(fx - 26, gy - 122, 52, 122);
        }
      };
      drawF(p, '#38bdf8', 1); drawF(e, '#fb7185', -1);
      for (const pr of projectiles) {
        ctx2d.fillStyle = pr.owner === 'p' ? '#22d3ee' : '#fb7185';
        ctx2d.beginPath(); ctx2d.arc(worldToX(pr.x), gy - 68, 16, 0, Math.PI * 2); ctx2d.fill();
      }
      for (const sp of sparks) {
        ctx2d.fillStyle = '#fde047';
        ctx2d.fillRect(worldToX(sp.x), gy - sp.y * 32, 5, 5);
      }
    }
  }

  resize();
  return { resize, start, step, triggerAction, triggerAttack, getScore: () => score };
}
`
    : is3D
    ? `import { GAME_CONFIG } from '../game/config.js';
import { playTone } from '../systems/audio.js';

export function createGameScene(canvas, ui, input) {
  let renderer = null;
  let scene = null;
  let camera = null;
  let ship = null;
  let ctx2d = null;
  let useFallback2d = false;

  let obstacles = [];
  let fallbackObs = [];
  let score = 0;
  let speed = 22;
  let targetX = 0;
  let fallbackPlayerX = 0.5;
  let invuln = GAME_CONFIG.spawnShieldSeconds;
  let boostTimer = 0;
  let spawnTimer = 0;

  try {
    if (typeof window.THREE !== 'undefined') {
      const THREE = window.THREE;
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, GAME_CONFIG.maxDpr));
      scene = new THREE.Scene();
      scene.fog = new THREE.Fog('#07070c', 12, 60);
      camera = new THREE.PerspectiveCamera(65, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 100);
      camera.position.set(0, 3.2, 6.5);
      camera.lookAt(0, 0.6, -8);
      scene.add(new THREE.AmbientLight(0xffffff, 0.72));
      const dl = new THREE.DirectionalLight(0xff4d6d, 1.45);
      dl.position.set(3, 8, 5);
      scene.add(dl);
      scene.add(new THREE.GridHelper(120, 48, 0xe05267, 0x26263a));
      ship = new THREE.Mesh(
        new THREE.ConeGeometry(0.65, 1.8, 6),
        new THREE.MeshStandardMaterial({ color: 0xe05267, emissive: 0x450b16 })
      );
      ship.rotation.x = -Math.PI / 2;
      ship.position.set(0, 0.7, 1.5);
      scene.add(ship);
    } else {
      useFallback2d = true;
    }
  } catch {
    renderer = null;
    useFallback2d = true;
  }

  if (useFallback2d) {
    ctx2d = canvas.getContext('2d');
  }

  function clearEntities() {
    if (scene) {
      for (const o of obstacles) scene.remove(o.mesh);
    }
    obstacles = [];
    fallbackObs = [];
  }

  function resize() {
    const w = window.innerWidth || 360;
    const h = Math.max(1, window.innerHeight || 400);
    if (renderer && camera) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, GAME_CONFIG.maxDpr));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    } else if (ctx2d) {
      const dpr = Math.min(window.devicePixelRatio || 1, GAME_CONFIG.maxDpr);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function start() {
    clearEntities();
    score = 0;
    speed = 22;
    targetX = 0;
    fallbackPlayerX = 0.5;
    invuln = GAME_CONFIG.spawnShieldSeconds;
    boostTimer = 0;
    ui.setScore(0);
    ui.setState('playing');
    playTone(540, 0.12);
  }

  function triggerAction() {
    if (window.gameState !== 'playing' || boostTimer > 0) return;
    boostTimer = 1.2;
    playTone(760, 0.08);
  }

  function step(dt) {
    const px = input.getPointerXNorm();
    const activeSpeed = boostTimer > 0 ? speed * 1.35 : speed;
    if (boostTimer > 0) boostTimer = Math.max(0, boostTimer - dt);

    if (useFallback2d && ctx2d) {
      const w = window.innerWidth || 360;
      const h = window.innerHeight || 400;
      ctx2d.fillStyle = '#07070c';
      ctx2d.fillRect(0, 0, w, h);

      ctx2d.strokeStyle = 'rgba(224,82,103,0.18)';
      for (let i = 1; i <= 5; i++) {
        const y = (i / 6) * h;
        ctx2d.beginPath(); ctx2d.moveTo(0, y); ctx2d.lineTo(w, y); ctx2d.stroke();
      }

      if (window.gameState === 'playing') {
        if (input.keys.ArrowLeft || input.keys.a || input.keys.A) fallbackPlayerX = Math.max(0.08, fallbackPlayerX - 0.9 * dt);
        if (input.keys.ArrowRight || input.keys.d || input.keys.D) fallbackPlayerX = Math.min(0.92, fallbackPlayerX + 0.9 * dt);
        if (px !== null) fallbackPlayerX = Math.max(0.08, Math.min(0.92, px));

        invuln = Math.max(0, invuln - dt);
        score += dt * (boostTimer > 0 ? 28 : 16);
        ui.setScore(Math.floor(score));
        ui.setStatus(invuln > 0 ? 'ESCUDO ' + invuln.toFixed(1) + 's' : (boostTimer > 0 ? 'TURBO!' : 'MODO 3D-SAFE'));

        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnTimer = 0.52;
          fallbackObs.push({ x: 0.1 + Math.random() * 0.8, y: -0.05, orb: Math.random() < 0.3 });
        }
        for (let i = fallbackObs.length - 1; i >= 0; i--) {
          const o = fallbackObs[i];
          o.y += (0.52 + Math.min(0.4, score * 0.0004)) * dt;
          ctx2d.fillStyle = o.orb ? '#38bdf8' : '#c83249';
          ctx2d.beginPath(); ctx2d.arc(o.x * w, o.y * h, 13, 0, Math.PI * 2); ctx2d.fill();
          if (Math.hypot((o.x - fallbackPlayerX) * w, (o.y - 0.84) * h) < 26) {
            if (o.orb) { score += 50; playTone(760, 0.08); fallbackObs.splice(i, 1); continue; }
            if (invuln <= 0) {
              playTone(160, 0.25);
              ui.showGameOver(Math.floor(score));
            }
          }
          if (o.y > 1.1) fallbackObs.splice(i, 1);
        }
      }

      ctx2d.fillStyle = GAME_CONFIG.accentHex;
      ctx2d.beginPath();
      ctx2d.moveTo(fallbackPlayerX * w, 0.79 * h);
      ctx2d.lineTo(fallbackPlayerX * w - 14, 0.88 * h);
      ctx2d.lineTo(fallbackPlayerX * w + 14, 0.88 * h);
      ctx2d.closePath();
      ctx2d.fill();
      return;
    }

    if (!renderer || !scene || !camera || !ship) return;
    const THREE = window.THREE;
    if (window.gameState === 'playing') {
      if (input.keys.ArrowLeft || input.keys.a || input.keys.A) targetX -= 9.5 * dt;
      if (input.keys.ArrowRight || input.keys.d || input.keys.D) targetX += 9.5 * dt;
      if (px !== null) targetX = (px * 2 - 1) * 4.4;
      targetX = Math.max(-4.5, Math.min(4.5, targetX));
      ship.position.x += (targetX - ship.position.x) * Math.min(1, 10 * dt);
      ship.rotation.z = (ship.position.x - targetX) * 0.25;

      invuln = Math.max(0, invuln - dt);
      score += dt * (boostTimer > 0 ? 28 : 16);
      speed = Math.min(48, speed + dt * 0.65);
      ui.setScore(Math.floor(score));
      ui.setStatus(invuln > 0 ? 'ESCUDO ' + invuln.toFixed(1) + 's' : 'TURBO ' + Math.round(activeSpeed));

      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer = Math.max(0.28, 0.72 - speed * 0.008);
        const isOrb = Math.random() < 0.3;
        const mesh = new THREE.Mesh(
          isOrb ? new THREE.OctahedronGeometry(0.5) : new THREE.BoxGeometry(1.3, 1.3, 1.3),
          new THREE.MeshStandardMaterial({ color: isOrb ? 0x38bdf8 : 0xc83249, emissive: isOrb ? 0x0c4a6e : 0x3b0712 })
        );
        mesh.position.set(Math.random() * 8.6 - 4.3, 0.75, -52);
        scene.add(mesh);
        obstacles.push({ mesh, isOrb });
      }
      for (let i = obstacles.length - 1; i >= 0; i--) {
        const o = obstacles[i];
        o.mesh.position.z += activeSpeed * dt;
        const dx = Math.abs(o.mesh.position.x - ship.position.x);
        const dz = Math.abs(o.mesh.position.z - ship.position.z);
        if (dx < 0.95 && dz < 1.1) {
          if (o.isOrb) {
            score += 50; playTone(760, 0.09); scene.remove(o.mesh); obstacles.splice(i, 1); continue;
          }
          if (invuln <= 0) {
            playTone(160, 0.25);
            ui.showGameOver(Math.floor(score));
          }
        }
        if (o.mesh.position.z > 8) { scene.remove(o.mesh); obstacles.splice(i, 1); }
      }
    }
    renderer.render(scene, camera);
  }

  resize();
  return { resize, start, step, triggerAction, getScore: () => Math.floor(score) };
}
`
    : isPixel
      ? `import { GAME_CONFIG } from '../game/config.js';
import { playTone } from '../systems/audio.js';
import { drawPixelSprite } from '../entities/entities.js';

const HERO_SPRITE = [
  '  RRRR  ',
  ' RRRRRR ',
  ' RRWWWR ',
  ' RRRRRR ',
  '  BBBB  ',
  ' BBBBBB ',
  ' BB  BB ',
];
const CRYSTAL_SPRITE = [
  '  CC  ',
  ' CCCC ',
  'CCWWCC',
  ' CCCC ',
  '  CC  ',
];

export function createGameScene(canvas, ui, input) {
  const ctx = canvas.getContext('2d');
  let W = 360, H = 400;
  let score = 0, wave = 1, timer = 0;
  let player = { x: 60, y: 260, vy: 0, grounded: true, inv: 0 };
  let hazards = [], crystals = [];
  let spawnHazard = 1.1, spawnCrystal = 0.7;

  function groundY() { return Math.floor(H * 0.78); }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, GAME_CONFIG.maxDpr);
    W = window.innerWidth || 360;
    H = Math.max(200, window.innerHeight || 400);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (player.grounded) player.y = groundY() - 28;
  }

  function start() {
    score = 0; wave = 1; timer = 0;
    hazards = []; crystals = [];
    player = { x: Math.max(44, W * 0.18), y: groundY() - 28, vy: 0, grounded: true, inv: GAME_CONFIG.spawnShieldSeconds };
    ui.setScore(0);
    ui.setStatus('ONDA 1');
    ui.setState('playing');
    playTone(540, 0.1, 'square');
  }

  function triggerAction() {
    if (window.gameState !== 'playing') return;
    if (player.grounded) {
      player.vy = -490;
      player.grounded = false;
      playTone(680, 0.08, 'square');
    }
  }

  function step(dt) {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0b0e17';
    ctx.fillRect(0, 0, W, H);

    const gy = groundY();
    ctx.fillStyle = '#172033';
    ctx.fillRect(0, gy, W, H - gy);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, gy, W, 3);

    if (window.gameState === 'playing') {
      timer += dt;
      wave = 1 + Math.floor(timer / 15);
      const runSpeed = 190 + wave * 28;

      if (input.keys.ArrowLeft || input.keys.a || input.keys.A) player.x = Math.max(24, player.x - 240 * dt);
      if (input.keys.ArrowRight || input.keys.d || input.keys.D) player.x = Math.min(W - 48, player.x + 240 * dt);
      const px = input.getPointerXNorm();
      if (px !== null) player.x = Math.max(24, Math.min(W - 48, px * W - 16));

      player.vy += 1250 * dt;
      player.y += player.vy * dt;
      if (player.y >= gy - 28) {
        player.y = gy - 28;
        player.vy = 0;
        player.grounded = true;
      }
      player.inv = Math.max(0, player.inv - dt);

      spawnHazard -= dt;
      if (spawnHazard <= 0) {
        spawnHazard = Math.max(0.7, 1.65 - wave * 0.12);
        hazards.push({ x: W + 24, w: 22, h: 26 });
      }
      spawnCrystal -= dt;
      if (spawnCrystal <= 0) {
        spawnCrystal = 0.85;
        crystals.push({ x: W + 20, y: gy - 54 - Math.random() * 58 });
      }

      for (let i = crystals.length - 1; i >= 0; i--) {
        const cr = crystals[i];
        cr.x -= runSpeed * 0.85 * dt;
        drawPixelSprite(ctx, CRYSTAL_SPRITE, cr.x, cr.y, 4, { C: '#f59e0b', W: '#fef3c7' });
        if (Math.hypot(cr.x - player.x, cr.y - player.y) < 30) {
          score += 50;
          playTone(880, 0.06, 'square');
          crystals.splice(i, 1);
          continue;
        }
        if (cr.x < -30) crystals.splice(i, 1);
      }

      for (let i = hazards.length - 1; i >= 0; i--) {
        const hz = hazards[i];
        hz.x -= runSpeed * dt;
        ctx.fillStyle = '#e05267';
        ctx.fillRect(Math.round(hz.x), Math.round(gy - hz.h), hz.w, hz.h);
        if (player.inv <= 0 && Math.abs(hz.x - player.x) < 20 && player.y + 24 > gy - hz.h) {
          playTone(150, 0.24, 'square');
          ui.showGameOver(Math.floor(score));
        }
        if (hz.x < -40) hazards.splice(i, 1);
      }

      score += dt * 14;
      ui.setScore(Math.floor(score));
      ui.setStatus('ONDA ' + wave + (player.inv > 0 ? ' · ESCUDO' : ''));
    }

    if (player.inv <= 0 || Math.floor(performance.now() / 100) % 2 === 0) {
      drawPixelSprite(ctx, HERO_SPRITE, player.x, player.y, 4, { R: '#e05267', W: '#ffffff', B: '#38bdf8' });
    }
  }

  resize();
  return { resize, start, step, triggerAction, getScore: () => Math.floor(score) };
}
`
      : brief.genre === 'topdown-rpg'
        ? `import { GAME_CONFIG } from '../game/config.js';
import { playTone } from '../systems/audio.js';

export function createGameScene(canvas, ui, input) {
  const ctx = canvas.getContext('2d');
  let W = 360, H = 400;
  let score = 0, hp = 5, wave = 1;
  let hero = { x: 180, y: 200, dirX: 1, dirY: 0, attackCd: 0, inv: 0 };
  let slimes = [], gems = [], slashArc = 0, spawnTimer = 0.8;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, GAME_CONFIG.maxDpr);
    W = window.innerWidth || 360;
    H = Math.max(200, window.innerHeight || 400);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function start() {
    score = 0; hp = 5; wave = 1; slimes = []; gems = []; slashArc = 0;
    hero = { x: W / 2, y: H / 2, dirX: 1, dirY: 0, attackCd: 0, inv: GAME_CONFIG.spawnShieldSeconds };
    ui.setScore(0);
    ui.setStatus('HP: ' + hp + ' · ONDA 1');
    ui.setState('playing');
    playTone(500, 0.12);
  }

  function triggerAction() {
    if (window.gameState !== 'playing' || hero.attackCd > 0) return;
    hero.attackCd = 0.32;
    slashArc = 0.22;
    playTone(760, 0.08, 'sawtooth');
    for (let i = slimes.length - 1; i >= 0; i--) {
      const s = slimes[i];
      if (Math.hypot(s.x - hero.x, s.y - hero.y) < 64) {
        score += 40;
        ui.setScore(score);
        gems.push({ x: s.x, y: s.y });
        slimes.splice(i, 1);
      }
    }
  }

  function step(dt) {
    ctx.fillStyle = '#090910';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    for (let gx = 0; gx < W; gx += 32) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
    for (let gy = 0; gy < H; gy += 32) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

    if (window.gameState === 'playing') {
      const spd = 195;
      let vx = 0, vy = 0;
      if (input.keys.ArrowLeft || input.keys.a || input.keys.A) vx -= 1;
      if (input.keys.ArrowRight || input.keys.d || input.keys.D) vx += 1;
      if (input.keys.ArrowUp || input.keys.w || input.keys.W) vy -= 1;
      if (input.keys.ArrowDown || input.keys.s || input.keys.S) vy += 1;
      const px = input.getPointerXNorm();
      if (px !== null) vx = Math.sign(px * W - hero.x);
      if (vx || vy) {
        const len = Math.hypot(vx, vy) || 1;
        hero.dirX = vx / len; hero.dirY = vy / len;
        hero.x = Math.max(24, Math.min(W - 24, hero.x + hero.dirX * spd * dt));
        hero.y = Math.max(54, Math.min(H - 54, hero.y + hero.dirY * spd * dt));
      }
      hero.attackCd = Math.max(0, hero.attackCd - dt);
      hero.inv = Math.max(0, hero.inv - dt);
      slashArc = Math.max(0, slashArc - dt);

      wave = 1 + Math.floor(score / 200);
      spawnTimer -= dt;
      if (spawnTimer <= 0 && slimes.length < 10) {
        spawnTimer = Math.max(0.55, 1.4 - wave * 0.12);
        const edge = Math.random() < 0.5;
        slimes.push({
          x: edge ? (Math.random() < 0.5 ? 10 : W - 10) : Math.random() * W,
          y: edge ? 60 + Math.random() * (H - 120) : (Math.random() < 0.5 ? 54 : H - 40),
          spd: 62 + wave * 12,
        });
      }

      for (let i = gems.length - 1; i >= 0; i--) {
        const g = gems[i];
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(g.x - 5, g.y - 5, 10, 10);
        if (Math.hypot(g.x - hero.x, g.y - hero.y) < 26) {
          score += 25; ui.setScore(score); playTone(920, 0.06);
          gems.splice(i, 1);
        }
      }

      for (let i = slimes.length - 1; i >= 0; i--) {
        const s = slimes[i];
        const dx = hero.x - s.x, dy = hero.y - s.y;
        const dist = Math.hypot(dx, dy) || 1;
        s.x += (dx / dist) * s.spd * dt;
        s.y += (dy / dist) * s.spd * dt;
        ctx.fillStyle = '#c83249';
        ctx.beginPath(); ctx.arc(s.x, s.y, 12, 0, Math.PI * 2); ctx.fill();
        if (hero.inv <= 0 && dist < 24) {
          hp--; hero.inv = 1.6; slimes.splice(i, 1);
          ui.setStatus('HP: ' + hp + ' · ONDA ' + wave);
          playTone(180, 0.2);
          if (hp <= 0) ui.showGameOver(score);
        }
      }

      if (slashArc > 0) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(hero.x, hero.y, 44, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = hero.inv > 0 && Math.floor(performance.now() / 100) % 2 === 0 ? '#94a3b8' : '#22c55e';
      ctx.beginPath(); ctx.arc(hero.x, hero.y, 14, 0, Math.PI * 2); ctx.fill();
      ui.setStatus('HP: ' + hp + ' · ONDA ' + wave);
    }
  }

  resize();
  return { resize, start, step, triggerAction, getScore: () => score };
}
`
        : brief.genre === 'puzzle-match'
          ? `import { GAME_CONFIG } from '../game/config.js';
import { playTone } from '../systems/audio.js';

export function createGameScene(canvas, ui, input) {
  const ctx = canvas.getContext('2d');
  const COLS = 6, ROWS = 6;
  const COLORS = ['#e05267', '#38bdf8', '#f59e0b', '#22c55e', '#a855f7'];
  let W = 360, H = 400, score = 0, combo = 1, timeLeft = 60, board = [];
  let cursor = { r: 2, c: 2 }, selected = null;

  function fillBoard() {
    board = Array.from({ length: ROWS }, () =>
      Array.from({ length: COLS }, () => Math.floor(Math.random() * COLORS.length))
    );
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, GAME_CONFIG.maxDpr);
    W = window.innerWidth || 360;
    H = Math.max(200, window.innerHeight || 400);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function start() {
    score = 0; combo = 1; timeLeft = 60; selected = null;
    fillBoard();
    ui.setScore(0);
    ui.setStatus('60s · COMBO x1');
    ui.setState('playing');
    playTone(580, 0.1);
  }

  function clearMatchedGroups() {
    const hits = new Set();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS - 1; c++) {
        if (board[r][c] === board[r][c + 1]) {
          hits.add(r + ',' + c); hits.add(r + ',' + (c + 1));
        }
      }
    }
    if (hits.size >= 2) {
      score += hits.size * 25 * combo;
      combo = Math.min(6, combo + 1);
      ui.setScore(score);
      playTone(740, 0.08);
      for (const key of hits) {
        const [r, c] = key.split(',').map(Number);
        board[r][c] = Math.floor(Math.random() * COLORS.length);
      }
      return true;
    }
    combo = 1;
    return false;
  }

  function triggerAction() {
    if (window.gameState !== 'playing') return;
    if (!selected) {
      selected = { ...cursor };
      playTone(460, 0.05);
      return;
    }
    const dr = Math.abs(selected.r - cursor.r), dc = Math.abs(selected.c - cursor.c);
    if (dr + dc <= 1) {
      const tmp = board[selected.r][selected.c];
      board[selected.r][selected.c] = board[cursor.r][cursor.c];
      board[cursor.r][cursor.c] = tmp;
      clearMatchedGroups();
    }
    selected = null;
  }

  let moveCooldown = 0;
  function step(dt) {
    ctx.fillStyle = '#090910';
    ctx.fillRect(0, 0, W, H);
    const cell = Math.min(Math.floor((W - 40) / COLS), Math.floor((H - 130) / ROWS), 54);
    const ox = (W - cell * COLS) / 2;
    const oy = Math.max(58, (H - cell * ROWS) / 2 - 12);

    if (window.gameState === 'playing') {
      timeLeft = Math.max(0, timeLeft - dt);
      if (timeLeft <= 0) { ui.showGameOver(score); return; }
      ui.setStatus(Math.ceil(timeLeft) + 's · COMBO x' + combo);

      moveCooldown = Math.max(0, moveCooldown - dt);
      if (moveCooldown <= 0) {
        if (input.keys.ArrowLeft || input.keys.a) { cursor.c = Math.max(0, cursor.c - 1); moveCooldown = 0.16; }
        else if (input.keys.ArrowRight || input.keys.d) { cursor.c = Math.min(COLS - 1, cursor.c + 1); moveCooldown = 0.16; }
        else if (input.keys.ArrowUp || input.keys.w) { cursor.r = Math.max(0, cursor.r - 1); moveCooldown = 0.16; }
        else if (input.keys.ArrowDown || input.keys.s) { cursor.r = Math.min(ROWS - 1, cursor.r + 1); moveCooldown = 0.16; }
      }
      const px = input.getPointerXNorm();
      if (px !== null) {
        cursor.c = Math.max(0, Math.min(COLS - 1, Math.floor((px * W - ox) / cell)));
      }
    }

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = ox + c * cell + 3, y = oy + r * cell + 3, s = cell - 6;
        ctx.fillStyle = COLORS[board[r]?.[c] ?? 0];
        ctx.fillRect(x, y, s, s);
        if (cursor.r === r && cursor.c === c) {
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
          ctx.strokeRect(x - 1, y - 1, s + 2, s + 2);
        }
        if (selected && selected.r === r && selected.c === c) {
          ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 3;
          ctx.strokeRect(x + 2, y + 2, s - 4, s - 4);
        }
      }
    }
  }

  resize();
  return { resize, start, step, triggerAction, getScore: () => score };
}
`
      : `import { GAME_CONFIG } from '../game/config.js';
import { playTone } from '../systems/audio.js';
import { createStarfield } from '../entities/entities.js';

export function createGameScene(canvas, ui, input) {
  const ctx = canvas.getContext('2d');
  let W = 360, H = 400;
  let score = 0, lives = GAME_CONFIG.initialLives;
  let player = { x: 180, y: 340, r: 14, inv: GAME_CONFIG.spawnShieldSeconds };
  let bullets = [], enemies = [], stars = createStarfield(48, W, H);
  let spawnTimer = 0, shootTimer = 0, turboTimer = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, GAME_CONFIG.maxDpr);
    W = window.innerWidth || 360;
    H = Math.max(200, window.innerHeight || 400);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (window.gameState === 'menu') { player.x = W / 2; player.y = H - 64; }
  }

  function start() {
    score = 0; lives = GAME_CONFIG.initialLives;
    bullets = []; enemies = []; turboTimer = 0;
    player = { x: W / 2, y: H - 64, r: 14, inv: GAME_CONFIG.spawnShieldSeconds };
    ui.setScore(0);
    ui.setStatus('VIDAS: ' + lives);
    ui.setState('playing');
    playTone(540, 0.12);
  }

  function triggerAction() {
    if (window.gameState !== 'playing' || turboTimer > 0) return;
    turboTimer = 1.6;
    playTone(820, 0.08);
  }

  function step(dt) {
    ctx.fillStyle = '#07070c';
    ctx.fillRect(0, 0, W, H);

    for (const s of stars) {
      s.y += s.speed * dt;
      if (s.y > H) { s.y = 0; s.x = Math.random() * W; }
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }

    if (window.gameState === 'playing') {
      const spd = 300;
      if (input.keys.ArrowLeft || input.keys.a || input.keys.A) player.x -= spd * dt;
      if (input.keys.ArrowRight || input.keys.d || input.keys.D) player.x += spd * dt;
      if (input.keys.ArrowUp || input.keys.w || input.keys.W) player.y -= spd * dt;
      if (input.keys.ArrowDown || input.keys.s || input.keys.S) player.y += spd * dt;
      const px = input.getPointerXNorm();
      if (px !== null) player.x += (px * W - player.x) * Math.min(1, 14 * dt);

      player.x = Math.max(22, Math.min(W - 22, player.x));
      player.y = Math.max(52, Math.min(H - 28, player.y));
      player.inv = Math.max(0, player.inv - dt);
      if (turboTimer > 0) turboTimer = Math.max(0, turboTimer - dt);

      shootTimer -= dt;
      if (shootTimer <= 0) {
        shootTimer = turboTimer > 0 ? 0.11 : 0.22;
        bullets.push({ x: player.x, y: player.y - 16, vy: -480 });
      }
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer = Math.max(0.3, 0.85 - score * 0.0005);
        enemies.push({ x: 24 + Math.random() * (W - 48), y: -20, r: 13, vy: 120 + Math.min(190, score * 0.18) });
      }

      ctx.fillStyle = GAME_CONFIG.secondaryHex;
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.y += b.vy * dt;
        ctx.fillRect(b.x - 2, b.y - 8, 4, 12);
        if (b.y < -20) bullets.splice(i, 1);
      }

      for (let i = enemies.length - 1; i >= 0; i--) {
        const en = enemies[i];
        en.y += en.vy * dt;
        ctx.fillStyle = '#c83249';
        ctx.beginPath(); ctx.arc(en.x, en.y, en.r, 0, Math.PI * 2); ctx.fill();

        let hit = false;
        for (let j = bullets.length - 1; j >= 0; j--) {
          const b = bullets[j];
          if (Math.hypot(en.x - b.x, en.y - b.y) < en.r + 6) {
            enemies.splice(i, 1); bullets.splice(j, 1); score += 25; ui.setScore(score); playTone(720, 0.06);
            hit = true; break;
          }
        }
        if (hit) continue;

        if (player.inv <= 0 && Math.hypot(en.x - player.x, en.y - player.y) < en.r + player.r - 3) {
          enemies.splice(i, 1);
          lives--;
          player.inv = 2.4;
          ui.setStatus('VIDAS: ' + lives);
          playTone(170, 0.2);
          if (lives <= 0) { ui.showGameOver(score); }
        } else if (en.y > H + 25) {
          enemies.splice(i, 1);
        }
      }

      if (player.inv <= 0 || Math.floor(performance.now() / 100) % 2 === 0) {
        ctx.fillStyle = GAME_CONFIG.accentHex;
        ctx.beginPath();
        ctx.moveTo(player.x, player.y - 16);
        ctx.lineTo(player.x - 13, player.y + 12);
        ctx.lineTo(player.x + 13, player.y + 12);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  resize();
  return { resize, start, step, triggerAction, getScore: () => score };
}
`;

  const mainJs = `import { GAME_CONFIG } from './game/config.js';
import { createInputController } from './systems/input.js';
import { createGameScene } from './scenes/GameScene.js';

const canvas = document.getElementById('gameCanvas');
const hudScore = document.getElementById('hudScore');
const hudStatus = document.getElementById('hudStatus');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlayTitle');
const overlayDesc = document.getElementById('overlayDesc');
const startBtn = document.getElementById('startBtn');
const pauseBtn = document.getElementById('pauseBtn');
const muteBtn = document.getElementById('muteBtn');

window.gameState = 'menu';
window.gameMuted = false;

const ui = {
  setScore(val) { if (hudScore) hudScore.textContent = String(val); },
  setStatus(text) { if (hudStatus) hudStatus.textContent = text; },
  setState(next) {
    window.gameState = next;
    document.body.dataset.state = next;
    if (overlay) overlay.style.display = next === 'playing' ? 'none' : 'flex';
  },
  showGameOver(finalScore) {
    window.gameState = 'gameover';
    document.body.dataset.state = 'gameover';
    if (overlayTitle) overlayTitle.textContent = 'FIM DE JOGO';
    if (overlayDesc) overlayDesc.textContent = 'Pontuação final: ' + finalScore;
    if (startBtn) startBtn.textContent = 'JOGAR NOVAMENTE';
    if (overlay) overlay.style.display = 'flex';
  },
};

function setPaused(paused) {
  if (window.gameState !== 'playing' && window.gameState !== 'paused') return;
  if (paused && window.gameState === 'playing') {
    ui.setState('paused');
    if (overlayTitle) overlayTitle.textContent = 'JOGO PAUSADO';
    if (overlayDesc) overlayDesc.textContent = 'Pontuação atual: ' + scene.getScore();
    if (startBtn) startBtn.textContent = 'CONTINUAR';
  } else if (!paused && window.gameState === 'paused') {
    ui.setState('playing');
  }
}

let scene = null;
const input = createInputController(canvas, {
  onTogglePause: () => setPaused(window.gameState === 'playing'),
  onAction: (kind) => scene?.triggerAction(kind),
  onAttack: (kind) => scene?.triggerAttack?.(kind),
});

scene = createGameScene(canvas, ui, input);

if (startBtn) {
  startBtn.addEventListener('click', () => {
    if (window.gameState === 'paused') setPaused(false);
    else scene.start();
  });
}
if (pauseBtn) {
  pauseBtn.addEventListener('click', () => setPaused(window.gameState !== 'paused'));
}
if (muteBtn) {
  muteBtn.addEventListener('click', () => {
    window.gameMuted = !window.gameMuted;
    muteBtn.textContent = window.gameMuted ? 'MUDO' : 'SOM';
  });
}

window.addEventListener('resize', () => scene.resize());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && window.gameState === 'playing') setPaused(true);
});
window.addEventListener('message', (e) => {
  const d = e && e.data;
  if (!d || d.source !== 'loid-arcade-pad') return;
  if (d.type === 'pause') setPaused(true);
  if (d.type === 'resume') setPaused(false);
  if (d.type === 'mute') { window.gameMuted = true; if (muteBtn) muteBtn.textContent = 'MUDO'; }
  if (d.type === 'unmute') { window.gameMuted = false; if (muteBtn) muteBtn.textContent = 'SOM'; }
});

let lastTs = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
  lastTs = now;
  scene.step(dt);
}
requestAnimationFrame(loop);
`;

  const manifestJson = JSON.stringify(
    {
      schemaVersion: 1,
      projectType: 'game',
      name: brief.title,
      engineMode: brief.engineMode,
      genre: brief.genre,
      framework: 'static',
      entrypoint: 'index.html',
      modularArchitecture: [
        'index.html',
        'assets/css/game.css',
        'src/main.js',
        'src/game/config.js',
        'src/scenes/GameScene.js',
        'src/systems/input.js',
        'src/systems/audio.js',
        'src/entities/entities.js',
      ],
    },
    null,
    2
  );

  return [
    { path: 'index.html', content: indexHtml, type: 'html' },
    { path: 'assets/css/game.css', content: gameCss, type: 'css' },
    { path: 'src/main.js', content: mainJs, type: 'js' },
    { path: 'src/game/config.js', content: configJs, type: 'js' },
    { path: 'src/scenes/GameScene.js', content: sceneJs, type: 'js' },
    { path: 'src/systems/input.js', content: inputJs, type: 'js' },
    { path: 'src/systems/audio.js', content: audioJs, type: 'js' },
    { path: 'src/entities/entities.js', content: entitiesJs, type: 'js' },
    { path: 'loid.project.json', content: manifestJson, type: 'json' },
  ];
}

export function validateModularGameFiles(files: ProjectFileEntry[]): {
  ok: boolean;
  checks: string[];
  issues: string[];
  runtimeBrowserQa: { status: 'not_run' | 'passed' | 'failed'; reason: string };
} {
  const checks: string[] = [];
  const issues: string[] = [];
  const joined = files.map((f) => f.content).join('\n');

  if (files.some((f) => f.path === 'index.html') && files.some((f) => f.path.startsWith('src/'))) {
    checks.push('Arquitetura modular com entrypoint + módulos em src/');
  } else {
    issues.push('Estrutura modular incompleta.');
  }
  if (/id=["']gameCanvas["']|<canvas\b/i.test(joined)) {
    checks.push('Canvas de renderização presente');
  } else {
    issues.push('Elemento <canvas> ausente.');
  }
  if (/requestAnimationFrame/i.test(joined)) {
    checks.push('Loop de renderização com requestAnimationFrame configurado');
  } else {
    issues.push('Loop requestAnimationFrame ausente.');
  }
  if (/setPaused|pauseBtn|visibilitychange/i.test(joined)) {
    checks.push('Pausa manual e pausa automática ao trocar aba configuradas');
  } else {
    issues.push('Controles de pausa ausentes.');
  }
  if (/restartGame|reset/i.test(joined)) {
    checks.push('Reinício completo e estado de fim de jogo presentes');
  } else {
    issues.push('Fluxo de reinício ausente.');
  }
  if (/touchLeft|touchRight|touchAction|pointerdown/i.test(joined)) {
    checks.push('Controles touch e desktop integrados');
  } else {
    issues.push('Controles táteis móveis ausentes.');
  }
  if (/addEventListener\(["']resize["']|ResizeObserver/i.test(joined)) {
    checks.push('Adaptação dinâmica de viewport/resize presente');
  }
  if (/AudioContext|mute|toggleMute/i.test(joined)) {
    checks.push('Sistema de áudio WebAudio com controle de mudo configurado');
  }
  if (/maxDpr\s*:\s*1\.\d+|Math\.min\([^)]*devicePixelRatio/i.test(joined)) {
    checks.push('DPR limitado para preservar FPS no mobile');
  }

  return {
    ok: issues.length === 0,
    checks,
    issues,
    runtimeBrowserQa: {
      status: 'not_run',
      reason:
        'Validação estrutural estática dos módulos concluída; execução de quadros em navegador real não executada automaticamente no pipeline estático.',
    },
  };
}

import type { ProjectFileEntry } from '../src/utils/projectSchema';

export type GameEngineMode = '2d' | '3d' | 'pixel-art';

export interface GameDesignBrief {
  title: string;
  engineMode: GameEngineMode;
  genre:
    | 'space-shooter'
    | 'racing-3d'
    | 'pixel-platformer'
    | 'topdown-rpg'
    | 'puzzle-match'
    | 'fighting-arena'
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
  const isFighting =
    /\bluta|lutar|socos?|soqu?eira|murros?|chutes?|combate|versus|vs\.?\b|arena\s*de\s*luta|fight(ing)?|punch|kick|street\s*fighter|mortal\s*kombat|golpes?\s*especiais|poder\s*especial/i.test(
      fullText
    );
  const is3D = /\b3d|three\.?js|webgl|corrida\s*3d\b/i.test(fullText);
  const isPixel = /\bpixel|pixel[-_\s]*art|retr[oô]|plataforma|crystal|cristal\b/i.test(fullText);
  const isRpg = /\brpg|masmorra|dungeon|espada|her[oó]i|top[-_\s]?down|aventura\b/i.test(fullText);
  const isPuzzle = /\bpuzzle|quebra[-_\s]?cabe[çc]a|gemas|match|l[oó]gica|blocos|tetris\b/i.test(fullText);

  if (isFighting) {
    return {
      title: is3D ? 'ARENA LUTA 3D LOID' : 'LOID FIGHT ARENA',
      engineMode: is3D ? '3d' : '2d',
      genre: 'fighting-arena',
      instructions:
        'Aproxime-se do oponente e use SOCO (rápido/fraco) e CHUTE (lento/forte) para reduzir a barra de vida dele. Encha a barra de PODER acertando golpes e solte o ataque especial para desequilibrar o combate.',
      accentHex: '#e05267',
      secondaryHex: '#38bdf8',
      playerLabel: 'HP',
    };
  }

  if (is3D) {
    return {
      title: 'NEON DRIFT 3D',
      engineMode: '3d',
      genre: 'racing-3d',
      instructions: 'Desvie das barreiras e colete orbes de turbo. Use setas/A-D, arraste ou botões touch.',
      accentHex: '#e05267',
      secondaryHex: '#38bdf8',
      playerLabel: 'TURBO',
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

  if (isPixel) {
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

  return {
    title: /\bnave|espac|star|asteroide\b/i.test(clean) ? 'STAR STRIKER ARCADE' : 'LOID ARCADE OVERDRIVE',
    engineMode: '2d',
    genre: /\bnave|espac|star|tiro|shooter\b/i.test(clean) ? 'space-shooter' : 'arcade-survival',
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
  const isFight = brief.genre === 'fighting-arena';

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

  <div class="hud">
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
      <button type="button" class="tbtn tbtn-action" id="touchAction" aria-label="${isFight ? 'Soco' : 'Pular ou Turbo'}">${isFight ? 'SOCO' : isPixel ? 'PULAR' : 'TURBO'}</button>
      ${
        isFight
          ? '<button type="button" class="tbtn tbtn-action" id="touchKick" aria-label="Chute">CHUTE</button>\n      <button type="button" class="tbtn tbtn-power" id="touchPower" aria-label="Poder especial">PODER</button>'
          : ''
      }
    </div>
  </div>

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
.tbtn-power { background: rgba(56, 189, 248, 0.85); border-color: rgba(255, 255, 255, 0.28); font-size: 10px; }
.tbtn:active { transform: scale(0.95); }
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
    if (isDown && (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W')) {
      callbacks.onAction?.();
    }
    if (isDown && (k === 's' || k === 'S')) {
      callbacks.onKick?.();
    }
    if (isDown && (k === 'q' || k === 'Q')) {
      callbacks.onPower?.();
    }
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
  bindTouchHold('touchAction', ' ', () => callbacks.onAction?.());
  bindTouchHold('touchKick', 's', () => callbacks.onKick?.());
  bindTouchHold('touchPower', 'q', () => callbacks.onPower?.());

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

  const fightingSceneJs = `import { GAME_CONFIG } from '../game/config.js';
import { playTone } from '../systems/audio.js';

export function createGameScene(canvas, ui, input) {
  const ctx = canvas.getContext('2d');
  let W = 360, H = 400;
  let score = 0, power = 0, gameOver = false;
  let p1 = { x: 90, hp: 100, cd: 0, hitFx: 0 };
  let p2 = { x: 270, hp: 100, cd: 0, hitFx: 0 };

  function groundY() { return Math.floor(H * 0.72); }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, GAME_CONFIG.maxDpr);
    W = window.innerWidth || 360;
    H = Math.max(200, window.innerHeight || 400);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function start() {
    score = 0; power = 0; gameOver = false;
    p1 = { x: W * 0.28, hp: 100, cd: 0, hitFx: 0 };
    p2 = { x: W * 0.72, hp: 100, cd: 0, hitFx: 0 };
    ui.setScore(0);
    ui.setStatus('VOCÊ 100% · PODER 0%');
    ui.setState('playing');
    playTone(460, 0.12, 'square');
  }

  function dist() { return Math.abs(p2.x - p1.x); }

  function land(dmg, kind) {
    if (dist() > 58) return false;
    p2.hp = Math.max(0, p2.hp - dmg);
    p2.hitFx = 0.18;
    power = Math.min(100, power + dmg * 0.65);
    score += dmg * 4;
    ui.setScore(Math.floor(score));
    playTone(kind === 'power' ? 220 : kind === 'kick' ? 320 : 560, kind === 'power' ? 0.22 : 0.08, 'square');
    if (p2.hp <= 0) endFight(true);
    return true;
  }

  function endFight(won) {
    gameOver = true;
    ui.setStatus(won ? 'VITÓRIA!' : 'DERROTA');
    ui.showGameOver(Math.floor(score));
  }

  function triggerAction() {
    if (window.gameState !== 'playing' || gameOver || p1.cd > 0) return;
    p1.cd = 0.22;
    land(7, 'punch');
  }

  function triggerKick() {
    if (window.gameState !== 'playing' || gameOver || p1.cd > 0) return;
    p1.cd = 0.46;
    land(13, 'kick');
  }

  function triggerPower() {
    if (window.gameState !== 'playing' || gameOver || power < 100 || p1.cd > 0) return;
    p1.cd = 0.7;
    power = 0;
    land(32, 'power');
  }

  function step(dt) {
    ctx.fillStyle = '#0b0710';
    ctx.fillRect(0, 0, W, H);
    const gy = groundY();
    ctx.fillStyle = '#1c1024';
    ctx.fillRect(0, gy, W, H - gy);
    ctx.fillStyle = '#e05267';
    ctx.fillRect(0, gy, W, 3);

    if (window.gameState === 'playing' && !gameOver) {
      const spd = 150;
      if (input.keys.ArrowLeft || input.keys.a || input.keys.A) p1.x = Math.max(30, p1.x - spd * dt);
      if (input.keys.ArrowRight || input.keys.d || input.keys.D) p1.x = Math.min(W - 30, p1.x + spd * dt);
      const px = input.getPointerXNorm();
      if (px !== null) p1.x = Math.max(30, Math.min(W - 30, px * W));

      p1.cd = Math.max(0, p1.cd - dt);
      p1.hitFx = Math.max(0, p1.hitFx - dt);
      p2.hitFx = Math.max(0, p2.hitFx - dt);
      p2.cd = (p2.cd ?? 0) - dt;

      const p2dir = p1.x >= p2.x ? 1 : -1;
      if (dist() > 62) {
        p2.x += p2dir * 58 * dt;
      } else if (p2.cd <= 0) {
        p2.cd = 1.05 + Math.random() * 0.9;
        p1.hp = Math.max(0, p1.hp - 9);
        p1.hitFx = 0.18;
        playTone(180, 0.12, 'square');
        if (p1.hp <= 0) endFight(false);
      }

      ui.setStatus('VOCÊ ' + Math.ceil(p1.hp) + '% · PODER ' + Math.floor(power) + '%');
    }

    const fighter = (f, color) => {
      ctx.fillStyle = f.hitFx > 0 ? '#ffffff' : color;
      ctx.fillRect(f.x - 14, gy - 58, 28, 58);
    };
    fighter(p1, '#38bdf8');
    fighter(p2, '#e05267');

    const bar = (x, pct, color) => {
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(x, 12, W / 2 - 24, 10);
      ctx.fillStyle = color;
      ctx.fillRect(x, 12, Math.max(0, (W / 2 - 24) * pct), 10);
    };
    bar(12, p1.hp / 100, '#38bdf8');
    bar(W / 2 + 12, p2.hp / 100, '#e05267');
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(12, 26, (W / 2 - 24) * (power / 100), 4);
  }

  resize();
  return { resize, start, step, triggerAction, triggerKick, triggerPower, getScore: () => Math.floor(score) };
}
`;

  const sceneJs = isFight
    ? fightingSceneJs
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
  onAction: () => scene?.triggerAction(),
  onKick: () => scene?.triggerKick?.(),
  onPower: () => scene?.triggerPower?.(),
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

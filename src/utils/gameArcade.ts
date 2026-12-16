import type { ProjectFileEntry } from './projectSchema';

export type GameDimensionTag = '3D' | 'Pixel Art' | '2D';

export function isPlayableGameArtifact(
  filename: string,
  language: string,
  code: string,
  projectFiles?: ProjectFileEntry[]
): boolean {
  const lowerName = (filename || '').toLowerCase();
  const lowerLang = (language || '').toLowerCase();
  const isHtml =
    lowerLang === 'html' ||
    lowerLang === 'htm' ||
    lowerName.endsWith('.html') ||
    lowerName.endsWith('.htm');

  if (!isHtml || !code || code.trim().length < 80) return false;

  const combinedContent = projectFiles?.length
    ? `${code}\n${projectFiles.map((f) => `${f.path}\n${f.content}`).join('\n')}`
    : code;

  const hasManifestGame = Boolean(
    projectFiles?.some(
      (f) => f.path === 'loid.project.json' && /"projectType"\s*:\s*"game"/i.test(f.content)
    )
  );
  if (hasManifestGame) return true;

  const hasGameName = /(?:game|jogo|arcade|rpg|space|pixel|runner|snake|tetris|chess|platform|loid_game)/i.test(
    lowerName
  );
  const hasInteractiveEngine =
    /<canvas[\s>]/i.test(combinedContent) ||
    /requestAnimationFrame\s*\(/i.test(combinedContent) ||
    /three(?:\.min)?\.js|THREE\./i.test(combinedContent) ||
    /getContext\s*\(\s*['"](?:2d|webgl|webgl2)['"]\s*\)/i.test(combinedContent);

  const hasGameLoopTerms =
    /\b(?:gameOver|gameLoop|player|score|lives|enemies|paddle|brick|asteroid|gameState)\b/i.test(combinedContent) &&
    /addEventListener\s*\(\s*['"](?:keydown|keyup|pointerdown)['"]/i.test(combinedContent);

  return hasInteractiveEngine || hasGameLoopTerms || (hasGameName && /<script[\s>]/i.test(code));
}

export function isWebsiteHtmlArtifact(
  filename: string,
  language: string,
  code: string,
  projectFiles?: ProjectFileEntry[]
): boolean {
  const lowerName = (filename || '').toLowerCase();
  const lowerLang = (language || '').toLowerCase();
  const isHtml =
    lowerLang === 'html' ||
    lowerLang === 'htm' ||
    lowerName.endsWith('.html') ||
    lowerName.endsWith('.htm');

  if (!isHtml || !code || code.trim().length < 120) return false;
  if (isPlayableGameArtifact(filename, language, code, projectFiles)) return false;

  return /<!doctype\s+html|<html[\s>]|<body[\s>]|<(?:header|main|section|nav|footer)\b/i.test(code);
}

export function detectGameDimensionTag(
  code: string,
  filename = '',
  projectFiles?: ProjectFileEntry[]
): GameDimensionTag {
  const combined = `${filename}\n${code}\n${(projectFiles || []).map((f) => f.content).join('\n')}`;
  if (/three(?:\.min)?\.js|THREE\.|webgl2?|WebGLRenderer/i.test(combined)) {
    return '3D';
  }
  if (/imageSmoothingEnabled\s*=\s*false|image-rendering:\s*pixelated|pixel[-_\s]*art|chiptune/i.test(combined)) {
    return 'Pixel Art';
  }
  return '2D';
}

const ARCADE_BRIDGE_SCRIPT = `<script>
(function(){
  if (window.__loidArcadeBridgeAttached) return;
  window.__loidArcadeBridgeAttached = true;

  function applyTouchAndViewportFixes() {
    try {
      var style = document.createElement('style');
      style.textContent = [
        'html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; touch-action: manipulation; box-sizing: border-box; }',
        '*, *::before, *::after { box-sizing: border-box; }',
        'canvas { max-width: 100%; max-height: 100%; touch-action: none !important; -webkit-touch-callout: none !important; user-select: none !important; -webkit-user-select: none !important; }',
        'button { touch-action: manipulation; }',
        '@media (max-width: 600px) {',
        '  #startScreen, #ov, .overlay, [id*="start"], [id*="menu"], [id*="intro"], [class*="overlay"] {',
        '    max-height: 94vh !important; overflow-y: auto !important; padding: 10px 12px !important;',
        '  }',
        '  #startScreen h1, #ov h1, .overlay h1, [id*="start"] h1, [class*="overlay"] h1 {',
        '    font-size: clamp(16px, 5vw, 22px) !important; margin-top: 2px !important; margin-bottom: 6px !important;',
        '  }',
        '  #startScreen p, #ov p, .overlay p, [id*="start"] p, [class*="overlay"] p {',
        '    font-size: 11.5px !important; line-height: 1.38 !important; margin-bottom: 8px !important;',
        '  }',
        '}'
      ].join(' ');
      (document.head || document.documentElement).appendChild(style);
      var preventCanvasTouchScroll = function(e) {
        if (e.target && (e.target.tagName === 'CANVAS' || (e.target.classList && e.target.classList.contains('arcade-touch-btn')))) {
          if (e.cancelable) e.preventDefault();
        }
      };
      window.addEventListener('touchstart', preventCanvasTouchScroll, { passive: false });
      window.addEventListener('touchmove', preventCanvasTouchScroll, { passive: false });
    } catch (err) {}
  }

  function showArcadeErr(msg) {
    try {
      try { window.parent.postMessage({ source: 'loid-preview', type: 'runtime-error', error: String(msg || 'Erro no jogo') }, '*'); } catch (_) {}
      if (document.getElementById('loid-arcade-err')) return;
      var box = document.createElement('div');
      box.id = 'loid-arcade-err';
      box.style.cssText = 'position:fixed;bottom:10px;left:10px;right:10px;z-index:99999;padding:10px 14px;border-radius:10px;background:rgba(20,12,16,0.94);border:1px solid rgba(200,50,73,0.6);color:#f3f2f4;font:12px/1.4 system-ui,sans-serif;';
      box.textContent = 'Aviso do Arcade: ' + (msg || 'Erro de script ao iniciar jogo.');
      document.body && document.body.appendChild(box);
    } catch (_) {}
  }

  window.addEventListener('error', function(e) {
    showArcadeErr(e.message || 'Erro de script ao iniciar jogo.');
  });
  window.addEventListener('unhandledrejection', function(e) {
    showArcadeErr((e.reason && e.reason.message) || String(e.reason || 'Falha assíncrona no jogo'));
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyTouchAndViewportFixes);
  } else {
    applyTouchAndViewportFixes();
  }

  function fireKey(type, key, code, keyCode) {
    try {
      var opts = { key: key, code: code, keyCode: keyCode, which: keyCode, bubbles: true, cancelable: true };
      var ev = new KeyboardEvent(type, opts);
      window.dispatchEvent(ev);
      document.dispatchEvent(ev);
      if (document.activeElement && document.activeElement !== document.body) {
        document.activeElement.dispatchEvent(ev);
      }
    } catch (e) {}
  }
  window.addEventListener('message', function(ev) {
    var d = ev && ev.data;
    if (!d || d.source !== 'loid-arcade-pad') return;
    if (d.type === 'key' && (d.event === 'keydown' || d.event === 'keyup')) {
      fireKey(d.event, d.key || '', d.code || '', Number(d.keyCode) || 0);
    }
  });
})();
</script>`;

export function injectArcadeBridgeHtml(rawHtml: string): string {
  const html = rawHtml || '';
  if (html.includes('__loidArcadeBridgeAttached')) return html;
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${ARCADE_BRIDGE_SCRIPT}\n</body>`);
  }
  if (/<\/html>/i.test(html)) {
    return html.replace(/<\/html>/i, `${ARCADE_BRIDGE_SCRIPT}\n</html>`);
  }
  return `${html}\n${ARCADE_BRIDGE_SCRIPT}`;
}

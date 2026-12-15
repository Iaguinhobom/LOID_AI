import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProjectManifest,
  bundleProjectForSrcDoc,
  createProjectZipBytes,
  extractProjectFilesFromResponse,
  normalizeProjectFilePath,
  resolveRelativeProjectAsset,
  sanitizeProjectFiles,
} from './projectSchema';

test('normalizeProjectFilePath prevents path traversal and unsafe segments', () => {
  assert.equal(normalizeProjectFilePath('index.html'), 'index.html');
  assert.equal(normalizeProjectFilePath('./assets/css/styles.css'), 'assets/css/styles.css');
  assert.equal(normalizeProjectFilePath('/assets/js/app.js'), 'assets/js/app.js');

  assert.equal(normalizeProjectFilePath('../etc/passwd'), null);
  assert.equal(normalizeProjectFilePath('assets/../../secret.txt'), null);
  assert.equal(normalizeProjectFilePath('C:\\Windows\\system32\\cmd.exe'), null);
  assert.equal(normalizeProjectFilePath('https://evil.com/x.js'), null);
  assert.equal(normalizeProjectFilePath('bad\0file.html'), null);
  assert.equal(normalizeProjectFilePath(''), null);
});

test('sanitizeProjectFiles validates entries and dedupes normalized paths', () => {
  const okRes = sanitizeProjectFiles([
    { path: './index.html', content: '<!doctype html><html><body>Hi</body></html>' },
    { path: 'assets/css/styles.css', content: 'body { color: white; }' },
  ]);
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.files.length, 2);
    assert.equal(okRes.files[0].path, 'index.html');
    assert.equal(okRes.files[1].type, 'css');
  }

  const badRes = sanitizeProjectFiles([{ path: '../../secret.txt', content: 'nope' }]);
  assert.equal(badRes.ok, false);
});

test('extractProjectFilesFromResponse parses multi-file named fences cleanly', () => {
  const reply = [
    'Aqui está seu site multi-arquivo:',
    '```html:index.html',
    '<!DOCTYPE html><html><head><link rel="stylesheet" href="assets/css/styles.css"></head><body><h1>Home</h1><a href="sobre.html">Sobre</a><script src="assets/js/app.js"></script></body></html>',
    '```',
    '```html:sobre.html',
    '<!DOCTYPE html><html><head><link rel="stylesheet" href="assets/css/styles.css"></head><body><h1>Sobre</h1></body></html>',
    '```',
    '```css:assets/css/styles.css',
    'body { background: #08080c; color: #f3f2f4; }',
    '```',
    '```js:assets/js/app.js',
    'console.log("LOID ready");',
    '```',
  ].join('\n');

  const files = extractProjectFilesFromResponse(reply);
  assert.equal(files.length, 4);
  assert.deepEqual(
    files.map((f) => f.path),
    ['index.html', 'sobre.html', 'assets/css/styles.css', 'assets/js/app.js']
  );

  const resolvedCss = resolveRelativeProjectAsset(files, './assets/css/styles.css', 'index.html');
  assert.equal(resolvedCss?.path, 'assets/css/styles.css');

  const bundledSobre = bundleProjectForSrcDoc(files, 'sobre.html');
  assert.ok(bundledSobre.includes('<style data-loid-file="assets/css/styles.css">'));
  assert.ok(bundledSobre.includes('<h1>Sobre</h1>'));
  assert.ok(bundledSobre.includes('loid-multipage-bridge'));
});

test('createProjectZipBytes outputs valid ZIP archive headers containing all entries', () => {
  const manifest = buildProjectManifest({
    name: 'Cafeteria Nebula',
    slug: 'cafeteria-nebula',
    projectType: 'website',
    files: [
      { path: 'index.html', content: '<!doctype html><h1>Nebula</h1>', type: 'html' },
      { path: 'assets/css/styles.css', content: 'h1{color:#c83249}', type: 'css' },
    ],
  });
  const bytes = createProjectZipBytes(manifest.files.map((f) => ({ path: f.path, content: f.content })));
  // Local file header PK\x03\x04
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);
  const textView = new TextDecoder().decode(bytes);
  assert.ok(textView.includes('index.html'));
  assert.ok(textView.includes('assets/css/styles.css'));
  assert.ok(textView.includes('h1{color:#c83249}'));
});

import {
  buildResilientGameHtml,
  buildResilientWebsiteFiles,
  normalizeWebsiteBuilderResponse,
} from '../../server/aiService';
import {
  extractSiteRouteParts,
  resolveHostedAssetResponse,
} from '../../server/siteHosting';

test('buildResilientWebsiteFiles & multi-file normalizeWebsiteBuilderResponse preserve subpages and assets', () => {
  const files = buildResilientWebsiteFiles('cafeteria artesanal');
  assert.deepEqual(
    files.map((f) => f.path),
    ['index.html', 'sobre.html', 'assets/css/styles.css', 'assets/js/app.js']
  );
  assert.ok(files[0].content.includes('./assets/css/styles.css'));
  assert.ok(files[0].content.includes('./sobre.html'));

  const multiReply = files.map((f) => `\`\`\`${f.type}:${f.path}\n${f.content}\n\`\`\``).join('\n\n');
  const normalized = normalizeWebsiteBuilderResponse(multiReply);
  assert.ok(normalized.includes('```html:index.html'));
  assert.ok(normalized.includes('```html:sobre.html'));
  assert.ok(normalized.includes('```css:assets/css/styles.css'));
  assert.ok(normalized.includes('```js:assets/js/app.js'));
});

test('extractSiteRouteParts & resolveHostedAssetResponse handle subpaths and block traversal', () => {
  assert.deepEqual(extractSiteRouteParts('/s/aurora-cafe'), {
    slug: 'aurora-cafe',
    subPath: '',
  });
  assert.deepEqual(extractSiteRouteParts('/s/aurora-cafe/assets/css/styles.css'), {
    slug: 'aurora-cafe',
    subPath: 'assets/css/styles.css',
  });
  assert.equal(extractSiteRouteParts('/s/aurora-cafe/../secret.txt')?.unsafe, true);
  assert.equal(extractSiteRouteParts('/s/aurora-cafe/assets/%2e%2e/secret.txt')?.unsafe, true);

  const mockSite = {
    slug: 'aurora-cafe',
    title: 'Aurora Café',
    html: '<!doctype html><html><body><h1>Home</h1></body></html>',
    url: '/s/aurora-cafe',
    createdAt: 1,
    updatedAt: 1,
    files: [
      { path: 'index.html', content: '<!doctype html><html><body><h1>Home</h1></body></html>', type: 'html' as const },
      { path: 'assets/css/styles.css', content: 'body{color:#fff}', type: 'css' as const },
    ],
  };

  const cssRes = resolveHostedAssetResponse(mockSite, 'assets/css/styles.css');
  assert.ok(cssRes);
  assert.match(cssRes.contentType, /text\/css/);
  assert.equal(cssRes.content, 'body{color:#fff}');
  assert.equal(cssRes.resolvedPath, 'assets/css/styles.css');

  const missingRes = resolveHostedAssetResponse(mockSite, 'inexistente.js');
  assert.equal(missingRes, null);
});

test('buildResilientGameHtml 2D and 3D include pause, visibilitychange, capped DPR, and WebGL fallback', () => {
  const g3d = buildResilientGameHtml('[3D Three.js] corrida neon');
  assert.match(g3d, /Math\.min\(window\.devicePixelRatio\|\|1, 1\.35\)|Math\.min\(window\.devicePixelRatio \|\| 1, 1\.35\)/);
  assert.match(g3d, /visibilitychange/);
  assert.match(g3d, /useFallback2d/);
  assert.match(g3d, /loid-arcade-pad/);

  const g2d = buildResilientGameHtml('[2D Arcade] nave');
  assert.match(g2d, /Math\.min\(window\.devicePixelRatio \|\| 1, 1\.35\)/);
  assert.match(g2d, /visibilitychange/);
  assert.match(g2d, /setPaused/);
});


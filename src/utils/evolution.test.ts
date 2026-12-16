import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAuthorialWebsiteFiles,
  buildStructuredSiteBrief,
  scoreAndFilterSiteImages,
} from '../../server/sitePipeline';
import {
  buildModularGameFiles,
  buildStructuredGameBrief,
} from '../../server/gamePipeline';
import {
  bundleProjectForSrcDoc,
  createProjectZipBytes,
  extractProjectFilesFromResponse,
} from './projectSchema';
import { BUILTIN_AI_MODELS, UNIFIED_CATALOG_ITEMS } from '../../server/apisConfig';
import {
  getStaticModelAvailability,
  getUnifiedModelsSnapshot,
} from '../../server/modelRegistry';
import { toPublicSoraJob } from '../../server/soraService';
import { LLMS_TXT_CONTENT, ROBOTS_TXT_CONTENT, buildAriManifestJson, buildSitemapXml } from '../../server/seoAssets';

test('Website Pipeline: structured brief generates diverse aesthetics and prevents cross-segment image contamination', () => {
  const burgerBrief = buildStructuredSiteBrief('Hamburgueria artesanal na brasa com delivery');
  const fashionBrief = buildStructuredSiteBrief('Loja streetwear de tênis limitados e hoodies');
  const dentalBrief = buildStructuredSiteBrief('Clínica odontológica premium implantes e estética');

  assert.equal(burgerBrief.segment, 'burger');
  assert.equal(fashionBrief.segment, 'streetwear');
  assert.equal(dentalBrief.segment, 'dental');

  // Distinct palettes (never locked to one generic Obsidian theme)
  assert.notEqual(burgerBrief.palette.bg, dentalBrief.palette.bg);
  assert.notEqual(fashionBrief.palette.bg, dentalBrief.palette.bg);
  assert.ok(burgerBrief.imageSearchSpec.queries.some((q) => /burger/i.test(q)));

  // Semantic scoring rejects sneakers/hoodies on burger sites and keeps burgers
  const mixedCandidates = [
    {
      url: 'https://images.unsplash.com/photo-1-sneakers-jordan.jpg',
      title: 'Limited edition sneakers hoodie streetwear lookbook',
      source: 'Google' as const,
    },
    {
      url: 'https://images.unsplash.com/photo-2-artisan-smash-burger-grill.jpg',
      title: 'Artisan smash burger brioche flame grilled cheddar',
      source: 'Pinterest' as const,
    },
    {
      url: 'https://images.unsplash.com/photo-3-truffle-fries-craft.jpg',
      title: 'Crispy gourmet burger craft fries burger house',
      source: 'Bing' as const,
    },
  ];

  const report = scoreAndFilterSiteImages(mixedCandidates, burgerBrief);
  assert.ok(report.approved.length >= 2);
  assert.ok(!report.approved.some((img) => img.url.includes('sneakers')), 'Sneakers must be rejected from burger site');
  assert.ok(report.rejected.some((r) => r.url.includes('sneakers')), 'Sneakers must appear in rejected diagnostics');
  assert.ok(report.approved[0].role === 'hero' || report.approved[0].role === 'offering');

  const files = buildAuthorialWebsiteFiles(burgerBrief, report.approved);
  assert.ok(files.some((f) => f.path === 'index.html'));
  assert.ok(files.some((f) => f.path === 'sobre.html'));
  assert.ok(files.some((f) => f.path === 'assets/css/styles.css'));
  assert.ok(files.some((f) => f.path === 'assets/js/app.js'));
  const html = files.find((f) => f.path === 'index.html')!.content;
  assert.ok(!html.includes('sneakers'), 'Burger website HTML must not contain unrelated streetwear imagery');
});

test('Game Forge Pipeline: builds modular multi-file project for 2D, 3D, and Pixel Art + ES module srcDoc bundling', () => {
  for (const prompt of [
    '[2D Arcade] nave espacial desviando de meteoros',
    '[3D Three.js] corrida futurista neon em pista 3D',
    '[Pixel Art Retrô] cavaleiro na masmorra coletando gemas',
  ]) {
    const brief = buildStructuredGameBrief(prompt);
    assert.ok(brief.engineMode);
    const files = buildModularGameFiles(prompt);
    const paths = files.map((f) => f.path);

    assert.ok(paths.includes('index.html'));
    assert.ok(paths.includes('assets/css/game.css'));
    assert.ok(paths.includes('src/main.js'));
    assert.ok(paths.includes('src/game/config.js'));
    assert.ok(paths.includes('src/scenes/GameScene.js'));
    assert.ok(paths.includes('src/systems/input.js'));
    assert.ok(paths.includes('src/systems/audio.js'));
    assert.ok(paths.includes('src/entities/entities.js'));
    assert.ok(paths.includes('loid.project.json'));

    // Multi-file serialization -> parse roundtrip -> importmap bundling -> ZIP
    const fenced = files.map((f) => `\`\`\`${f.type}:${f.path}\n${f.content}\n\`\`\``).join('\n\n');
    const parsed = extractProjectFilesFromResponse(fenced);
    assert.ok(parsed.length >= 9);

    const bundledHtml = bundleProjectForSrcDoc(parsed, 'index.html');
    assert.ok(bundledHtml.includes('type="importmap"'), 'Should inject ES importmap for sandboxed srcDoc modules');
    assert.ok(bundledHtml.includes('@loid/src/main.js'), 'Should map @loid/ module paths');

    const zipBytes = createProjectZipBytes(parsed.map((f) => ({ path: f.path, content: f.content })));
    assert.equal(zipBytes[0], 0x50);
    assert.equal(zipBytes[1], 0x4b);
  }
});

test('Model Registry, Sora masking & SEO assets behave safely and consistently', async () => {
  const gptMiniSpec = BUILTIN_AI_MODELS.find((m) => m.id === 'gpt-5.4-mini')!;
  assert.ok(gptMiniSpec);
  const avail = getStaticModelAvailability(gptMiniSpec);
  assert.ok(['verified', 'unverified', 'degraded', 'unavailable'].includes(avail.availability));

  const unified = await getUnifiedModelsSnapshot({ customModels: [], forceRefresh: false });
  assert.ok(unified.models.length >= 8);
  assert.ok(unified.discoverySummary.discoveredChatModelsCount >= 8);
  assert.ok(UNIFIED_CATALOG_ITEMS.length >= 600);

  const maskedSora = toPublicSoraJob({
    loidTaskId: 'loid_sora_test_1',
    provider: 'obitotech-sora',
    upstreamJobId: 'secret_upstream_task_id',
    upstreamToken: 'SECRET_UPSTREAM_JWT_TOKEN_999',
    prompt: 'Cachoeira cyberpunk',
    status: 'processing',
    originLabel: 'LOID Video',
    createdAt: 1000,
    updatedAt: 2000,
  });
  const soraJson = JSON.stringify(maskedSora);
  assert.ok(!soraJson.includes('SECRET_UPSTREAM_JWT_TOKEN_999'));
  assert.ok(!soraJson.includes('secret_upstream_task_id'));

  assert.ok(ROBOTS_TXT_CONTENT.includes('Sitemap:'));
  assert.ok(LLMS_TXT_CONTENT.includes('LOID AI'));
  assert.ok(buildSitemapXml('https://loid-ai.my-loid.workers.dev').includes('<urlset'));
  const ari = JSON.parse(buildAriManifestJson('https://loid-ai.my-loid.workers.dev')) as { name?: string };
  assert.equal(ari.name, 'LOID AI');
});

import express from 'express';
import http from 'node:http';
import {
  CONNECTOR_SESSION_COOKIE,
  OAUTH_STATE_NONCE_COOKIE,
  consumePendingOAuthState,
  createOAuthAuthorizationRequest,
  getCookieOptionsForRequest,
  getMergedFieldsWithVaultSecrets,
  getPublicConnectorsSnapshotMap,
  isAllowedRequestOrigin,
  parseCookieHeader,
  resolveVaultSession,
  saveConnectorCredentialsToVault,
} from '../../server/connectorVault';

test('Express HTTP connectorVault routes enforce HttpOnly SameSite=None Secure cookies, CSRF Origin, and zero secret leakage', async () => {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());

  app.post('/api/connectors/credentials', (req, res) => {
    if (req.headers.origin && !isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ ok: false, error: 'Origem não autorizada.' });
      return;
    }
    const vault = resolveVaultSession(req.headers.cookie);
    if (vault.isNew) {
      res.cookie(CONNECTOR_SESSION_COOKIE, vault.signedCookieValue, {
        ...getCookieOptionsForRequest(req, '/'),
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
    const snap = saveConnectorCredentialsToVault(vault.sessionId, {
      connectorId: String(req.body?.connectorId || ''),
      fields: req.body?.fields || {},
    });
    res.json({ ok: true, connector: snap });
  });

  app.get('/api/connectors/status', (req, res) => {
    const vault = resolveVaultSession(req.headers.cookie);
    res.json({ ok: true, connectors: getPublicConnectorsSnapshotMap(vault.sessionId) });
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. CSRF blocked when Origin mismatches
    const csrfResp = await fetch(`${baseUrl}/api/connectors/credentials`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil-attacker.example',
      },
      body: JSON.stringify({ connectorId: 'github', fields: { token: 'ghp_123' } }),
    });
    assert.equal(csrfResp.status, 403);

    // 2. Valid HTTPS proxy request sets HttpOnly; Secure; SameSite=None cookie & redacts secret in JSON response
    const okResp = await fetch(`${baseUrl}/api/connectors/credentials`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-Proto': 'https',
        'X-Forwarded-Host': 'loid-ai.my-loid.workers.dev',
        Origin: 'https://loid-ai.my-loid.workers.dev',
      },
      body: JSON.stringify({
        connectorId: 'github',
        fields: { username: 'Iaguinhobom', token: 'ghp_TOP_SECRET_NEVER_ECHOED' },
      }),
    });
    assert.equal(okResp.status, 200);
    const setCookie = okResp.headers.get('set-cookie') || '';
    assert.match(setCookie, /loid_conn_sid=/);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /Secure/i);
    assert.match(setCookie, /SameSite=None/i);

    const saveJson = JSON.stringify(await okResp.json());
    assert.ok(!saveJson.includes('ghp_TOP_SECRET_NEVER_ECHOED'), 'Response must never echo raw token');
    assert.ok(saveJson.includes('Iaguinhobom'), 'Response keeps public username');

    // 3. Status endpoint using that signed cookie returns configured secret keys, not raw secrets
    const cookiePair = setCookie.split(';')[0];
    const statusResp = await fetch(`${baseUrl}/api/connectors/status`, {
      headers: { Cookie: cookiePair },
    });
    const statusBody = (await statusResp.json()) as {
      ok: boolean;
      connectors: Record<string, { secretConfiguredKeys: string[]; fields: Record<string, string> }>;
    };
    assert.equal(statusBody.ok, true);
    assert.ok(statusBody.connectors.github.secretConfiguredKeys.includes('token'));
    assert.equal(statusBody.connectors.github.fields.token, undefined);

    // 4. Vault internal merge retrieves secret cleanly & single-use OAuth nonce works
    const parsedCookies = parseCookieHeader(cookiePair);
    const resolved = resolveVaultSession(`${CONNECTOR_SESSION_COOKIE}=${encodeURIComponent(parsedCookies[CONNECTOR_SESSION_COOKIE])}`);
    const merged = getMergedFieldsWithVaultSecrets(resolved.sessionId, 'github', {});
    assert.equal(merged.token, 'ghp_TOP_SECRET_NEVER_ECHOED');

    const prevId = process.env['GITHUB_CLIENT_ID'];
    const prevSec = process.env['GITHUB_CLIENT_SECRET'];
    process.env['GITHUB_CLIENT_ID'] = 'cid_123';
    process.env['GITHUB_CLIENT_SECRET'] = 'csec_123';
    const oauthReq = createOAuthAuthorizationRequest('github', resolved.sessionId);
    assert.equal(oauthReq.ok, true);
    if (oauthReq.ok) {
      const stateVal = new URL(oauthReq.url).searchParams.get('state') || undefined;
      assert.ok(OAUTH_STATE_NONCE_COOKIE);
      const consumed = consumePendingOAuthState(stateVal, oauthReq.nonce);
      assert.ok(consumed);
      assert.equal(consumed.connectorId, 'github');
      // Replay attack must fail (single-use)
      assert.equal(consumePendingOAuthState(stateVal, oauthReq.nonce), null);
    }
    if (prevId === undefined) delete process.env['GITHUB_CLIENT_ID'];
    else process.env['GITHUB_CLIENT_ID'] = prevId;
    if (prevSec === undefined) delete process.env['GITHUB_CLIENT_SECRET'];
    else process.env['GITHUB_CLIENT_SECRET'] = prevSec;
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConversationTitle,
  createConversation,
  dataUrlToAttachment,
  exportConversationToMarkdown,
  extractArtifactsFromState,
  filterConversations,
  getGreetingForHour,
  inferLanguageFromFilename,
  migrateLegacyModelId,
  migrateLegacyVoiceId,
  parseStoredProjects,
  parseStoredSettings,
  serializeConversationsWithQuotaFallback,
  validateImageFileMeta,
} from './chatLogic';
import { parseMarkdownBlocks, tokenizeInline, isSafeHttpUrl, VIDEO_EMBED_SANDBOX } from './markdown';
import {
  createEmailAuthSession,
  createGoogleAuthSession,
  createGuestAuthSession,
  createPhoneAuthSession,
  formatPhoneDisplay,
  loginLocalPasswordAccount,
  parseStoredAuthSession,
  parseStoredLocalEmailAccounts,
  registerLocalPasswordAccount,
  shouldBypassAuthGate,
  validateEmailAuthInput,
  validateEmailPasswordInput,
  validatePhoneAuthInput,
} from './authSession';
import {
  detectGameDimensionTag,
  injectArcadeBridgeHtml,
  isPlayableGameArtifact,
  isWebsiteHtmlArtifact,
} from './gameArcade';
import {
  buildAnthropicMessages,
  buildCompactTranscriptPrompt,
  buildOpenAIMessages,
  buildResilientGameHtml,
  buildResilientWebsiteHtml,
  computeTitleSimilarity,
  detectNaturalToolIntent,
  extractObitoTechReply,
  extractVisualImageKeywords,
  getAllAvailableModels,
  hasLeadingDoubleDashCorruption,
  hasValidInlineScripts,
  isAllowedMediaProxyTarget,
  isBrokenAiResponse,
  isCleanCuratedImage,
  isEmbeddableIframeResponse,
  isValidGameForgeResponse,
  isValidWebsiteBuilderResponse,
  LOID_CORE_IDENTITY,
  normalizeGameForgeResponse,
  normalizeWebsiteBuilderResponse,
  parseCustomProviders,
  parseMovieSeriesQuery,
  repairIncompleteHtml,
  resolveBuiltinAiModel,
  resolveModeSpec,
  resolveSystemInstruction,
  validateAndNormalizeMessages,
} from '../../server/aiService';
import {
  extractSiteSlugFromPath,
  extractSiteTitleFromHtml,
  prepareHostedSiteHtml,
  renderSiteNotFoundHtml,
  sanitizeSiteSlug,
} from '../../server/siteHosting';
import {
  buildPreviewSrcDoc,
  mergePublishedSiteLists,
  parseStoredPublishedSites,
  sanitizeClientSlug,
} from './siteStorage';
import {
  BUILTIN_AI_MODELS,
  BUILTIN_VOICE_CONFIG,
  LOID_MODES,
  LOID_VOICES,
  OBITOTECH_CATALOG_ITEMS,
  OMEGATECH_CATALOG_ITEMS,
  sanitizePublicCatalogEndpoint,
  UNIFIED_CATALOG_ITEMS,
} from '../../server/apisConfig';
import {
  calculateRmsLevel,
  float32ToPcm16Base64,
  pcm16Base64ToFloat32,
} from './voiceAudio';

test('Unified LOID Core + Neural catalog, Nano Banana, Veo, and male voices are configured without Pollinations or NSFW', () => {
  assert.ok(OBITOTECH_CATALOG_ITEMS.length >= 120);
  assert.ok(OMEGATECH_CATALOG_ITEMS.length >= 450);
  assert.ok(UNIFIED_CATALOG_ITEMS.length >= 580);
  assert.equal(
    UNIFIED_CATALOG_ITEMS.some((e) => /^(nsfw|porn)$/i.test(e.cat)),
    false
  );
  assert.ok(BUILTIN_AI_MODELS.length >= 14);
  assert.equal(BUILTIN_AI_MODELS.some((m) => m.id === 'pollinations-gpt'), false);
  assert.equal(BUILTIN_AI_MODELS.some((m) => m.id === 'omega-gpt-4o-mini'), true);
  assert.equal(BUILTIN_AI_MODELS.some((m) => m.id === 'omega-deepseek'), true);
  assert.equal(BUILTIN_AI_MODELS.some((m) => m.id === 'omega-claude'), true);
  assert.equal(BUILTIN_AI_MODELS.some((m) => m.id === 'nano-banana'), true);
  assert.equal(BUILTIN_AI_MODELS.some((m) => m.id === 'veo3-video'), true);
  assert.deepEqual(
    LOID_MODES.map((m) => m.id),
    ['fast', 'balanced', 'deep']
  );
  assert.equal(BUILTIN_VOICE_CONFIG.enabled, true);
  assert.equal(BUILTIN_VOICE_CONFIG.defaultVoice, 'confident-male');
  assert.equal(LOID_VOICES[0].gender, 'male');
  assert.equal(LOID_VOICES.some((v) => v.id === 'daniel'), true);
});

test('detectNaturalToolIntent triggers movie, music, image, video, and weather without slashes', () => {
  assert.deepEqual(detectNaturalToolIntent('loid pesquisa por Avatar e me entrega em mp4', ''), null);
  assert.deepEqual(detectNaturalToolIntent('pesquisa o filme Avatar e me entrega em mp4', ''), {
    type: 'movie',
    query: 'Avatar',
  });
  assert.deepEqual(detectNaturalToolIntent('me dá a música Believer Imagine Dragons', ''), {
    type: 'music',
    query: 'Believer Imagine Dragons',
  });
  assert.deepEqual(detectNaturalToolIntent('cria uma imagem de uma galáxia vermelha', ''), {
    type: 'image',
    query: 'uma galáxia vermelha',
  });
  assert.deepEqual(detectNaturalToolIntent('gera um vídeo de um astronauta andando', ''), {
    type: 'video',
    query: 'um astronauta andando',
  });
  assert.deepEqual(detectNaturalToolIntent('como está o clima em São Paulo?', ''), {
    type: 'weather',
    query: 'São Paulo',
  });
  assert.deepEqual(detectNaturalToolIntent('um gato cibernético', 'nano-banana'), {
    type: 'image',
    query: 'um gato cibernético',
  });
  assert.deepEqual(detectNaturalToolIntent('cria um jogo 2D de nave espacial', ''), {
    type: 'game',
    query: 'cria um jogo 2D de nave espacial',
  });
  assert.deepEqual(detectNaturalToolIntent('/jogo plataforma pixel art', ''), {
    type: 'game',
    query: 'plataforma pixel art',
  });
});

test('parseMovieSeriesQuery parses movies, SxxExx series notation, and temporada/episodio', () => {
  const movie = parseMovieSeriesQuery('Avatar 2009');
  assert.equal(movie.cleanQuery, 'Avatar 2009');
  assert.equal(movie.preferredKind, 'auto');

  const s1e2 = parseMovieSeriesQuery('Stranger Things S01E02');
  assert.equal(s1e2.cleanQuery, 'Stranger Things');
  assert.equal(s1e2.preferredKind, 'tv');
  assert.equal(s1e2.season, 1);
  assert.equal(s1e2.episode, 2);

  const pt = parseMovieSeriesQuery('The Last of Us temporada 2 episodio 3');
  assert.equal(pt.cleanQuery, 'The Last of Us');
  assert.equal(pt.preferredKind, 'tv');
  assert.equal(pt.season, 2);
  assert.equal(pt.episode, 3);
});

test('gameArcade detects 2D, 3D Three.js, and Pixel Art HTML games and injects D-pad bridge', () => {
  const html3d = '<!doctype html><html><body><script src="https://unpkg.com/three@0.160.0/build/three.min.js"></script><canvas id="c"></canvas><script>new THREE.WebGLRenderer();</script></body></html>';
  assert.equal(isPlayableGameArtifact('loid_game.html', 'html', html3d), true);
  assert.equal(detectGameDimensionTag(html3d, 'loid_game.html'), '3D');

  const pixelHtml = '<!doctype html><html><body><canvas style="image-rendering: pixelated"></canvas><script>requestAnimationFrame(()=>{});</script></body></html>';
  assert.equal(isPlayableGameArtifact('retro.html', 'html', pixelHtml), true);
  assert.equal(detectGameDimensionTag(pixelHtml, 'retro.html'), 'Pixel Art');

  const bridged = injectArcadeBridgeHtml(pixelHtml);
  assert.match(bridged, /loid-arcade-pad/);
  assert.equal(isPlayableGameArtifact('README.md', 'markdown', '# Hello'), false);
});

test('computeTitleSimilarity disambiguates exact movie titles like Avatar (2009) over unrelated sequels/spinoffs', () => {
  const exact2009 = computeTitleSimilarity('Avatar', 'Avatar (2009)', '2009');
  const aang2026 = computeTitleSimilarity('Avatar', 'Avatar: The Legend of Aang (2026)', '2009');
  assert.ok(exact2009 > aang2026, `Expected Avatar 2009 (${exact2009}) > Avatar Aang 2026 (${aang2026})`);

  const noYearExact = computeTitleSimilarity('Avatar', 'Avatar 2009');
  const noYearSpinoff = computeTitleSimilarity('Avatar', 'Avatar Aang: Last Airbender 2026');
  assert.ok(noYearExact > noYearSpinoff);
});

test('Website Builder detection, normalization, and /s/:slug site hosting helpers distinguish websites from games', () => {
  const sitePromptResponse = [
    'Aqui está o site completo:',
    '```html',
    '<!DOCTYPE html><html><head><title>Cafeteria Aurora</title><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><header><nav>Menu</nav></header><main><section><h1>Café Especial</h1><p>Torrado na hora com grãos selecionados do cerrado mineiro.</p></section></main></body></html>' +
      '<!-- ' + 'x'.repeat(180) + ' -->',
    '```',
  ].join('\n');

  assert.equal(isValidWebsiteBuilderResponse(sitePromptResponse), true);
  const normalizedSite = normalizeWebsiteBuilderResponse(sitePromptResponse);
  assert.match(normalizedSite, /```html:index\.html/);

  const extractedHtml = normalizedSite.split('\n').slice(2, -1).join('\n');
  assert.equal(isWebsiteHtmlArtifact('index.html', 'html', extractedHtml), true);
  assert.equal(isPlayableGameArtifact('index.html', 'html', extractedHtml), false);

  assert.equal(sanitizeSiteSlug('Cafeteria Aurora 2026!'), 'cafeteria-aurora-2026');
  assert.equal(extractSiteTitleFromHtml(extractedHtml, 'fallback'), 'Cafeteria Aurora');
  assert.match(prepareHostedSiteHtml(extractedHtml, 'Cafeteria Aurora'), /<!DOCTYPE html>/i);
});

test('isBrokenAiResponse catches silent error payloads and tech failed strings', () => {
  assert.equal(isBrokenAiResponse(''), true);
  assert.equal(isBrokenAiResponse('   '), true);
  assert.equal(isBrokenAiResponse('tech failed'), true);
  assert.equal(isBrokenAiResponse('Error: Unexpected server response: 403'), true);
  assert.equal(isBrokenAiResponse('<!DOCTYPE html><html><title>502</title></html>'), true);
  assert.equal(isBrokenAiResponse('{"status":"Only paid accounts can use genius"}'), true);
  assert.equal(isBrokenAiResponse('Olá! Como posso ajudar você hoje?'), false);
});

test('legacy model IDs and voices migrate cleanly to new defaults', () => {
  assert.equal(migrateLegacyModelId('loid-balanced'), 'omega-gpt-4o-mini');
  assert.equal(migrateLegacyModelId('pollinations-gpt'), 'omega-gpt-4o-mini');
  assert.equal(migrateLegacyModelId('loid-deep'), 'omega-deepseek');
  assert.equal(migrateLegacyModelId('loid-fast'), 'qwen3.8-27b');
  assert.equal(migrateLegacyModelId('obitotech-claude'), 'omega-claude');
  assert.equal(migrateLegacyModelId('imagine'), 'nano-banana');
  assert.equal(migrateLegacyVoiceId('autumn'), 'confident-male');
  assert.equal(migrateLegacyVoiceId('daniel'), 'daniel');
  assert.equal(resolveBuiltinAiModel('loid-deep').id, 'omega-deepseek');
  assert.equal(resolveBuiltinAiModel('imagine').id, 'nano-banana');
  assert.equal(resolveModeSpec('deep').id, 'deep');
});

test('parseCustomProviders and getAllAvailableModels merge optional external providers cleanly', () => {
  const raw = JSON.stringify([
    {
      id: 'openai-gpt',
      name: 'GPT-4o Mini',
      model: 'gpt-4o-mini',
      endpoint: 'https://api.openai.com/v1/chat/completions',
      apiKey: 'sk-test',
    },
    {
      id: 'custom-get',
      name: 'Public GET',
      model: 'custom-v1',
      endpoint: 'https://example.com/ai',
      type: 'get-prompt',
    },
    { id: 'broken', model: 'x' },
  ]);

  const providers = parseCustomProviders(raw);
  assert.equal(providers.length, 2);
  assert.equal(providers[0].type, 'openai');
  assert.equal(providers[1].type, 'get-prompt');
  assert.equal(providers[1].supportsVision, false);

  const all = getAllAvailableModels(raw);
  assert.equal(all.some((m) => m.id === 'gpt-5.4-mini' && m.source === 'builtin'), true);
  assert.equal(all.some((m) => m.id === 'openai-gpt' && m.source === 'custom'), true);
});

test('validateAndNormalizeMessages enriches messages with vision, OCR images, and attached files', () => {
  const res = validateAndNormalizeMessages([
    {
      role: 'user',
      content: '',
      images: [
        {
          mimeType: 'image/png',
          name: 'erro.png',
          width: 1080,
          height: 1920,
          visualSummary: 'retrato, fundo escuro',
          ocrText: 'TypeError: Cannot read properties of undefined',
          visionDescription: 'Captura de tela mostrando erro de JavaScript em tema escuro.',
        },
      ],
      files: [
        {
          name: 'app.ts',
          mimeType: 'text/typescript',
          textContent: 'export const x: number = 42;',
        },
      ],
    },
  ]);

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.messages.length, 1);
    assert.match(res.messages[0].enrichedContent, /erro\.png/);
    assert.match(res.messages[0].enrichedContent, /TypeError: Cannot read properties/);
    assert.match(res.messages[0].enrichedContent, /app\.ts/);
    assert.match(res.messages[0].enrichedContent, /export const x: number = 42/);

    const openAiPayload = buildOpenAIMessages(res.messages, 'Sistema');
    assert.equal(openAiPayload[0].role, 'system');
    assert.equal(openAiPayload[1].role, 'user');

    const anthropicPayload = buildAnthropicMessages(res.messages);
    assert.equal(anthropicPayload[0].role, 'user');

    const compact = buildCompactTranscriptPrompt(res.messages);
    assert.match(compact, /erro\.png/);
  }
});

test('extractObitoTechReply handles Duck OpenAI and Core answer formats, ignores echoed message, and validates Game Forge + embeds', () => {
  assert.equal(
    extractObitoTechReply({ choices: [{ message: { content: 'Resposta Duck' } }] }),
    'Resposta Duck'
  );
  assert.equal(
    extractObitoTechReply({ status: true, result: { response: 'Oi! Tudo bem?' } }),
    'Oi! Tudo bem?'
  );
  assert.equal(
    extractObitoTechReply({ success: true, answer: 'Visão Core OK' }),
    'Visão Core OK'
  );
  assert.equal(
    extractObitoTechReply({ success: true, message: 'Prompt ecoado do usuario', answer: '' }),
    ''
  );
  assert.equal(
    extractObitoTechReply({ success: true, answer: 'tech failed' }),
    ''
  );
  assert.equal(extractObitoTechReply({ reply: 'Direto' }), 'Direto');

  assert.equal(isEmbeddableIframeResponse(200, null, null, '<title>Player</title>'), true);
  assert.equal(isEmbeddableIframeResponse(200, 'SAMEORIGIN', null, '<title>Player</title>'), false);
  assert.equal(
    isEmbeddableIframeResponse(200, null, "frame-ancestors 'self'", '<title>Player</title>'),
    false
  );
  assert.equal(isEmbeddableIframeResponse(403, null, null, '<title>Just a moment...</title>'), false);

  const goodGame = [
    'Aqui está seu jogo espacial:',
    '```html',
    '<!DOCTYPE html><html><body><canvas id="g"></canvas><script>',
    'const c = document.getElementById("g"); const ctx = c.getContext("2d");',
    'function loop() { ctx.clearRect(0, 0, 400, 300); requestAnimationFrame(loop); }',
    'loop(); // padding '.padEnd(360, 'x'),
    '</script></body></html>',
    '```',
  ].join('\n');
  assert.equal(isValidGameForgeResponse(goodGame), true);
  assert.match(normalizeGameForgeResponse(goodGame), /```html:loid_game\.html/);
  assert.equal(
    isValidGameForgeResponse('eu sou o assistente do Free.ai <!DOCTYPE html><canvas></canvas></html>'),
    false
  );
  assert.equal(
    isValidGameForgeResponse('```html\n<!DOCTYPE html><html><body><canvas></canvas><script>loop('),
    false
  );
});

test('resolveSystemInstruction applies preset, mode hint, userName, and customInstruction', () => {
  const instr = resolveSystemInstruction('developer', 'deep', 'Use React 19', 'Iago');
  assert.match(instr, /Iago Oliveira/);
  assert.match(instr, /PROFUNDO/);
  assert.match(instr, /"Iago"/);
  assert.match(instr, /Use React 19/);
});

test('buildConversationTitle trims text and handles image-only and file-only messages', () => {
  assert.equal(buildConversationTitle('   Analise este código   '), 'Analise este código');
  assert.equal(buildConversationTitle('', 1, 0), 'Análise de imagem');
  assert.equal(buildConversationTitle('', 3, 0), 'Análise de 3 imagens');
  assert.equal(buildConversationTitle('', 0, 1), 'Leitura de arquivo');
  assert.equal(buildConversationTitle('a'.repeat(60)).endsWith('…'), true);
  assert.equal(inferLanguageFromFilename('index.html'), 'html');
  assert.equal(inferLanguageFromFilename('app.ts'), 'typescript');
});

test('filterConversations prioritizes pinned chats and sorts by updatedAt desc', () => {
  const c1 = {
    ...createConversation('Arquitetura React', 'gpt-5.4-mini'),
    id: 'c1',
    pinned: true,
    updatedAt: 100,
    messages: [{ id: 'm1', role: 'user' as const, content: 'Como organizar hooks?', createdAt: 100 }],
  };
  const c2 = {
    ...createConversation('Receita de café', 'qwen3.8-27b'),
    id: 'c2',
    pinned: false,
    updatedAt: 200,
    messages: [{ id: 'm2', role: 'user' as const, content: 'Melhor método coado', createdAt: 200 }],
  };

  const all = filterConversations([c1, c2], '');
  assert.deepEqual(
    all.map((c) => c.id),
    ['c1', 'c2']
  );

  const filtered = filterConversations([c1, c2], 'hooks');
  assert.deepEqual(
    filtered.map((c) => c.id),
    ['c1']
  );
});

test('validateImageFileMeta enforces max count, mime types, and size limits', () => {
  assert.equal(
    validateImageFileMeta({ name: 'foto.png', type: 'image/png', size: 1024 }, 0).ok,
    true
  );
  assert.equal(
    validateImageFileMeta({ name: 'extra.png', type: 'image/png', size: 1024 }, 4).ok,
    false
  );
  assert.equal(
    validateImageFileMeta({ name: 'doc.pdf', type: 'application/pdf', size: 1024 }, 0).ok,
    false
  );
  assert.equal(
    validateImageFileMeta({ name: 'huge.jpg', type: 'image/jpeg', size: 20 * 1024 * 1024 }, 0).ok,
    false
  );
});

test('dataUrlToAttachment parses valid base64 data URLs and rejects invalid ones', () => {
  const att = dataUrlToAttachment('data:image/png;base64,iVBORw0KGgo=', { name: 'print.png' });
  assert.ok(att);
  assert.equal(att.mimeType, 'image/png');
  assert.equal(att.data, 'iVBORw0KGgo=');
  assert.equal(dataUrlToAttachment('not-a-data-url', { name: 'bad.png' }), null);
});

test('serializeConversationsWithQuotaFallback falls back gracefully when storage throws quota error', () => {
  const conv = createConversation('Com imagem', 'gpt-5.4-mini', 1);
  conv.messages.push({
    id: 'm1',
    role: 'user',
    content: 'Olhe esta foto',
    createdAt: 1,
    images: [
      {
        id: 'i1',
        name: 'foto.jpg',
        mimeType: 'image/jpeg',
        data: 'BIGBASE64',
        previewUrl: 'data:image/jpeg;base64,BIGBASE64',
      },
    ],
  });

  let attempts = 0;
  let savedPayload = '';
  const ok = serializeConversationsWithQuotaFallback([conv], (_k, val) => {
    attempts++;
    if (attempts < 3) {
      throw new Error('QuotaExceededError');
    }
    savedPayload = val;
  });

  assert.equal(ok, true);
  assert.equal(attempts, 3);
  assert.equal(savedPayload.includes('BIGBASE64'), false);
  assert.equal(savedPayload.includes('Olhe esta foto'), true);
});

test('exportConversationToMarkdown formats messages, images, and files cleanly', () => {
  const conv = createConversation('Teste', 'gpt-5.4-mini');
  conv.messages.push({
    id: '1',
    role: 'user',
    content: 'Descreva esta imagem',
    createdAt: 1,
    images: [{ id: 'a', name: 'tela.png', mimeType: 'image/png', data: 'AA==', previewUrl: '' }],
    files: [{ id: 'f', name: 'notas.txt', mimeType: 'text/plain', sizeBytes: 120, textContent: 'oi', kind: 'text' }],
  });
  conv.messages.push({
    id: '2',
    role: 'assistant',
    content: 'É uma interface escura.',
    createdAt: 2,
    modelName: 'GPT-5.4 Mini',
  });
  const md = exportConversationToMarkdown(conv);
  assert.match(md, /# Teste/);
  assert.match(md, /\[Imagem anexada: tela\.png\]/);
  assert.match(md, /\[Arquivo anexado: notas\.txt\]/);
  assert.match(md, /LOID AI \(GPT-5\.4 Mini\)/);
});

test('parseStoredSettings handles invalid JSON and migrates legacy settings safely', () => {
  const fallback = parseStoredSettings('{invalid');
  assert.equal(fallback.preset, 'default');
  assert.equal(fallback.defaultModel, 'omega-gpt-4o-mini');
  assert.equal(fallback.defaultMode, 'balanced');
  assert.equal(fallback.voiceName, 'confident-male');

  const migrated = parseStoredSettings(
    JSON.stringify({ preset: 'developer', userName: 'Iago', defaultModel: 'loid-deep', voiceName: 'daniel' })
  );
  assert.equal(migrated.preset, 'developer');
  assert.equal(migrated.userName, 'Iago');
  assert.equal(migrated.defaultModel, 'omega-deepseek');
  assert.equal(migrated.defaultMode, 'deep');
  assert.equal(migrated.voiceName, 'daniel');
});

test('projects, time greetings, and artifacts extraction work reliably', () => {
  assert.equal(getGreetingForHour(9), 'Bom dia');
  assert.equal(getGreetingForHour(15), 'Boa tarde');
  assert.equal(getGreetingForHour(22), 'Boa noite');

  const parsedProjects = parseStoredProjects(
    JSON.stringify([{ id: 'p1', name: 'Cinema', description: 'Filmes', instruction: 'Use MP4', createdAt: 1, updatedAt: 1 }])
  );
  assert.equal(parsedProjects.length, 1);
  assert.equal(parsedProjects[0].name, 'Cinema');

  const conv = createConversation('Mídia', 'omega-gpt-4o-mini');
  conv.messages.push({
    id: 'm_art',
    role: 'assistant',
    createdAt: 100,
    content: [
      '```html:demo.html',
      '<h1>Oi</h1>',
      '```',
      '![Arte](https://example.com/art.png)',
      '',
      ':::video',
      'title: Moana',
      'embedUrl: https://vidbox.to/embed/movie/277834',
      ':::',
    ].join('\n'),
  });
  const arts = extractArtifactsFromState([conv], []);
  assert.equal(arts.some((a) => a.kind === 'file' && a.title === 'demo.html'), true);
  assert.equal(arts.some((a) => a.kind === 'image' && a.title === 'Arte'), true);
  assert.equal(
    arts.some((a) => a.kind === 'video' && a.title === 'Moana' && a.url === 'https://vidbox.to/embed/movie/277834'),
    true
  );
});

test('markdown parser handles audio cards, HLS audio routes, video embed/direct cards, named file artifacts, tables, and safe links', () => {
  const sample = [
    '# Música & Arquivo',
    '',
    ':::audio',
    'title: Believer',
    'artist: Imagine Dragons',
    'duration: 3:37',
    'ext: m4a',
    'url: /api/media/hls-audio?url=https%3A%2F%2Fcf-hls-media.sndcdn.com%2Fplaylist.m3u8',
    'downloadUrl: /api/media/hls-audio?url=https%3A%2F%2Fcf-hls-media.sndcdn.com%2Fplaylist.m3u8&download=1',
    ':::',
    '',
    ':::video',
    'title: Cyber City',
    'directUrl: https://pixeldrain.com/api/file/abc123',
    'embedUrl: https://vidbox.to/embed/movie/19995',
    'embedServers: Vidbox|https://vidbox.to/embed/movie/19995 ; VidFast|https://vidfast.vc/movie/19995',
    'url: /api/media/proxy?url=https%3A%2F%2Fexample.com%2Fcyber.mp4',
    ':::',
    '',
    '```html:index.html',
    '<h1>LOID AI</h1>',
    '```',
    '',
    '![Arte gerada](https://example.com/art.png)',
    '',
    '| Col A | Col B |',
    '| --- | --- |',
    '| 1 | 2 |',
  ].join('\n');

  const blocks = parseMarkdownBlocks(sample);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'audio');
  if (blocks[1].type === 'audio') {
    assert.equal(blocks[1].title, 'Believer');
    assert.equal(blocks[1].artist, 'Imagine Dragons');
    assert.equal(blocks[1].ext, 'm4a');
    assert.ok(blocks[1].url.startsWith('/api/media/hls-audio?'));
  }
  assert.equal(blocks[2].type, 'video');
  if (blocks[2].type === 'video') {
    assert.equal(blocks[2].directUrl, 'https://pixeldrain.com/api/file/abc123');
    assert.equal(blocks[2].embedUrl, 'https://vidbox.to/embed/movie/19995');
    assert.equal(blocks[2].embedServers?.length, 2);
  }
  assert.equal(blocks[3].type, 'file');
  if (blocks[3].type === 'file') {
    assert.equal(blocks[3].filename, 'index.html');
    assert.equal(blocks[3].language, 'html');
  }
  assert.equal(blocks[4].type, 'image');
  assert.equal(blocks[5].type, 'table');

  const inline = tokenizeInline('Veja [xss](javascript:alert(1)) e [ok](https://openai.com)');
  assert.equal(inline.some((t) => t.type === 'link' && t.href.startsWith('javascript:')), false);
  assert.equal(inline.some((t) => t.type === 'link' && t.href === 'https://openai.com'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('/api/media/hls-audio?url=https%3A%2F%2Fexample.com%2Fp.m3u8'), true);
});

test('isAllowedMediaProxyTarget enforces strict SSRF protection against private IPs and localhost', () => {
  assert.equal(isAllowedMediaProxyTarget('https://pixeldrain.com/api/file/test123'), true);
  assert.equal(isAllowedMediaProxyTarget('https://cf-hls-media.sndcdn.com/media/playlist.m3u8'), true);
  assert.equal(isAllowedMediaProxyTarget('http://localhost:3000/secret'), false);
  assert.equal(isAllowedMediaProxyTarget('http://127.0.0.1/admin'), false);
  assert.equal(isAllowedMediaProxyTarget('http://169.254.169.254/latest/meta-data'), false);
  assert.equal(isAllowedMediaProxyTarget('http://10.0.0.1/internal'), false);
  assert.equal(isAllowedMediaProxyTarget('http://172.16.0.1/internal'), false);
  assert.equal(isAllowedMediaProxyTarget('http://192.168.1.1/router'), false);
  assert.equal(isAllowedMediaProxyTarget('http://100.64.0.1/cgnat'), false);
  assert.equal(isAllowedMediaProxyTarget('http://[::1]/loopback'), false);
  assert.equal(isAllowedMediaProxyTarget('http://[::ffff:127.0.0.1]/mapped'), false);
  assert.equal(isAllowedMediaProxyTarget('http://2130706433/int-ip'), false);
  assert.equal(isAllowedMediaProxyTarget('http://0x7f000001/hex-ip'), false);
  assert.equal(isAllowedMediaProxyTarget('https://metadata.google.internal/computeMetadata/v1/'), false);
  assert.equal(isAllowedMediaProxyTarget('file:///etc/passwd'), false);
  assert.equal(isAllowedMediaProxyTarget('javascript:alert(1)'), false);
});

test('voiceAudio PCM16 round-trip and RMS calculation remain accurate', () => {
  const input = new Float32Array([0, 0.5, -0.5, 0.25, -0.25]);
  const b64 = float32ToPcm16Base64(input);
  const decoded = pcm16Base64ToFloat32(b64);
  assert.equal(decoded.length, input.length);
  for (let i = 0; i < input.length; i++) {
    assert.ok(Math.abs(decoded[i] - input[i]) < 0.001);
  }
  assert.ok(calculateRmsLevel(input) > 0.5);
  assert.equal(calculateRmsLevel(new Float32Array(0)), 0);
});

test('image keyword extraction and curated filtering block spam/off-topic photos', () => {
  const burgerQuery = extractVisualImageKeywords('crie um site de hamburgueria artesanal', 'site');
  assert.match(burgerQuery, /burger/i);

  const cafeQuery = extractVisualImageKeywords('site moderno de cafeteria artesanal', 'site');
  assert.match(cafeQuery, /coffee|cafe/i);

  assert.equal(isCleanCuratedImage('https://www.fao.org/images/logo.png', 'UN FAO logo'), false);
  assert.equal(isCleanCuratedImage('https://example.com/clipart-letter-f.png', 'Letter F clipart'), false);
  assert.equal(isCleanCuratedImage('https://example.com/bikini-model.jpg', 'Summer beach girl'), false);
  assert.equal(isCleanCuratedImage('https://musescore.com/static/score.png', 'Sheet music score'), false);
  assert.equal(
    isCleanCuratedImage('https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=900', 'Gourmet smash burger'),
    true
  );
});

test('repairIncompleteHtml closes truncated HTML and replaces placeholder images with curated assets', () => {
  const truncated =
    '<!DOCTYPE html><html><head><title>Burger House</title></head><body><main><img src="https://via.placeholder.com/600x400" alt="Burger"><section><h1>Smash Burger</h1>';
  const assets = [
    { url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=900', title: 'Burger 1', source: 'Pinterest' as const },
  ];
  const repaired = repairIncompleteHtml(truncated, 'site', assets);
  assert.match(repaired, /<\/body>/i);
  assert.match(repaired, /<\/html>/i);
  assert.equal(repaired.includes('via.placeholder.com'), false);
  assert.match(repaired, /images\.unsplash\.com\/photo-1568901346375/);
});

test('resilient website and game builders produce valid HTML5 for sites and 2D/3D/Pixel Art games', () => {
  const burgerAssets = [
    { url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=900', title: 'Burger Artesanal', source: 'Pinterest' as const },
    { url: 'https://images.unsplash.com/photo-1550547660-d9450f859349?w=900', title: 'Combo Smash', source: 'Google' as const },
  ];
  const siteHtml = buildResilientWebsiteHtml('site de hamburgueria artesanal', burgerAssets);
  assert.match(siteHtml, /<!DOCTYPE html>/i);
  assert.match(siteHtml, /<\/html>/i);
  assert.match(siteHtml, /images\.unsplash\.com\/photo-1568901346375/);
  assert.equal(isWebsiteHtmlArtifact('index.html', 'html', siteHtml), true);

  const game2d = buildResilientGameHtml('[2D Arcade] nave espacial');
  assert.equal(isPlayableGameArtifact('loid_game.html', 'html', game2d), true);
  assert.equal(detectGameDimensionTag(game2d, 'loid_game.html'), '2D');
  assert.equal(hasValidInlineScripts(game2d), true);

  const game3d = buildResilientGameHtml('[3D Three.js] corrida neon');
  assert.equal(isPlayableGameArtifact('loid_game.html', 'html', game3d), true);
  assert.equal(detectGameDimensionTag(game3d, 'loid_game.html'), '3D');
  assert.equal(hasValidInlineScripts(game3d), true);

  const gamePixel = buildResilientGameHtml('[Pixel Art] plataforma retro');
  assert.equal(isPlayableGameArtifact('loid_game.html', 'html', gamePixel), true);
  assert.equal(detectGameDimensionTag(gamePixel, 'loid_game.html'), 'Pixel Art');
  assert.equal(hasValidInlineScripts(gamePixel), true);

  assert.equal(hasValidInlineScripts(siteHtml), true);
});

test('Core -=-n-- newline unescaping and JS syntax validation block corrupted HTML/JS output', () => {
  const escaped = {
    success: true,
    answer: '```html:index.html-=-n--<!DOCTYPE html>-=-n--<html><body><script>const x = 1;</script></body></html>-=-n--```',
  };
  const decoded = extractObitoTechReply(escaped);
  assert.equal(decoded.includes('--<!DOCTYPE'), false);
  assert.match(decoded, /<!DOCTYPE html>\n<html>/);

  const brokenDashHtml = '<!DOCTYPE html>\n--<html>\n--<body>\n<canvas></canvas><script>--const x = 1;</script></body></html>'.padEnd(550, ' ');
  assert.equal(hasLeadingDoubleDashCorruption(brokenDashHtml), true);
  assert.equal(hasValidInlineScripts(brokenDashHtml), false);
  assert.equal(isValidGameForgeResponse(brokenDashHtml), false);

  const truncatedJsSite = '<!DOCTYPE html><html><body><section><h1>Loja</h1></section><script>let bg = 1; bg.x =</script></body></html>'.padEnd(550, ' ');
  assert.equal(hasValidInlineScripts(truncatedJsSite), false);
  assert.equal(isValidWebsiteBuilderResponse(truncatedJsSite), false);
});

test('site hosting path parsing, client storage merge, and anti-flash preview helpers work reliably', () => {
  assert.equal(extractSiteSlugFromPath('/s/aurora-cafe'), 'aurora-cafe');
  assert.equal(extractSiteSlugFromPath('/s/Cafeteria%20Aurora/'), 'cafeteria-aurora');
  assert.equal(extractSiteSlugFromPath('/api/sites'), null);
  assert.equal(sanitizeClientSlug('Aurora Café 2026!'), 'aurora-cafe-2026');

  const notFound = renderSiteNotFoundHtml('aurora-cafe');
  assert.match(notFound, /\/s\/aurora-cafe/);
  assert.match(notFound, /Voltar ao LOID Studios/);

  const rawSite = '<!DOCTYPE html><html><head><title>Teste</title></head><body><h1>Oi</h1></body></html>';
  const prepared = prepareHostedSiteHtml(rawSite, 'Teste');
  assert.match(prepared, /loid-site-base/);

  const srcDoc = buildPreviewSrcDoc(rawSite);
  assert.match(srcDoc, /loid-preview-anti-flash/);

  const parsedLocal = parseStoredPublishedSites(
    JSON.stringify([
      {
        slug: 'aurora-cafe',
        title: 'Aurora Local',
        html: '<h1>Aurora</h1>',
        url: '/s/aurora-cafe',
        createdAt: 10,
        updatedAt: 20,
      },
    ])
  );
  assert.equal(parsedLocal.length, 1);

  const merged = mergePublishedSiteLists(
    [
      {
        slug: 'aurora-cafe',
        title: 'Aurora Server',
        url: '/s/aurora-cafe',
        updatedAt: 30,
      },
      {
        slug: 'brasa-prime',
        title: 'Brasa Prime',
        url: '/s/brasa-prime',
        updatedAt: 25,
      },
    ],
    parsedLocal
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].slug, 'aurora-cafe');
  assert.equal(merged[0].title, 'Aurora Server');
  assert.equal(merged[0].html, '<h1>Aurora</h1>');

  const coffeeSite = buildResilientWebsiteHtml('site cafeteria artesanal', []);
  assert.match(coffeeSite, /loid-site-base/);
  assert.match(coffeeSite, /data:image\/svg\+xml/);
  assert.equal(hasValidInlineScripts(coffeeSite), true);
});

test('authSession validates email, phone, guest sessions, localStorage parsing, and autostart bypass', () => {
  const badEmail = validateEmailAuthInput('invalido');
  assert.equal(badEmail.ok, false);

  const okEmail = createEmailAuthSession('Iago.Oliveira@Example.COM', 'Iago Oliveira');
  assert.equal(okEmail.ok, true);
  if (okEmail.ok) {
    assert.equal(okEmail.session.method, 'email');
    assert.equal(okEmail.session.identifier, 'iago.oliveira@example.com');
    assert.equal(okEmail.session.displayName, 'Iago Oliveira');
  }

  const badPhone = validatePhoneAuthInput('12345');
  assert.equal(badPhone.ok, false);
  assert.equal(formatPhoneDisplay('11987654321'), '(11) 98765-4321');

  const okPhone = createPhoneAuthSession('(11) 98765-4321', '');
  assert.equal(okPhone.ok, true);
  if (okPhone.ok) {
    assert.equal(okPhone.session.method, 'phone');
    assert.equal(okPhone.session.identifier, '(11) 98765-4321');
    assert.equal(okPhone.session.displayName, 'LOID 4321');
  }

  const guest = createGuestAuthSession('');
  assert.equal(guest.method, 'guest');
  assert.equal(guest.displayName, 'Convidado');

  const reparsed = parseStoredAuthSession(JSON.stringify(guest));
  assert.ok(reparsed);
  assert.equal(reparsed?.method, 'guest');
  assert.equal(parseStoredAuthSession('{bad-json'), null);
  assert.equal(parseStoredAuthSession(JSON.stringify({ method: 'unknown', displayName: 'x' })), null);

  assert.equal(shouldBypassAuthGate('?autostart=1'), true);
  assert.equal(shouldBypassAuthGate('?foo=bar'), false);
});

test('Google auth session and Email+Password salted PBKDF2 registration & verification work securely', async () => {
  const googleSession = createGoogleAuthSession({
    uid: 'uid_google_123',
    email: 'Iago@Gmail.com',
    displayName: 'Iago Oliveira',
    photoUrl: 'https://lh3.googleusercontent.com/photo.jpg',
  });
  assert.equal(googleSession.method, 'google');
  assert.equal(googleSession.uid, 'uid_google_123');
  assert.equal(googleSession.identifier, 'iago@gmail.com');

  const reparsedGoogle = parseStoredAuthSession(JSON.stringify(googleSession));
  assert.equal(reparsedGoogle?.method, 'google');
  assert.equal(reparsedGoogle?.uid, 'uid_google_123');

  const shortPwd = validateEmailPasswordInput({
    email: 'user@loid.ai',
    password: '123',
    mode: 'login',
  });
  assert.equal(shortPwd.ok, false);

  const mismatchPwd = validateEmailPasswordInput({
    email: 'user@loid.ai',
    password: 'secret123',
    confirmPassword: 'other456',
    mode: 'register',
  });
  assert.equal(mismatchPwd.ok, false);

  const missingLogin = await loginLocalPasswordAccount([], {
    email: 'user@loid.ai',
    password: 'secret123',
  });
  assert.equal(missingLogin.ok, false);

  const reg = await registerLocalPasswordAccount([], {
    email: 'Iago@Loid.ai',
    password: 'secret123',
    confirmPassword: 'secret123',
    name: 'Iago',
  });
  assert.equal(reg.ok, true);
  if (!reg.ok) return;

  const reparsedAccounts = parseStoredLocalEmailAccounts(JSON.stringify(reg.nextAccounts));
  assert.equal(reparsedAccounts.length, 1);

  const dup = await registerLocalPasswordAccount(reparsedAccounts, {
    email: 'iago@loid.ai',
    password: 'secret123',
    confirmPassword: 'secret123',
  });
  assert.equal(dup.ok, false);

  const wrongPwdLogin = await loginLocalPasswordAccount(reparsedAccounts, {
    email: 'iago@loid.ai',
    password: 'wrong_password',
  });
  assert.equal(wrongPwdLogin.ok, false);

  const okLogin = await loginLocalPasswordAccount(reparsedAccounts, {
    email: 'iago@loid.ai',
    password: 'secret123',
  });
  assert.equal(okLogin.ok, true);
  if (okLogin.ok) {
    assert.equal(okLogin.session.method, 'email');
    assert.equal(okLogin.session.identifier, 'iago@loid.ai');
    assert.equal(okLogin.session.displayName, 'Iago');
  }
});

test('VIDEO_EMBED_SANDBOX blocks popups and top-frame redirects while allowing playback scripts', () => {
  assert.match(VIDEO_EMBED_SANDBOX, /allow-scripts/);
  assert.match(VIDEO_EMBED_SANDBOX, /allow-same-origin/);
  assert.equal(VIDEO_EMBED_SANDBOX.includes('allow-popups'), false);
  assert.equal(VIDEO_EMBED_SANDBOX.includes('allow-popups-to-escape-sandbox'), false);
  assert.equal(VIDEO_EMBED_SANDBOX.includes('allow-top-navigation'), false);
});

test('Public models, voices, system prompt, and sanitized catalog expose zero ObitoTech or OmegaTech labels', () => {
  const forbidden = /obito|omega/i;

  assert.equal(forbidden.test(LOID_CORE_IDENTITY), false);
  assert.equal(forbidden.test(BUILTIN_VOICE_CONFIG.providerName), false);

  for (const m of BUILTIN_AI_MODELS) {
    assert.equal(forbidden.test(m.name), false, `Model name leaked vendor: ${m.name}`);
    assert.equal(forbidden.test(m.providerLabel), false, `Provider label leaked vendor: ${m.providerLabel}`);
    assert.equal(forbidden.test(m.description), false, `Description leaked vendor: ${m.description}`);
  }

  for (const v of LOID_VOICES) {
    assert.equal(forbidden.test(v.label), false, `Voice label leaked vendor: ${v.label}`);
    assert.equal(forbidden.test(v.description), false, `Voice desc leaked vendor: ${v.description}`);
  }

  const sanitized = UNIFIED_CATALOG_ITEMS.map(sanitizePublicCatalogEndpoint);
  assert.equal(sanitized.length, UNIFIED_CATALOG_ITEMS.length);
  for (const ep of sanitized) {
    assert.ok(ep.source === 'core' || ep.source === 'neural');
    assert.equal(forbidden.test(ep.name), false, `Catalog name leaked vendor: ${ep.name}`);
    assert.equal(forbidden.test(ep.desc), false, `Catalog desc leaked vendor: ${ep.desc}`);
    for (const p of ep.params) {
      assert.equal(forbidden.test(p.h), false, `Catalog param hint leaked vendor: ${p.h}`);
    }
  }
});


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
import { parseMarkdownBlocks, tokenizeInline, isSafeHttpUrl } from './markdown';
import {
  buildAnthropicMessages,
  buildCompactTranscriptPrompt,
  buildOpenAIMessages,
  detectNaturalToolIntent,
  extractObitoTechReply,
  getAllAvailableModels,
  isBrokenAiResponse,
  parseCustomProviders,
  resolveBuiltinAiModel,
  resolveModeSpec,
  resolveSystemInstruction,
  validateAndNormalizeMessages,
} from '../../server/aiService';
import {
  BUILTIN_AI_MODELS,
  BUILTIN_VOICE_CONFIG,
  LOID_MODES,
  LOID_VOICES,
  OBITOTECH_CATALOG_ITEMS,
  OMEGATECH_CATALOG_ITEMS,
  UNIFIED_CATALOG_ITEMS,
} from '../../server/apisConfig';
import {
  calculateRmsLevel,
  float32ToPcm16Base64,
  pcm16Base64ToFloat32,
} from './voiceAudio';

test('Unified OmegaTech + ObitoTech catalog, Nano Banana, Veo, and male voices are configured without Pollinations or NSFW', () => {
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

test('extractObitoTechReply handles Duck OpenAI, OmegaTech answer, and filters tech failed', () => {
  assert.equal(
    extractObitoTechReply({ choices: [{ message: { content: 'Resposta Duck' } }] }),
    'Resposta Duck'
  );
  assert.equal(
    extractObitoTechReply({ status: true, result: { response: 'Oi! Tudo bem?' } }),
    'Oi! Tudo bem?'
  );
  assert.equal(
    extractObitoTechReply({ success: true, answer: 'Visão OmegaTech OK' }),
    'Visão OmegaTech OK'
  );
  assert.equal(
    extractObitoTechReply({ success: true, answer: 'tech failed' }),
    ''
  );
  assert.equal(extractObitoTechReply({ reply: 'Direto' }), 'Direto');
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
    ].join('\n'),
  });
  const arts = extractArtifactsFromState([conv], []);
  assert.equal(arts.some((a) => a.kind === 'file' && a.title === 'demo.html'), true);
  assert.equal(arts.some((a) => a.kind === 'image' && a.title === 'Arte'), true);
});

test('markdown parser handles audio cards, video cards, named file artifacts, tables, and safe links', () => {
  const sample = [
    '# Música & Arquivo',
    '',
    ':::audio',
    'title: Believer',
    'artist: Imagine Dragons',
    'duration: 3:37',
    'url: /api/media/proxy?url=https%3A%2F%2Fexample.com%2Fbeliever.mp3',
    ':::',
    '',
    ':::video',
    'title: Cyber City',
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
  }
  assert.equal(blocks[2].type, 'video');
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

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isBrokenAiResponse,
  stripProviderXmlAndArtifacts,
  stripRawManifestJson,
} from '../../server/upstreamResponse';
import { sanitizeClientChatOutput, parseMarkdownBlocks } from './markdown';
import { resolveHostedAssetResponse, type HostedSiteRecord } from '../../server/siteHosting';
import { buildAuthorialWebsiteFiles, buildStructuredSiteBrief } from '../../server/sitePipeline';
import {
  buildModularGameFiles,
  buildStructuredGameBrief,
  validateModularGameFiles,
} from '../../server/gamePipeline';
import { buildResilientGameHtml, hasValidInlineScripts } from '../../server/aiService';

test('stripProviderXmlAndArtifacts and sanitizeClientChatOutput strip full & orphaned provider XML while preserving code blocks', () => {
  const dirty = [
    'Aqui está a explicação com <Expansion term="telemetria">dados em tempo real</Expansion>.',
    'Trecho órfão term="telemetria">Transmissão sem fio dos sensores</Expansion> mantido.',
    '<Image agent="gen" prompt="hero"/>',
    '<Carousel><Video component_placeholder_id="youtube_video_0" title="Demo"/></Carousel>',
    '<ElicitationsGroup><Elicitation label="Continuar"/></ElicitationsGroup>',
    '```xml:sample.xml',
    '<Expansion term="keep">inside-code-fence</Expansion>',
    '```',
  ].join('\n');

  const serverClean = stripProviderXmlAndArtifacts(dirty);
  const serverOutsideFence = serverClean.split('```')[0];
  assert.match(serverOutsideFence, /dados em tempo real/);
  assert.match(serverOutsideFence, /Transmissão sem fio dos sensores/);
  assert.equal(serverOutsideFence.includes('<Expansion'), false);
  assert.equal(serverOutsideFence.includes('term="telemetria">'), false);
  assert.equal(serverOutsideFence.includes('</Expansion>'), false);
  assert.equal(serverOutsideFence.includes('<Image'), false);
  assert.equal(serverOutsideFence.includes('<Carousel'), false);
  assert.equal(serverOutsideFence.includes('component_placeholder_id'), false);
  assert.equal(serverOutsideFence.includes('<ElicitationsGroup'), false);
  assert.match(serverClean, /<Expansion term="keep">inside-code-fence<\/Expansion>/);

  const clientClean = sanitizeClientChatOutput(dirty);
  assert.match(clientClean, /dados em tempo real/);
  assert.match(clientClean, /Transmissão sem fio dos sensores/);
  assert.equal(clientClean.includes('term="telemetria">'), false);
  assert.equal(clientClean.includes('<ElicitationsGroup'), false);
  assert.match(clientClean, /<Expansion term="keep">inside-code-fence<\/Expansion>/);

  const blocks = parseMarkdownBlocks(dirty);
  const fileBlock = blocks.find((b) => b.type === 'file');
  assert.ok(fileBlock && fileBlock.type === 'file');
  assert.match(fileBlock.code, /<Expansion term="keep">/);
});

test('stripRawManifestJson removes un-fenced schemaVersion 1 manifest JSON and leaves prose intact', () => {
  const manifest = JSON.stringify(
    {
      schemaVersion: 1,
      projectType: 'site',
      modularArchitecture: true,
      files: [{ path: 'index.html', type: 'html' }],
    },
    null,
    2
  );
  const mixed = `Introdução limpa.\n\n${manifest}\n\nConclusão mantida.`;
  const cleaned = stripRawManifestJson(mixed);
  assert.match(cleaned, /Introdução limpa\./);
  assert.match(cleaned, /Conclusão mantida\./);
  assert.equal(cleaned.includes('"schemaVersion"'), false);
  assert.equal(cleaned.includes('"modularArchitecture"'), false);

  const clientCleaned = sanitizeClientChatOutput(mixed);
  assert.match(clientCleaned, /Introdução limpa\./);
  assert.match(clientCleaned, /Conclusão mantida\./);
  assert.equal(clientCleaned.includes('"schemaVersion"'), false);
});

test('isBrokenAiResponse catches conversational error apologies and XML-only payloads', () => {
  assert.equal(
    isBrokenAiResponse('I seem to be encountering an error. Can I try something else for you?'),
    true
  );
  assert.equal(
    isBrokenAiResponse("I'm having trouble responding right now."),
    true
  );
  assert.equal(isBrokenAiResponse('Não consigo responder agora, tente novamente.'), true);
  assert.equal(isBrokenAiResponse('Ocorreu um erro ao gerar o conteúdo.'), true);
  assert.equal(isBrokenAiResponse('<Image agent="x" /><Carousel></Carousel>'), true);
  assert.equal(
    isBrokenAiResponse('Claro! Aqui está um resumo objetivo sobre inteligência artificial.'),
    false
  );
});

test('Site pipeline produces distinct niche identities, fonts, textless hero backdrops, and no raw prompt echo', () => {
  const autoBrief = buildStructuredSiteBrief('cria um site de concessionária de carros esportivos de luxo');
  assert.equal(autoBrief.segment, 'automotive');
  assert.equal(autoBrief.heroArchetype, 'full-bleed-ember');
  assert.match(autoBrief.businessName, /Aurelia Motors/i);
  assert.match(autoBrief.displayFont, /Space Grotesk/i);

  const autoFiles = buildAuthorialWebsiteFiles(autoBrief, []);
  const autoIndex = autoFiles.find((f) => f.path === 'index.html')?.content || '';
  assert.match(autoIndex, /fonts\.googleapis\.com/i);
  assert.match(autoIndex, /Space\+Grotesk/i);
  const heroImgMatch = autoIndex.match(/<img[^>]+src="(data:image\/svg\+xml[^"]+)"/i);
  if (heroImgMatch) {
    const decodedSvg = decodeURIComponent(heroImgMatch[1]);
    assert.equal(/<text\b/i.test(decodedSvg), false, 'Full-bleed hero backdrop SVG must be textless');
  }

  const bakeryBrief = buildStructuredSiteBrief('site de padaria artesanal com pães de fermentação natural');
  assert.equal(bakeryBrief.segment, 'bakery');
  assert.match(bakeryBrief.displayFont, /Playfair Display/i);

  const dentalBrief = buildStructuredSiteBrief('site de clínica odontológica moderna');
  assert.equal(dentalBrief.segment, 'dental');
  assert.equal(dentalBrief.heroArchetype, 'clean-clinical');

  const saasBrief = buildStructuredSiteBrief('landing page SaaS de produtividade para equipes');
  assert.equal(saasBrief.segment, 'saas');
  assert.equal(saasBrief.heroArchetype, 'bento-tech');

  const generalPrompt = 'faz um site bem bonito e profissional para meu negócio incrível de velas aromáticas';
  const generalBrief = buildStructuredSiteBrief(generalPrompt);
  assert.equal(/faz um site|bem bonito/i.test(generalBrief.businessName), false);
  const generalIndex = buildAuthorialWebsiteFiles(generalBrief, []).find((f) => f.path === 'index.html')?.content || '';
  assert.equal(/faz um site/i.test(generalIndex.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || ''), false);
});

test('resolveHostedAssetResponse injects <base href="/s/:slug/"> on HTML and serves CSS with text/css', () => {
  const brief = buildStructuredSiteBrief('site de concessionária de carros esportivos');
  const files = buildAuthorialWebsiteFiles(brief, []);
  const indexHtml = files.find((f) => f.path === 'index.html')?.content || '';
  const record: HostedSiteRecord = {
    slug: 'qa-slug',
    title: brief.businessName,
    html: indexHtml,
    files: files.map((f) => ({ path: f.path, content: f.content, type: f.type })),
    entrypoint: 'index.html',
    createdAt: 1,
    updatedAt: 1,
  };

  const root = resolveHostedAssetResponse(record, '');
  assert.ok(root);
  assert.match(root.contentType, /text\/html/i);
  assert.match(root.content, /<base href="\/s\/qa-slug\/" \/>/i);

  const sobre = resolveHostedAssetResponse(record, 'sobre');
  assert.ok(sobre);
  assert.match(sobre.contentType, /text\/html/i);
  assert.match(sobre.content, /<base href="\/s\/qa-slug\/" \/>/i);

  const css = resolveHostedAssetResponse(record, 'assets/css/styles.css');
  assert.ok(css);
  assert.match(css.contentType, /text\/css/i);
});

test('Game pipeline routes 3D fighting prompt to APEX CLASH 3D (not racing) with valid standalone JS and mobile portrait camera', () => {
  const fightPrompt = 'cria um jogo 3D de luta com vários poderes e habilidades como chutes tapas e murros';
  const fightBrief = buildStructuredGameBrief(fightPrompt);
  assert.equal(fightBrief.genre, 'fighting-arena');
  assert.match(fightBrief.title, /APEX CLASH 3D/i);
  assert.equal(/NEON DRIFT/i.test(fightBrief.title), false);

  const fightFiles = buildModularGameFiles(fightPrompt);
  const validation = validateModularGameFiles(fightFiles);
  assert.equal(validation.ok, true, `Validation failed: ${validation.issues.join('; ')}`);

  const joined = fightFiles.map((f) => f.content).join('\n');
  for (const label of ['SOCO', 'CHUTE', 'TAPA', 'PODER', 'DEF']) {
    assert.ok(joined.includes(label), `Missing fighting control label: ${label}`);
  }
  assert.match(joined, /aspect\s*<\s*1/, 'Expected aspect-aware portrait mobile camera framing');

  const standaloneFightHtml = buildResilientGameHtml(fightPrompt);
  assert.match(standaloneFightHtml, /APEX CLASH 3D/i);
  assert.equal(/NEON DRIFT/i.test(standaloneFightHtml), false);
  assert.equal(hasValidInlineScripts(standaloneFightHtml), true, 'Standalone fighting HTML must have syntactically valid inline JS');
  assert.equal(/^\s*(import|export)\s/m.test(standaloneFightHtml.match(/<script[^>]*>([\s\S]*?)<\/script>/gi)?.pop() || ''), false);

  const raceBrief = buildStructuredGameBrief('cria um jogo 3D de corrida neon com turbo');
  assert.equal(raceBrief.genre, 'racing-3d');

  const puzzleBrief = buildStructuredGameBrief('cria um jogo de puzzle combinar blocos');
  assert.equal(puzzleBrief.genre, 'puzzle-match');
});

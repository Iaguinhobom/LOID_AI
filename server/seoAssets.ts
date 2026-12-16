export const ROBOTS_TXT_CONTENT = [
  'User-agent: *',
  'Allow: /',
  'Allow: /llms.txt',
  'Allow: /.well-known/ari.json',
  'Disallow: /api/',
  'Disallow: /s/',
  '',
  'Sitemap: https://loid-ai.my-loid.workers.dev/sitemap.xml',
  '',
].join('\n');

export const LLMS_TXT_CONTENT = [
  '# LOID AI',
  '',
  '> Plataforma web multimodal criada por Iago Oliveira com chat multi-modelo, geração de vídeo (Sora AI), geração de imagens, criação de sites e jogos ao vivo, síntese de voz neural e catálogo unificado de APIs sem chave.',
  '',
  '## Principais Recursos',
  '- Chat multimodal com leitura de arquivos, OCR e visão computacional',
  '- Roteamento dinâmico e failover honesto entre modelos ativos (GPT-5.4 Mini, Claude Haiku 4.5, Qwen 3.8 27B, Qwen Coder, GPT-OSS 120B/20B, Compound, WarmGPT)',
  '- Geração de vídeos com Sora AI gerenciada no servidor com player MP4 e download direto',
  '- Geração de imagens com AI Imagine e Nano Banana',
  '- LOID Studios para criação e hospedagem instantânea de sites e jogos HTML5 em `/s/:slug`',
  '- Central de APIs em Modo Simples (guiado por tarefa) e Modo Avançado (catálogo completo)',
  '- Conectores externos (GitHub, GitLab, Discord, Slack, Telegram, E-mail e outros)',
  '',
  '## Rotas Públicas & Descoberta',
  '- Aplicação principal: `/`',
  '- Catálogo público de APIs: `/api/catalog`',
  '- Manifesto ARI: `/.well-known/ari.json`',
  '- Mapa do site: `/sitemap.xml`',
  '',
].join('\n');

export function buildSitemapXml(origin = 'https://loid-ai.my-loid.workers.dev'): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const lastmod = '2026-12-15';
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    '  <url>',
    `    <loc>${cleanOrigin}/</loc>`,
    `    <lastmod>${lastmod}</lastmod>`,
    '    <changefreq>weekly</changefreq>',
    '    <priority>1.0</priority>',
    '  </url>',
    '  <url>',
    `    <loc>${cleanOrigin}/llms.txt</loc>`,
    `    <lastmod>${lastmod}</lastmod>`,
    '    <changefreq>monthly</changefreq>',
    '    <priority>0.6</priority>',
    '  </url>',
    '</urlset>',
    '',
  ].join('\n');
}

export function buildAriManifestJson(origin = 'https://loid-ai.my-loid.workers.dev'): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const manifest = {
    uri: `${cleanOrigin}/.well-known/ari.json`,
    version: '1.0',
    name: 'LOID AI',
    creator: 'Iago Oliveira',
    description:
      'Agentic Rights Identifier manifest for LOID AI multimodal web platform and public API gateway.',
    rights: {
      aiIndexing: 'allow',
      aiAttribution: 'required',
      attributionName: 'LOID AI · Iago Oliveira',
      attributionUrl: `${cleanOrigin}/`,
      privateUserContent: 'disallow',
    },
    links: [
      {
        rel: 'self',
        href: `${cleanOrigin}/.well-known/ari.json`,
        type: 'application/json',
      },
      {
        rel: 'alternate',
        href: `${cleanOrigin}/llms.txt`,
        type: 'text/plain',
      },
      {
        rel: 'canonical',
        href: `${cleanOrigin}/`,
        type: 'text/html',
      },
      {
        rel: 'sitemap',
        href: `${cleanOrigin}/sitemap.xml`,
        type: 'application/xml',
      },
    ],
  };
  return JSON.stringify(manifest, null, 2);
}

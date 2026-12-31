/**
 * Estúdio em equipe: uma IA planeja, várias constroem em paralelo e a melhor versão vence.
 * Os prompts são curtos de propósito: várias APIs recebem o texto pela URL e cortam o excesso.
 */
export type ForgeKind = 'site' | 'game';
export type ForgeCall = (modelId: string, prompt: string, timeoutMs: number) => Promise<string>;

export const FORGE_BUILDERS = [
  'omega-qwen3-coder',
  'gpt-5.4-mini',
  'claude-haiku-5-5',
  'qwen-coder',
  'gpt-oss-120b',
  'omega-claude',
  'omega-gpt-4o-mini',
];

const RULES: Record<ForgeKind, string> = {
  site: 'Site completo e exclusivo, nada genérico: identidade visual própria do tema (cores, fontes Google), hero marcante com foto, menu mobile, TODAS as seções e funções pedidas funcionando em JavaScript (ex.: cardápio com categorias, carrinho e total), animações ao rolar, textos reais em português, perfeito em 360px. Marcas famosas servem só de inspiração: use nome e arte próprios.',
  game: 'Jogo completo e jogável do GÊNERO PEDIDO (nunca troque por outro): mecânicas principais do pedido, menu inicial, HUD, progressão, partículas, som via WebAudio, controles de toque na tela E teclado, reiniciar. 2D em canvas; para 3D use https://unpkg.com/three@0.160.0/build/three.min.js. Jogo famoso serve de referência de mecânica: use nome e arte próprios.',
};

export function extractForgeHtml(reply: string): string | null {
  const start = reply.search(/<!doctype html|<html[\s>]/i);
  const end = reply.toLowerCase().lastIndexOf('</html>');
  if (start < 0 || end <= start) return null;
  return reply.slice(start, end + 7);
}

const STOP = new Set(
  'para como com uma um que dos das faça faca crie criar fazer site jogo igual igualmente mesmo mesma coisas pegue referências referencias internet premium tipo cada nome desing design pixel art'.split(' ')
);

export function scoreForgeHtml(html: string, kind: ForgeKind, request: string): number {
  const count = (re: RegExp) => (html.match(re) || []).length;
  if (html.length < (kind === 'game' ? 2500 : 3000)) return 0;
  if (count(/<script\b/gi) !== count(/<\/script>/gi)) return 0;
  if (kind === 'game' && !/requestAnimationFrame|setAnimationLoop/.test(html)) return 0;
  if (/lorem ipsum/i.test(html)) return 0;
  // Site sem estilo embutido sai como texto solto: recusado.
  const css = (html.match(/<style[^>]*>[\s\S]*?<\/style>/gi) || []).join('').length;
  if (kind === 'site' && css < 1500 && !/cdn\.tailwindcss\.com/.test(html)) return 0;

  const words = [...new Set(request.toLowerCase().match(/[\p{L}]{4,}/gu) || [])].filter((w) => !STOP.has(w));
  const lower = html.toLowerCase();
  const coverage = words.length ? words.filter((w) => lower.includes(w.slice(0, 6))).length / words.length : 1;

  const checks =
    kind === 'site'
      ? [/@media/, /@keyframes|transition:/, /addEventListener|onclick/, /<nav\b/i, /IntersectionObserver/, /<img\b/i, /<footer\b/i, /<form\b|carrinho|cart/i]
      : [/touchstart|pointerdown/, /keydown/, /AudioContext/, /restart|reiniciar|jogar novamente/i, /particle|particula|partícula/i, /score|pontos|vida|invent/i, /level|fase|nivel|nível|wave|onda/i, /collision|colis|raycast|intersect/i];

  return (
    Math.min(html.length, 40000) / 1000 +
    checks.filter((re) => re.test(html)).length * 5 +
    Math.min(count(/function\b|=>/g), 60) / 4 +
    coverage * 30
  );
}

/** Espera os construtores; depois do primeiro bom resultado dá só mais um tempo aos demais. */
async function race(jobs: Promise<void>[], hasGood: () => boolean, graceMs: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let release!: () => void;
  const enough = new Promise<void>((resolve) => (release = resolve));
  const watched = jobs.map((job) =>
    job.then(() => {
      if (hasGood() && !timer) timer = setTimeout(release, graceMs);
    })
  );
  await Promise.race([Promise.all(watched), enough]);
  if (timer) clearTimeout(timer);
}

export async function forgeProject(input: {
  kind: ForgeKind;
  request: string;
  imageUrls: string[];
  modelIds: string[];
  call: ForgeCall;
}): Promise<{ html: string; builder: string; planner?: string; tried: number; score: number } | null> {
  const { kind, call, modelIds } = input;
  const request = input.request.replace(/^\/\S+\s*/, '').slice(0, 900);

  let plan = '';
  let planner: string | undefined;
  for (const id of ['claude-haiku-5-5', 'gpt-5.4-mini', 'omega-gpt-4o-mini'].filter((m) => modelIds.includes(m))) {
    const reply = await call(
      id,
      `Você é diretor criativo. Planeje em até 900 caracteres, em tópicos, um ${kind === 'site' ? 'site' : 'jogo web'} excelente para o pedido: "${request}". Inclua nome, paleta, ${kind === 'site' ? 'seções e interações' : 'mecânicas, controles e progressão'}. Só o plano.`,
      12000
    ).catch(() => '');
    if (reply.length > 80) {
      plan = reply.slice(0, 1000);
      planner = id;
      break;
    }
  }

  const images = kind === 'site' ? input.imageUrls.slice(0, 5).filter((u) => u.length < 200) : [];
  const prompt = [
    `Pedido do cliente: "${request}"`,
    plan && `Plano:\n${plan}`,
    `Regras: ${RULES[kind]}`,
    images.length ? `Fotos reais para usar:\n${images.join('\n')}` : '',
    'Responda SOMENTE com um único arquivo HTML completo (CSS completo dentro de <style> no <head>, nunca em arquivo separado; JS dentro), começando em <!DOCTYPE html> e terminando em </html>.',
  ]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 3400);

  let best: { html: string; builder: string; score: number } | null = null;
  let tried = 0;
  const build = async (id: string) => {
    tried++;
    const html = extractForgeHtml(await call(id, prompt, 45000).catch(() => ''));
    if (!html) return;
    const score = scoreForgeHtml(html, kind, request);
    if (score > 0 && (!best || score > best.score)) best = { html, builder: id, score };
  };

  const team = FORGE_BUILDERS.filter((id) => modelIds.includes(id));
  await race(team.slice(0, 4).map(build), () => best !== null, 12000);
  // Ninguém entregou: a segunda equipe tenta
  if (!best) await race(team.slice(4).map(build), () => best !== null, 5000);

  const winner = best as { html: string; builder: string; score: number } | null;
  return winner ? { ...winner, planner, tried } : null;
}

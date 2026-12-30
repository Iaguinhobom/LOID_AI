import { chromium, devices } from 'playwright';
import fs from 'node:fs';
const base = 'http://127.0.0.1:8787';
fs.mkdirSync('shots', { recursive: true });
const out = [];
const call = async (name, method, path, pass, body) => {
  const headers = { 'content-type': 'application/json', ...(pass ? { 'x-loid-password': pass } : {}) };
  const r = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
  out.push(`${name}: ${r.status} ${(await r.text()).slice(0, 160)}`);
};
const site = { slug: 'teste-ci', title: 'Teste', html: '<!doctype html><html><head><title>t</title></head><body><h1>ola</h1></body></html>' };
await call('criar', 'POST', '/api/sites', '', site);
await call('sobrescrever sem senha', 'POST', '/api/sites', '', site);
await call('sobrescrever com senha', 'POST', '/api/sites', 'segredo', site);
await call('renomear sem senha', 'PATCH', '/api/sites/teste-ci', '', { title: 'x' });
await call('apagar senha errada', 'DELETE', '/api/sites/teste-ci', 'errada');
await call('ver pagina', 'GET', '/s/teste-ci');
await call('apagar com senha', 'DELETE', '/api/sites/teste-ci', 'segredo');
await call('health', 'GET', '/api/health');
const browser = await chromium.launch();
const page = await (await browser.newContext(devices['Pixel 7'])).newPage();
page.on('pageerror', (e) => out.push('ERRO JS: ' + e.message));
await page.goto(base, { waitUntil: 'load', timeout: 60000 }).catch((e) => out.push('goto: ' + e.message));
await page.waitForTimeout(2500);
const shot = (n) => page.screenshot({ path: `shots/${n}.png` });
await page.getByText('Entrar como Convidado agora').click({ timeout: 8000 }).catch((e) => out.push('convidado: ' + e.message.split('\n')[0]));
await page.waitForTimeout(2000);
await shot('1-inicio');
out.push('largura: ' + (await page.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`)));
const tryStep = async (n, fn) => { try { await fn(); await page.waitForTimeout(900); await shot(n); } catch (e) { out.push(n + ': ' + e.message.split('\n')[0]); } };
await tryStep('2-digitando', () => page.fill('#loid-composer-input', 'Olá LOID', { timeout: 5000 }));
await tryStep('3-menu', () => page.click('[aria-label="Abrir barra lateral"]', { timeout: 5000 }));
await page.click('[aria-label="Fechar barra lateral"]', { timeout: 3000 }).catch(() => page.mouse.click(400, 400));
await page.waitForTimeout(600);
await tryStep('4-studios', () => page.click('nav button[aria-label="Studios"]', { timeout: 5000 }));
await tryStep('5-artefatos', () => page.click('nav button[aria-label="Artefatos"]', { timeout: 5000 }));
await tryStep('6-nova', async () => { await page.click('header [aria-label="Nova conversa"]', { timeout: 5000 }); await page.click('nav button[aria-label="Chat"]', { timeout: 5000 }); });
out.push('seletor: ' + (await page.locator('#header-model-select').first().innerText().catch(() => '?')));
await tryStep('7-conversa', async () => { await page.fill('#loid-composer-input', 'Responda apenas: oi, tudo certo', { timeout: 5000 }); await page.click('[aria-label="Enviar mensagem"]', { timeout: 5000 }); await page.waitForTimeout(25000); });
await browser.close();

// --- Teste real de geração (Website/Game Forge) contra as APIs sem chave de verdade ---
const genChat = async (label, prompt, timeoutMs) => {
  const started = Date.now();
  try {
    const r = await fetch(base + '/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({ stream: false, messages: [{ role: 'user', content: prompt }] }),
    });
    const data = await r.json().catch(() => null);
    const elapsed = Date.now() - started;
    if (!data || typeof data.content !== 'string') {
      out.push(`${label}: status=${r.status} SEM CONTEUDO (${elapsed}ms) ${JSON.stringify(data).slice(0, 300)}`);
      return;
    }
    const content = data.content;
    fs.writeFileSync(`shots/${label}.txt`, content);
    const leaked = /<\/?(?:Elicitation|ElicitationsGroup|ToolCall|FunctionCall|Observation|Thinking|AgentAction)\b/i.test(content);
    const generic = /Pronto para atender você|Atendimento Essencial/i.test(content);
    const hasHtmlDoc = /<!doctype html>/i.test(content) || /```html/i.test(content);
    out.push(
      `${label}: status=${r.status} tempo=${elapsed}ms providerId=${data.providerId} fallbackUsed=${data.fallbackUsed} tamanho=${content.length} ` +
      `tem_html=${hasHtmlDoc} vazamento=${leaked} texto_generico=${generic}`
    );
  } catch (e) {
    out.push(`${label}: ERRO ${e.message.split('\n')[0]} (${Date.now() - started}ms)`);
  }
};

await genChat('gen-site', 'Crie um site moderno e bonito para uma loja de bicicletas chamada Pedal Prime', 100000);
await genChat('gen-jogo', 'Crie um jogo de luta 3D com soco, chute e poder especial', 100000);

fs.writeFileSync('shots/resultado.txt', out.join('\n'));

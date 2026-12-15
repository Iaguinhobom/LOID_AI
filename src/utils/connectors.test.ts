import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONNECTOR_CATALOG,
  parseStoredConnectorStates,
  buildSafeConnectorsPromptContext,
  buildWhatsAppQuickUrl,
  buildMailtoQuickUrl,
  type ConnectorConnectionState,
} from './connectors';
import { executeConnectorAction } from '../../server/aiService';

test('Connectors Catalog defines exactly 15 unique useful connectors', () => {
  assert.equal(CONNECTOR_CATALOG.length, 15, 'Must have exactly 15 connectors');
  const ids = new Set(CONNECTOR_CATALOG.map((c) => c.id));
  assert.equal(ids.size, 15, 'All connector IDs must be unique');

  // Verify key connectors are present
  assert.ok(ids.has('github'), 'GitHub connector present');
  assert.ok(ids.has('gitlab'), 'GitLab connector present');
  assert.ok(ids.has('gitea'), 'Gitea/Other Gits connector present');
  assert.ok(ids.has('whatsapp'), 'WhatsApp connector present');
  assert.ok(ids.has('email'), 'Email connector present');
  assert.ok(ids.has('discord'), 'Discord connector present');
  assert.ok(ids.has('telegram'), 'Telegram connector present');
  assert.ok(ids.has('slack'), 'Slack connector present');
  assert.ok(ids.has('notion'), 'Notion connector present');
  assert.ok(ids.has('cloudflare'), 'Cloudflare Workers connector present');
  assert.ok(ids.has('vercel-netlify'), 'Vercel / Netlify connector present');
  assert.ok(ids.has('http-webhook'), 'HTTP Webhook connector present');
});

test('parseStoredConnectorStates loads valid JSON and provides clean fallback', () => {
  const emptyParsed = parseStoredConnectorStates(null);
  assert.ok(emptyParsed.github, 'Defaults are populated');
  assert.equal(emptyParsed.github.connected, false);

  const sampleState: Record<string, ConnectorConnectionState> = {
    github: {
      id: 'github',
      connected: true,
      fields: { username: 'testuser', repo: 'testuser/my-repo' },
      updatedAt: 123456789,
    },
  };
  const parsed = parseStoredConnectorStates(JSON.stringify(sampleState));
  assert.equal(parsed.github.connected, true);
  assert.equal(parsed.github.fields?.username, 'testuser');
  assert.equal(parsed.github.fields?.repo, 'testuser/my-repo');
});

test('buildSafeConnectorsPromptContext redacts secret tokens and exposes safe repo/ids', () => {
  const sampleState: Record<string, ConnectorConnectionState> = {
    github: {
      id: 'github',
      connected: true,
      fields: { username: 'octocat', repo: 'octocat/demo', token: 'ghp_secret_token_12345' },
    },
    whatsapp: {
      id: 'whatsapp',
      connected: true,
      fields: { phone: '+5511999998888', recipient: '+5511988887777' },
    },
    discord: {
      id: 'discord',
      connected: true,
      fields: { webhookUrl: 'https://discord.com/api/webhooks/123/xyz_secret' },
    },
  };

  const context = buildSafeConnectorsPromptContext(sampleState);
  assert.ok(context.includes('GitHub'), 'Mentions GitHub');
  assert.ok(context.includes('octocat/demo'), 'Exposes public repo');
  assert.ok(!context.includes('ghp_secret_token_12345'), 'Never exposes raw GitHub token');
  assert.ok(!context.includes('xyz_secret'), 'Never exposes raw webhook secret in prompt');
});

test('buildWhatsAppQuickUrl and buildMailtoQuickUrl build accurate deep links', () => {
  const waUrl = buildWhatsAppQuickUrl('+55 (11) 99999-8888', 'Oi LOID');
  assert.ok(waUrl.startsWith('https://wa.me/5511999998888'));
  assert.ok(waUrl.includes('Oi') && waUrl.includes('LOID'));

  const mailUrl = buildMailtoQuickUrl('contato@exemplo.com', 'Teste');
  assert.ok(mailUrl.startsWith('mailto:contato@exemplo.com?subject=Teste'));
});

test('executeConnectorAction validates safe URLs and handles test actions gracefully', async () => {
  // Test safe validation error on missing fields
  const emptyRes = await executeConnectorAction({
    connectorId: 'github',
    action: 'test',
    fields: {},
  });
  assert.equal(emptyRes.ok, false);
  assert.ok(emptyRes.message.includes('Informe usuário ou repositório'));

  // Test SSRF prevention on webhook
  const ssrfRes = await executeConnectorAction({
    connectorId: 'http-webhook',
    action: 'test',
    fields: { webhookUrl: 'http://127.0.0.1:3000/internal' },
  });
  assert.equal(ssrfRes.ok, false);
  assert.ok(ssrfRes.message.includes('bloqueada por segurança'));
});

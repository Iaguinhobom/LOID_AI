import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONNECTOR_CATALOG,
  buildMailtoQuickUrl,
  buildSafeConnectorsPromptContext,
  buildWhatsAppQuickUrl,
  createDefaultConnectorStates,
  parseStoredConnectorStates,
  stripConnectorSecrets,
  validateConnectorFields,
  type ConnectorConnectionState,
} from './connectors';
import { executeConnectorAction } from '../../server/aiService';
import {
  consumePendingOAuthState,
  createOAuthAuthorizationRequest,
  getMergedFieldsWithVaultSecrets,
  isSafeConnectorExternalUrl,
  resolveVaultSession,
  saveConnectorCredentialsToVault,
} from '../../server/connectorVault';

test('Connectors Catalog defines exactly 15 unique useful connectors', () => {
  assert.equal(CONNECTOR_CATALOG.length, 15, 'Must have exactly 15 connectors');
  const ids = new Set(CONNECTOR_CATALOG.map((c) => c.id));
  assert.equal(ids.size, 15, 'All connector IDs must be unique');

  assert.ok(ids.has('github'));
  assert.ok(ids.has('gitlab'));
  assert.ok(ids.has('gitea'));
  assert.ok(ids.has('whatsapp'));
  assert.ok(ids.has('email'));
  assert.ok(ids.has('discord'));
  assert.ok(ids.has('telegram'));
  assert.ok(ids.has('slack'));
  assert.ok(ids.has('google-drive'));
  assert.ok(ids.has('notion'));
  assert.ok(ids.has('trello'));
  assert.ok(ids.has('cloudflare'));
  assert.ok(ids.has('vercel-netlify'));
  assert.ok(ids.has('firebase'));
  assert.ok(ids.has('http-webhook'));
});

test('createDefaultConnectorStates never pre-marks firebase as blindly connected', () => {
  const defaults = createDefaultConnectorStates();
  assert.equal(defaults.firebase.connected, false);
  assert.equal(defaults.firebase.enabled, false);
  assert.equal(defaults.firebase.authStatus, 'disconnected');
});

test('parseStoredConnectorStates & stripConnectorSecrets scrub all secrets from localStorage data', () => {
  const legacyMaliciousOrSecretStorage = JSON.stringify({
    github: {
      id: 'github',
      connected: true,
      enabled: true,
      fields: {
        username: 'Iaguinhobom',
        repo: 'Iaguinhobom/LOID_AI',
        token: 'ghp_SUPER_SECRET_SHOULD_BE_STRIPPED',
      },
      lastTestedAt: Date.now(),
    },
    telegram: {
      id: 'telegram',
      connected: true,
      fields: {
        botToken: '123456789:ABCDEF1234567890_secret_bot',
        chatId: '@meucanal',
      },
      lastTestedAt: Date.now(),
    },
    discord: {
      id: 'discord',
      connected: true,
      fields: {
        webhookUrl: 'https://discord.com/api/webhooks/12345/secret_hook_token',
      },
      lastTestedAt: Date.now(),
    },
  });

  const parsed = parseStoredConnectorStates(legacyMaliciousOrSecretStorage);
  assert.equal(parsed.github.fields.username, 'Iaguinhobom');
  assert.equal(parsed.github.fields.token, undefined);
  assert.ok(parsed.github.secretConfiguredKeys?.includes('token'));

  assert.equal(parsed.telegram.fields.botToken, undefined);
  assert.equal(parsed.telegram.fields.chatId, '@meucanal');

  assert.equal(parsed.discord.fields.webhookUrl, undefined);

  const stripped = stripConnectorSecrets(parsed);
  const serialized = JSON.stringify(stripped);
  assert.ok(!serialized.includes('ghp_SUPER_SECRET'));
  assert.ok(!serialized.includes('ABCDEF1234567890_secret_bot'));
  assert.ok(!serialized.includes('secret_hook_token'));
});

test('validateConnectorFields accepts vault-backed secretConfiguredKeys without exposing secret', () => {
  const telegramDef = CONNECTOR_CATALOG.find((c) => c.id === 'telegram')!;
  const resMissing = validateConnectorFields(telegramDef, { chatId: '@canal' }, []);
  assert.equal(resMissing.ok, false);

  const resBacked = validateConnectorFields(telegramDef, { chatId: '@canal' }, ['botToken']);
  assert.equal(resBacked.ok, true);
});

test('buildSafeConnectorsPromptContext redacts secret tokens and exposes safe repo/ids', () => {
  const sampleState = createDefaultConnectorStates();
  sampleState.github = {
    id: 'github',
    connected: true,
    enabled: true,
    authStatus: 'verified',
    fields: { username: 'octocat', repo: 'octocat/demo', token: 'ghp_secret_token_12345' },
  };
  sampleState.discord = {
    id: 'discord',
    connected: true,
    enabled: true,
    authStatus: 'verified',
    fields: { webhookUrl: 'https://discord.com/api/webhooks/123/xyz_secret' },
  };

  const context = buildSafeConnectorsPromptContext(sampleState);
  assert.ok(context.includes('GitHub'));
  assert.ok(context.includes('octocat/demo'));
  assert.ok(!context.includes('ghp_secret_token_12345'));
  assert.ok(!context.includes('xyz_secret'));
});

test('buildWhatsAppQuickUrl and buildMailtoQuickUrl build accurate deep links', () => {
  const waUrl = buildWhatsAppQuickUrl('+55 (11) 99999-8888', 'Oi LOID');
  assert.ok(waUrl.startsWith('https://wa.me/5511999998888'));
  assert.ok(waUrl.includes('Oi') && waUrl.includes('LOID'));

  const mailUrl = buildMailtoQuickUrl('contato@exemplo.com', 'Teste');
  assert.ok(mailUrl.startsWith('mailto:contato@exemplo.com?subject=Teste'));
});

test('executeConnectorAction enforces SSRF, honest unverified statuses, and confirmation on sends', async () => {
  const ssrfRes = await executeConnectorAction({
    connectorId: 'http-webhook',
    action: 'test',
    fields: { url: 'http://127.0.0.1:3000/internal' },
  });
  assert.equal(ssrfRes.ok, false);
  assert.ok(ssrfRes.message.includes('bloqueada por segurança'));

  // Vercel deploy hook now reads fields.hookUrl cleanly and does NOT fire POST on test
  const vercelTest = await executeConnectorAction({
    connectorId: 'vercel-netlify',
    action: 'test',
    fields: { hookUrl: 'https://api.vercel.com/v1/integrations/deploy/prj_demo/hook123' },
  });
  assert.equal(vercelTest.ok, true);
  assert.equal(vercelTest.authStatus, 'configured_untested');

  // Sending Vercel deploy without confirmed: true requires confirmation (409)
  const vercelUnconfirmedSend = await executeConnectorAction({
    connectorId: 'vercel-netlify',
    action: 'send',
    fields: { hookUrl: 'https://api.vercel.com/v1/integrations/deploy/prj_demo/hook123' },
    confirmed: false,
  });
  assert.equal(vercelUnconfirmedSend.ok, false);
  assert.equal(vercelUnconfirmedSend.status, 409);
  assert.equal(vercelUnconfirmedSend.requiresConfirmation, true);

  // Google Drive with link only reports configured_untested, never fake verified
  const driveRef = await executeConnectorAction({
    connectorId: 'google-drive',
    action: 'test',
    fields: { folderUrl: 'https://drive.google.com/drive/folders/1abc' },
  });
  assert.equal(driveRef.ok, true);
  assert.equal(driveRef.authStatus, 'configured_untested');
});

test('Server ConnectorVault keeps secrets out of public snapshots and protects OAuth state/SSRF', () => {
  assert.equal(isSafeConnectorExternalUrl('https://api.github.com/user'), true);
  assert.equal(isSafeConnectorExternalUrl('http://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafeConnectorExternalUrl('http://localhost:3000/api'), false);

  const session = resolveVaultSession(undefined);
  const publicSnap = saveConnectorCredentialsToVault(session.sessionId, {
    connectorId: 'github',
    fields: { username: 'Iaguinhobom', token: 'ghp_server_only_secret_value' },
  });
  assert.ok(publicSnap);
  assert.equal(publicSnap.fields.username, 'Iaguinhobom');
  assert.equal(publicSnap.fields.token, undefined);
  assert.ok(publicSnap.secretConfiguredKeys.includes('token'));

  const mergedForServer = getMergedFieldsWithVaultSecrets(session.sessionId, 'github', {});
  assert.equal(mergedForServer.token, 'ghp_server_only_secret_value');

  // When OAuth env vars aren't configured locally, honestly returns oauthConfigured: false + callbackUrl
  const prevId = process.env['GITHUB_CLIENT_ID'];
  const prevSec = process.env['GITHUB_CLIENT_SECRET'];
  delete process.env['GITHUB_CLIENT_ID'];
  delete process.env['GITHUB_CLIENT_SECRET'];
  const missingOAuth = createOAuthAuthorizationRequest('github', session.sessionId);
  assert.equal(missingOAuth.ok, false);
  assert.equal(missingOAuth.oauthConfigured, false);

  process.env['GITHUB_CLIENT_ID'] = 'test_client_id';
  process.env['GITHUB_CLIENT_SECRET'] = 'test_client_secret';
  const validOAuth = createOAuthAuthorizationRequest('github', session.sessionId);
  assert.equal(validOAuth.ok, true);
  if (validOAuth.ok) {
    const stateParam = new URL(validOAuth.url).searchParams.get('state') || undefined;
    assert.equal(consumePendingOAuthState(stateParam, 'wrong_nonce'), null);
    // Clean up restored env vars
  }
  if (prevId === undefined) delete process.env['GITHUB_CLIENT_ID'];
  else process.env['GITHUB_CLIENT_ID'] = prevId;
  if (prevSec === undefined) delete process.env['GITHUB_CLIENT_SECRET'];
  else process.env['GITHUB_CLIENT_SECRET'] = prevSec;
});

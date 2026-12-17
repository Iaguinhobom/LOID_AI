import assert from 'node:assert/strict';
import test from 'node:test';
import { buildModularGameFiles, buildStructuredGameBrief, validateModularGameFiles } from '../../server/gamePipeline';
import {
  classifyRequestComplexity,
  runBoundedParallel,
  validateSkillToolPermission,
} from '../../server/intelligenceCore';
import {
  decryptSecretAesGcm,
  deleteScopedCustomProvider,
  encryptSecretAesGcm,
  listScopedCustomProvidersPublic,
  rotateScopedProviderKey,
  upsertScopedCustomProvider,
} from '../../server/providerVault';
import { computeSiteVersionDiff, runSiteQaAudit } from '../../server/siteQaEngine';
import { createCustomWorkflow, listWorkflows } from '../../server/workflowEngine';
import type { ProjectKnowledgeDoc } from '../types/chat';
import { chunkDocument, retrieveRelevantKnowledgeChunks } from './projectKnowledge';

test('providerVault AES-256-GCM round-trip, tamper rejection, session isolation and zero secret leak', () => {
  const secret = 'sk-loid-test-secret-99887766';
  const cipher = encryptSecretAesGcm(secret);
  assert.ok(cipher.startsWith('v1:'));
  assert.equal(decryptSecretAesGcm(cipher), secret);

  // Tampering auth tag/data must fail safely
  const broken = `${cipher.slice(0, -3)}xxx`;
  assert.equal(decryptSecretAesGcm(broken), '');

  const scopeA = 'test-scope-a-' + Date.now();
  const scopeB = 'test-scope-b-' + Date.now();

  // SSRF / local IP block
  const ssrfBlocked = upsertScopedCustomProvider(scopeA, {
    name: 'Local Blocked',
    model: 'llama3',
    endpoint: 'http://127.0.0.1:11434/v1/chat/completions',
    apiKey: secret,
  });
  assert.equal(ssrfBlocked.ok, false);

  // Valid external provider save
  const saved = upsertScopedCustomProvider(scopeA, {
    name: 'Groq Custom',
    keyName: 'Chave Prod',
    model: 'llama-3.3-70b-versatile',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    type: 'openai',
    apiKey: secret,
  });
  assert.equal(saved.ok, true);
  if (!saved.ok) return;

  // Public spec must NOT contain raw secret
  const serializedPublic = JSON.stringify(saved.provider);
  assert.equal(serializedPublic.includes(secret), false);
  assert.equal(saved.provider.hasApiKey, true);
  assert.ok(saved.provider.keyHint?.includes('••••'));

  // Session isolation: scopeB cannot see scopeA's provider
  const listB = listScopedCustomProvidersPublic(scopeB);
  assert.equal(listB.some((p) => p.id === saved.provider.id), false);

  // Key rotation updates hint without exposing new secret
  const rotated = rotateScopedProviderKey(scopeA, saved.provider.id, 'sk-new-rotated-445566');
  assert.equal(rotated.ok, true);
  if (rotated.ok) {
    assert.equal(JSON.stringify(rotated.provider).includes('sk-new-rotated-445566'), false);
    assert.ok(rotated.provider.keyHint?.endsWith('5566'));
  }

  // Cleanup
  assert.equal(deleteScopedCustomProvider(scopeA, saved.provider.id), true);
});

test('intelligenceCore classifies simple prompts as direct and deep complex prompts as multi-agent', async () => {
  const simple = classifyRequestComplexity({ prompt: 'Oi, tudo bem?', mode: 'balanced' });
  assert.equal(simple.strategy, 'direct');

  const complex = classifyRequestComplexity({
    prompt:
      'Faça uma arquitetura completa e auditoria detalhada com roadmap de segurança para um sistema multiagente em React e Cloudflare Workers.',
    mode: 'deep',
  });
  assert.equal(complex.strategy, 'multi-agent');
  assert.ok(complex.agents.includes('PLANNER'));
  assert.ok(complex.agents.includes('VERIFIER'));

  const allowed = validateSkillToolPermission('developer-react', 'site_qa');
  assert.equal(allowed.allowed, true);
  const denied = validateSkillToolPermission('seo-specialist', 'game_forge');
  assert.equal(denied.allowed, false);

  let active = 0;
  let peak = 0;
  const out = await runBoundedParallel([1, 2, 3, 4, 5], 2, async (n) => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 8));
    active--;
    return n * 2;
  });
  assert.deepEqual(out, [2, 4, 6, 8, 10]);
  assert.ok(peak <= 2);
});

test('siteQaEngine detects/fixes SEO & unsafe href issues and computes version diffs', () => {
  const rawHtml = `<!doctype html><html><head></head><body><img src="/a.png"><a href="javascript:alert(1)">Go</a></body></html>`;
  const qa = runSiteQaAudit(rawHtml, 'Site Teste V3');
  assert.ok(qa.checksRun >= 4);
  assert.ok(qa.autoFixesApplied.length >= 3);
  assert.ok(qa.fixedHtml.includes('name="viewport"'));
  assert.ok(qa.fixedHtml.includes('name="description"'));
  assert.ok(!qa.fixedHtml.includes('javascript:alert(1)'));

  const diff = computeSiteVersionDiff(
    [
      { path: 'index.html', content: '<h1>V1</h1>', type: 'html' },
      { path: 'assets/old.css', content: 'body{}', type: 'css' },
    ],
    [
      { path: 'index.html', content: '<h1>V2</h1>', type: 'html' },
      { path: 'assets/app.js', content: 'console.log(2)', type: 'js' },
    ]
  );
  assert.ok(diff.modifiedPaths.includes('index.html'));
  assert.ok(diff.addedPaths.includes('assets/app.js'));
  assert.ok(diff.removedPaths.includes('assets/old.css'));
});

test('gamePipeline builds valid playable modular files for topdown-rpg and puzzle-match', () => {
  const rpgQuery = 'Crie um RPG top-down de masmorra';
  const rpgBrief = buildStructuredGameBrief(rpgQuery);
  assert.equal(rpgBrief.genre, 'topdown-rpg');
  const rpgFiles = buildModularGameFiles(rpgQuery);
  const rpgCheck = validateModularGameFiles(rpgFiles);
  assert.equal(rpgCheck.ok, true);

  const puzzleQuery = 'Quero um puzzle match de gemas';
  const puzzleBrief = buildStructuredGameBrief(puzzleQuery);
  assert.equal(puzzleBrief.genre, 'puzzle-match');
  const puzzleFiles = buildModularGameFiles(puzzleQuery);
  const puzzleCheck = validateModularGameFiles(puzzleFiles);
  assert.equal(puzzleCheck.ok, true);
});

test('projectKnowledge chunks documents and retrieves ranked citations within budget', () => {
  const docs: ProjectKnowledgeDoc[] = [
    {
      id: 'doc_auth',
      projectId: 'proj_1',
      title: 'Arquitetura Cofre AES-256-GCM',
      category: 'doc',
      content: 'Usamos AES-256-GCM para criptografar chaves API customizadas no servidor e mascarar keyHint.',
      createdAt: Date.now() - 1000,
      updatedAt: Date.now() - 1000,
    },
    {
      id: 'doc_cooking',
      projectId: 'proj_1',
      title: 'Receita Bolo',
      category: 'reference',
      content: 'Misture farinha, ovos e açúcar por 30 minutos no forno.',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  ];

  const chunks = chunkDocument(docs[0]);
  assert.equal(chunks.length, 1);

  const rag = retrieveRelevantKnowledgeChunks(docs, 'Como funciona a criptografia AES-256-GCM das chaves?', 2);
  assert.ok(rag.citations.length >= 1);
  assert.equal(rag.citations[0].docId, 'doc_auth');
  assert.ok(rag.contextBlock.includes('AES-256-GCM'));
});

test('workflowEngine lists built-in approval workflow and validates custom workflows', () => {
  const builtIns = listWorkflows();
  const docNotify = builtIns.find((w) => w.id === 'wf_doc_notify');
  assert.ok(docNotify);
  assert.equal(docNotify.steps.some((s) => s.requiresApproval), true);

  const created = createCustomWorkflow({
    name: 'Auditoria Segura V3',
    steps: [
      {
        id: 's1',
        title: 'Análise',
        type: 'skill_task',
        skillId: 'researcher',
        requiresApproval: false,
        promptTemplate: '{{input}}',
      },
      {
        id: 's2',
        title: 'Envio',
        type: 'connector_action',
        connectorId: 'discord',
        requiresApproval: true,
        promptTemplate: '{{prev}}',
      },
    ],
  });
  assert.equal(created.ok, true);
  if (created.ok) {
    // connector_action must force requiresApproval = true
    assert.equal(created.workflow.steps[1].requiresApproval, true);
  }
});

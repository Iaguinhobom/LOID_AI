import test from 'node:test';
import assert from 'node:assert/strict';
import { OBITOTECH_BASE_URL, OMEGATECH_BASE_URL } from '../../server/apisConfig';
import {
  executeWithModelAdapter,
  isAllowedAdapterEndpoint,
  validateModelCapabilitiesForInput,
  type AdapterModelTarget,
} from '../../server/modelAdapters';
import {
  clearMeasuredProbeStore,
  getUnifiedModelsSnapshot,
  probeRegisteredModel,
  recordMeasuredModelOutcome,
  resolveExecutableModelStrict,
} from '../../server/modelRegistry';
import {
  buildExecutionDagPlan,
  validateDagAcyclic,
} from '../../server/orchestrator/planner';
import { executeDagPlan } from '../../server/orchestrator/scheduler';
import { SharedAgentWorkspace } from '../../server/orchestrator/workspaceManager';
import { runSiteQaAudit, runSiteQaPatchCycle } from '../../server/siteQaEngine';
import { buildModularGameFiles, validateModularGameFiles } from '../../server/gamePipeline';
import { scoreEvalOutputRubric } from '../../server/evalLabService';
import { inferWorkflowStepRole } from '../../server/workflowEngine';
import type { DagPlan } from '../../server/orchestrator/types';

test('Adapters: valid dispatch for get-prompt, duck-openai, omega-action-session & SSRF rejection', async () => {
  assert.equal(isAllowedAdapterEndpoint('http://127.0.0.1:8080/ai', true), false);
  assert.equal(isAllowedAdapterEndpoint('http://192.168.1.10/ai', true), false);
  assert.equal(isAllowedAdapterEndpoint('file:///etc/passwd', true), false);
  assert.equal(isAllowedAdapterEndpoint('https://api.example.com/v1/chat', true), true);

  const calls: string[] = [];
  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    calls.push(`${init?.method || 'GET'} ${urlStr}`);
    if (urlStr.includes('/api/ai/Aicli')) {
      return new Response(JSON.stringify({ ok: true, result: 'AICli ok response' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (urlStr.includes('/ai/duck')) {
      return new Response(JSON.stringify({ answer: 'Duck OpenAI ok response' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ response: 'GetPrompt ok response' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  const getTarget: AdapterModelTarget = {
    id: 'qwen3.8-27b',
    name: 'Qwen 3.8 27B',
    model: 'qwen',
    origin: 'neural',
    kind: 'get-prompt',
    providerId: 'obitotech-neural',
    adapterId: 'get-prompt',
    endpoint: `${OBITOTECH_BASE_URL}/ai/qwen`,
    queryParam: 'prompt',
    supportsVision: false,
    supportsFileReading: true,
  };
  const getRes = await executeWithModelAdapter(
    getTarget,
    { messages: [{ role: 'user', content: 'Explique TypeScript' }], systemInstruction: 'Seja direto.' },
    mockFetch
  );
  assert.equal(getRes.ok, true);
  assert.equal(getRes.adapterId, 'get-prompt');
  assert.match(getRes.text, /GetPrompt ok response/);

  const duckTarget: AdapterModelTarget = {
    id: 'gpt-5.4-mini',
    name: 'GPT-5.4 Mini',
    model: 'gpt-5.4-mini',
    origin: 'neural',
    kind: 'duck-openai',
    providerId: 'obitotech-neural',
    adapterId: 'duck-openai',
    endpoint: `${OBITOTECH_BASE_URL}/ai/duck/chat`,
    supportsVision: false,
    supportsFileReading: true,
  };
  const duckRes = await executeWithModelAdapter(
    duckTarget,
    { messages: [{ role: 'user', content: 'Olá' }], systemInstruction: 'Direto', skipSecondaryGetFallback: true },
    mockFetch
  );
  assert.equal(duckRes.ok, true);
  assert.equal(duckRes.adapterId, 'duck-openai');
  assert.match(duckRes.text, /Duck OpenAI ok response/);

  const coreTarget: AdapterModelTarget = {
    id: 'core-aicli-default',
    name: 'Core AICli',
    model: 'aicli',
    origin: 'core',
    kind: 'omega-action-session',
    providerId: 'omegatech-core',
    adapterId: 'omega-action-session',
    endpoint: `${OMEGATECH_BASE_URL}/api/ai/Aicli`,
    supportsVision: false,
    supportsFileReading: true,
  };
  const coreRes = await executeWithModelAdapter(
    coreTarget,
    { messages: [{ role: 'user', content: 'Teste core' }], systemInstruction: 'Sistema', conversationId: 'conv_abc' },
    mockFetch
  );
  assert.equal(coreRes.ok, true);
  assert.equal(coreRes.adapterId, 'omega-action-session');
  assert.ok(calls.some((c) => c.includes('/api/ai/Aicli') && c.includes('action=chat')));
});

test('Model Registry 2.0: rejects unknown modelId strictly, traces aliases, and blocks unmeasured verified status', async () => {
  clearMeasuredProbeStore();

  // Unknown ID never silently resolves to GPT-4o Mini or first model
  const unknown = resolveExecutableModelStrict('modelo-inexistente-999');
  assert.equal(unknown.ok, false);
  if (!unknown.ok) {
    assert.equal(unknown.code, 'MODEL_NOT_FOUND');
  }

  // Alias resolution preserves provenance
  const aliasRes = resolveExecutableModelStrict('loid-deep');
  assert.equal(aliasRes.ok, true);
  if (aliasRes.ok) {
    assert.equal(aliasRes.model.id, 'omega-deepseek');
    assert.equal(aliasRes.resolvedViaAlias, true);
    assert.equal(aliasRes.aliasOf, 'loid-deep');
  }

  // Before measured outcomes, static models must NOT claim to be verified
  const snapshotBefore = await getUnifiedModelsSnapshot({ customModels: [], forceRefresh: false });
  const gptMiniBefore = snapshotBefore.models.find((m) => m.id === 'gpt-5.4-mini');
  assert.ok(gptMiniBefore);
  assert.notEqual(gptMiniBefore.availability, 'verified');

  // After live probe succeeds with mock fetch, model transitions honestly to verified with measured latency
  const probeMockFetch = (async () =>
    new Response(JSON.stringify({ answer: 'ok' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch;

  const probeResult = await probeRegisteredModel('gpt-5.4-mini', [], probeMockFetch);
  assert.equal(probeResult.ok, true);
  if (probeResult.ok) {
    assert.equal(probeResult.availability, 'verified');
    assert.equal(probeResult.providerId, 'obitotech-neural');
  }

  // Manual measured outcome recording also updates snapshot availability
  recordMeasuredModelOutcome('qwen3.8-27b', {
    ok: true,
    latencyMs: 180,
    reason: 'Medido em teste unitário',
  });
  const snapshotAfter = await getUnifiedModelsSnapshot({ customModels: [], forceRefresh: false });
  const qwenAfter = snapshotAfter.models.find((m) => m.id === 'qwen3.8-27b');
  assert.equal(qwenAfter?.availability, 'verified');
  clearMeasuredProbeStore();
});

test('Capability guards: blocks non-vision on image URL and autonomous omega-manus without approval', async () => {
  const textOnlyTarget: AdapterModelTarget = {
    id: 'qwen3.8-27b',
    name: 'Qwen 3.8 27B',
    model: 'qwen',
    origin: 'neural',
    kind: 'get-prompt',
    endpoint: `${OBITOTECH_BASE_URL}/ai/qwen`,
    supportsVision: false,
    supportsFileReading: false,
  };

  const capVision = validateModelCapabilitiesForInput(textOnlyTarget, {
    messages: [{ role: 'user', content: 'Descreva esta foto' }],
    systemInstruction: '',
    primaryImageUrl: 'https://images.unsplash.com/photo-1.jpg',
    visionPreEnriched: false,
  });
  assert.equal(capVision.ok, false);

  const blockedRes = await executeWithModelAdapter(textOnlyTarget, {
    messages: [{ role: 'user', content: 'Descreva esta foto' }],
    systemInstruction: '',
    primaryImageUrl: 'https://images.unsplash.com/photo-1.jpg',
    visionPreEnriched: false,
  });
  assert.equal(blockedRes.ok, false);
  assert.equal(blockedRes.errorCode, 'UNSUPPORTED_CAPABILITY');

  const manusTarget: AdapterModelTarget = {
    id: 'omega-manus',
    name: 'Omega Manus',
    model: 'manus',
    origin: 'core',
    kind: 'omega-manus',
    endpoint: `${OMEGATECH_BASE_URL}/api/ai/manus`,
    supportsVision: false,
    supportsFileReading: false,
  };
  const manusBlocked = await executeWithModelAdapter(manusTarget, {
    messages: [{ role: 'user', content: 'Execute fluxo autônomo' }],
    systemInstruction: '',
    allowDestructiveAgentActions: false,
  });
  assert.equal(manusBlocked.ok, false);
  assert.equal(manusBlocked.errorCode, 'APPROVAL_REQUIRED');
});

test('DAG Planner & Validator: fast path for simple prompts, multi-node DAG for complex, and cycle rejection', () => {
  const simplePlan = buildExecutionDagPlan({ prompt: 'Qual a capital de Portugal?', mode: 'balanced' });
  assert.equal(simplePlan.simpleFastPath, true);
  assert.equal(simplePlan.nodes.length, 1);

  const complexPlan = buildExecutionDagPlan({
    prompt: 'Desenvolva arquitetura segura com OAuth, criptografia AES-256 e estratégia de deploy',
    mode: 'deep',
  });
  assert.equal(complexPlan.simpleFastPath, false);
  assert.ok(complexPlan.nodes.length >= 3);
  assert.equal(validateDagAcyclic(complexPlan.nodes).valid, true);

  const cyclicValidation = validateDagAcyclic([
    {
      id: 'a',
      role: 'ARCHITECT',
      title: 'A',
      prompt: 'a',
      dependsOn: ['b'],
      requiredCapabilities: {},
      fallbackPolicy: 'compatible',
    },
    {
      id: 'b',
      role: 'QA_ENGINEER',
      title: 'B',
      prompt: 'b',
      dependsOn: ['a'],
      requiredCapabilities: {},
      fallbackPolicy: 'compatible',
    },
  ]);
  assert.equal(cyclicValidation.valid, false);
  assert.match(cyclicValidation.error || '', /Ciclo detectado/);
});

test('DAG Scheduler: respects topological waves, bounded concurrency <= 4, retries, abort, approval gate & strict failure', async () => {
  const snapshot = await getUnifiedModelsSnapshot({ customModels: [], forceRefresh: false });
  const models = snapshot.models;

  // 1. Bounded concurrency & topological execution order
  let inFlight = 0;
  let maxInFlight = 0;
  const completedOrder: string[] = [];

  const parallelPlan: DagPlan = {
    planId: 'plan_parallel_test',
    strategy: 'multi-agent',
    reason: 'Teste de concorrência e ondas',
    simpleFastPath: false,
    nodes: [
      { id: 'root', role: 'PLANNER', title: 'Plano', prompt: 'p', dependsOn: [], requiredCapabilities: {}, fallbackPolicy: 'compatible' },
      { id: 'b1', role: 'RESEARCHER', title: 'R1', prompt: 'p', dependsOn: ['root'], requiredCapabilities: {}, fallbackPolicy: 'compatible' },
      { id: 'b2', role: 'ARCHITECT', title: 'R2', prompt: 'p', dependsOn: ['root'], requiredCapabilities: {}, fallbackPolicy: 'compatible' },
      { id: 'b3', role: 'BACKEND_DEVELOPER', title: 'R3', prompt: 'p', dependsOn: ['root'], requiredCapabilities: {}, fallbackPolicy: 'compatible' },
      { id: 'b4', role: 'FRONTEND_DEVELOPER', title: 'R4', prompt: 'p', dependsOn: ['root'], requiredCapabilities: {}, fallbackPolicy: 'compatible' },
      { id: 'b5', role: 'SECURITY_REVIEWER', title: 'R5', prompt: 'p', dependsOn: ['root'], requiredCapabilities: {}, fallbackPolicy: 'compatible' },
      { id: 'final', role: 'SUPERVISOR', title: 'Síntese', prompt: 'p', dependsOn: ['b1', 'b2', 'b3', 'b4', 'b5'], requiredCapabilities: {}, fallbackPolicy: 'compatible' },
    ],
  };

  const parallelRes = await executeDagPlan({
    plan: parallelPlan,
    models,
    baseSystemInstruction: 'System',
    requestedModelId: 'gpt-5.4-mini',
    requestedModelName: 'GPT-5.4 Mini',
    budgetLimits: { maxConcurrency: 4, maxSteps: 10, maxTotalCalls: 20 },
    invoker: async ({ node, target }) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 15));
      inFlight--;
      completedOrder.push(node.id);
      return {
        ok: true,
        text: `Saída válida de ${node.id}`,
        latencyMs: 15,
        providerId: target.providerId || 'obitotech-neural',
        adapterId: target.adapterId || 'duck-openai',
        modelId: target.id,
      };
    },
  });

  assert.equal(parallelRes.ok, true);
  assert.ok(maxInFlight <= 4, `Concorrência excedeu limite 4: ${maxInFlight}`);
  assert.equal(completedOrder[0], 'root');
  assert.equal(completedOrder[completedOrder.length - 1], 'final');

  // 2. Retry policy + non-retryable error short-circuit
  let attemptsOnNonRetryable = 0;
  const failPlan: DagPlan = {
    planId: 'plan_fail_test',
    strategy: 'multi-agent',
    reason: 'Teste de falha crítica sem falso sucesso',
    simpleFastPath: false,
    nodes: [
      { id: 'n1', role: 'ARCHITECT', title: 'Etapa Crítica', prompt: 'p', dependsOn: [], requiredCapabilities: {}, fallbackPolicy: 'none' },
    ],
  };

  const failRes = await executeDagPlan({
    plan: failPlan,
    models,
    baseSystemInstruction: 'System',
    requestedModelId: 'gpt-5.4-mini',
    requestedModelName: 'GPT-5.4 Mini',
    budgetLimits: { maxRetriesPerStep: 2 },
    invoker: async ({ target }) => {
      attemptsOnNonRetryable++;
      return {
        ok: false,
        text: '',
        latencyMs: 5,
        providerId: target.providerId || 'obitotech-neural',
        adapterId: target.adapterId || 'duck-openai',
        modelId: target.id,
        errorCode: 'UNSUPPORTED_CAPABILITY',
        error: 'Capacidade incompatível',
      };
    },
  });
  assert.equal(failRes.ok, false, 'Nó crítico com falha nunca pode retornar ok: true');
  assert.equal(attemptsOnNonRetryable, 1, 'Erro UNSUPPORTED_CAPABILITY não deve sofrer retry');

  // 3. Approval gate pauses unless approvedNodeIds authorizes it
  const gatedPlan: DagPlan = {
    planId: 'plan_gate_test',
    strategy: 'multi-agent',
    reason: 'Teste de approval gate',
    simpleFastPath: false,
    nodes: [
      {
        id: 'mutating_node',
        role: 'ARCHITECT',
        title: 'Ação Externa',
        prompt: 'Publicar no GitHub',
        dependsOn: [],
        requiredCapabilities: {},
        fallbackPolicy: 'compatible',
        requiresApproval: true,
        approvalReason: 'Requer confirmação humana antes de mutar repositório.',
      },
    ],
  };

  const pausedRes = await executeDagPlan({
    plan: gatedPlan,
    models,
    baseSystemInstruction: 'System',
    requestedModelId: 'gpt-5.4-mini',
    requestedModelName: 'GPT-5.4 Mini',
  });
  assert.equal(pausedRes.ok, false);
  assert.ok(pausedRes.pendingApprovalGate);
  assert.equal(pausedRes.pendingApprovalGate?.nodeId, 'mutating_node');

  // 4. AbortSignal cancels cleanly
  const controller = new AbortController();
  controller.abort();
  const abortedRes = await executeDagPlan({
    plan: parallelPlan,
    models,
    baseSystemInstruction: 'System',
    requestedModelId: 'gpt-5.4-mini',
    requestedModelName: 'GPT-5.4 Mini',
    signal: controller.signal,
  });
  assert.equal(abortedRes.cancelled, true);
  assert.equal(abortedRes.ok, false);
});

test('SharedAgentWorkspace: tracks versions and flags file overwrite conflicts across agents', () => {
  const ws = new SharedAgentWorkspace();
  const v1 = ws.applyPatches([
    { path: 'index.html', type: 'html', content: '<h1>v1</h1>', authorAgent: 'FRONTEND_DEVELOPER', summary: 'Versão inicial' },
  ]);
  assert.equal(v1.version, 1);
  assert.equal(v1.conflictsDetected.length, 0);

  const v2 = ws.applyPatches([
    { path: 'index.html', type: 'html', content: '<h1>v2</h1>', authorAgent: 'QA_ENGINEER', summary: 'Patch QA' },
  ]);
  assert.equal(v2.version, 2);
  assert.equal(v2.conflictsDetected.length, 1);
  assert.match(v2.conflictsDetected[0], /FRONTEND_DEVELOPER/);
  assert.equal(ws.getSnapshot().versions.length, 2);
});

test('Site QA, Game QA, Eval Rubrics & Workflow routing stay honest and deterministic', () => {
  const siteQa = runSiteQaAudit('<!doctype html><html><head></head><body><h1>OK</h1><a href="javascript:alert(1)">x</a></body></html>', 'Teste');
  assert.equal(siteQa.runtimeBrowserQa.status, 'not_run');
  assert.equal(siteQa.staticChecks.passed, siteQa.passed);
  assert.ok(siteQa.autoFixesApplied.some((m) => m.includes('javascript:')));

  const patchedCycle = runSiteQaPatchCycle('<html><head></head><body><p>Sem heading</p></body></html>', 'Teste Patch', 2);
  assert.ok(patchedCycle.finalReport.fixedHtml.includes('width=device-width'));
  assert.equal(patchedCycle.finalReport.runtimeBrowserQa.status, 'not_run');

  const gameFiles = buildModularGameFiles('[2D Arcade] nave espacial desviando de meteoros');
  const gameCheck = validateModularGameFiles(gameFiles);
  assert.equal(gameCheck.ok, true);
  assert.equal(gameCheck.runtimeBrowserQa.status, 'not_run');

  const rubricGood = scoreEvalOutputRubric({
    output: '### Arquitetura\n- Módulo 1: Gateway com validação rigorosa.\n```ts\nexport const x = 1;\n```\nConclusão detalhada.',
    latencyMs: 650,
    prompt: 'Arquitetura TypeScript de gateway',
    status: 'ok',
  });
  assert.ok(rubricGood.rubricScore >= 75);

  const rubricFail = scoreEvalOutputRubric({
    output: '',
    latencyMs: 5000,
    prompt: 'Arquitetura TypeScript',
    status: 'error',
  });
  assert.equal(rubricFail.rubricScore, 0);

  assert.equal(inferWorkflowStepRole({ id: '1', title: 'QA SEO', type: 'skill_task', skillId: 'seo-specialist', requiresApproval: false, promptTemplate: '' }), 'QA_ENGINEER');
  assert.equal(inferWorkflowStepRole({ id: '2', title: 'Código', type: 'generate_file', requiresApproval: false, promptTemplate: '' }), 'DEVELOPER');
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { classifyUpstreamError } from '../../server/modelAdapters';
import { deriveOverallHealthStatus } from '../../server/observabilityService';
import {
  cancelTaskRecord,
  createTaskRecord,
  deleteTaskRecord,
  updateTaskRecord,
} from '../../server/taskCenterService';
import type { ObservabilitySubsystemCheck } from '../types/chat';

function makeSub(
  id: string,
  status: ObservabilitySubsystemCheck['status'],
  lastError?: string
): ObservabilitySubsystemCheck {
  return {
    id,
    name: id,
    status,
    latencyMs: status === 'unavailable' ? null : 42,
    checkedAt: Date.now(),
    lastError,
  };
}

describe('Audit Regression — TLS/526 classification', () => {
  it('classifies HTTP 526 as TLS_HOST_MISMATCH with remediation', () => {
    const res = classifyUpstreamError(null, 526);
    assert.equal(res.code, 'TLS_HOST_MISMATCH');
    assert.equal(res.isTlsError, true);
    assert.equal(res.isHttp526, true);
    assert.ok(res.remediation && res.remediation.includes('TLS'));
  });

  it('classifies ERR_TLS_CERT_ALTNAME_INVALID from nested fetch cause', () => {
    const err = Object.assign(new TypeError('fetch failed'), {
      cause: {
        code: 'ERR_TLS_CERT_ALTNAME_INVALID',
        message: "Hostname/IP does not match certificate's altnames: Host: obitotechapis.devs.surf",
      },
    });
    const res = classifyUpstreamError(err);
    assert.equal(res.code, 'TLS_HOST_MISMATCH');
    assert.equal(res.isTlsError, true);
    assert.equal(res.isHttp526, false);
  });

  it('does not misclassify regular HTTP 500 or timeout as TLS error', () => {
    const httpErr = classifyUpstreamError(null, 500);
    assert.equal(httpErr.isTlsError, false);
    assert.equal(httpErr.code, 'UPSTREAM_HTTP');

    const netErr = classifyUpstreamError(new Error('The operation was aborted due to timeout'));
    assert.equal(netErr.isTlsError, false);
    assert.equal(netErr.code, 'NETWORK_OR_TIMEOUT');
  });
});

describe('Audit Regression — Honest overall health derivation', () => {
  it('returns unavailable/not_ready when critical chat engine is unavailable', () => {
    const derived = deriveOverallHealthStatus([
      makeSub('server', 'operational'),
      makeSub('chat', 'unavailable', 'HTTP 526'),
      makeSub('voice', 'operational'),
    ]);
    assert.equal(derived.overallStatus, 'unavailable');
    assert.equal(derived.readiness, 'not_ready');
    assert.ok(derived.summary.includes('HTTP 526'));
  });

  it('returns degraded (not unavailable) when chat works but optional neural host/connectors degrade', () => {
    const derived = deriveOverallHealthStatus([
      makeSub('server', 'operational'),
      makeSub('chat', 'operational'),
      makeSub('obitotech', 'unavailable', 'TLS mismatch'),
      makeSub('connectors', 'degraded'),
    ]);
    assert.equal(derived.overallStatus, 'degraded');
    assert.equal(derived.readiness, 'degraded');
  });

  it('returns operational/ready when all checked subsystems are operational', () => {
    const derived = deriveOverallHealthStatus([
      makeSub('server', 'operational'),
      makeSub('chat', 'operational'),
      makeSub('voice', 'operational'),
    ]);
    assert.equal(derived.overallStatus, 'operational');
    assert.equal(derived.readiness, 'ready');
  });
});

describe('Audit Regression — Task partial status and result linking', () => {
  it('supports partial status and resultTab/resultRefId without letting cancel override terminal partial', () => {
    const created = createTaskRecord({
      kind: 'eval',
      title: 'Eval Test Partial',
      stageLabel: 'Executando',
      cancellable: true,
    });
    const updated = updateTaskRecord(created.id, {
      status: 'partial',
      stageLabel: 'Parcial (2/3 responderam)',
      resultTab: 'eval',
      resultRefId: 'eval_abc123',
      cancellable: false,
    });
    assert.ok(updated);
    assert.equal(updated.status, 'partial');
    assert.equal(updated.resultTab, 'eval');
    assert.equal(updated.resultRefId, 'eval_abc123');

    const afterCancel = cancelTaskRecord(created.id);
    assert.equal(afterCancel?.status, 'partial');
    assert.equal(deleteTaskRecord(created.id), true);
  });
});

describe('Audit Regression — Static security invariants', () => {
  it('never disables TLS verification anywhere in server/ or src/', () => {
    const roots = ['server', 'src'];
    for (const root of roots) {
      const absRoot = path.resolve(process.cwd(), root);
      const stack = [absRoot];
      while (stack.length > 0) {
        const current = stack.pop()!;
        for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
          const full = path.join(current, entry.name);
          if (entry.isDirectory()) {
            stack.push(full);
          } else if (/\.(ts|tsx|js|mjs)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
            const content = fs.readFileSync(full, 'utf8');
            assert.equal(
              /rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0/i.test(content),
              false,
              `Forbidden TLS bypass found in ${full}`
            );
          }
        }
      }
    }
  });

  it('firestore.rules enforces strict UID ownership isolation on user documents', () => {
    const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
    const rules = fs.readFileSync(rulesPath, 'utf8');
    assert.ok(rules.includes('isOwner(userId)'), 'firestore.rules must enforce isOwner(userId)');
    assert.ok(rules.includes('request.auth.uid == userId'), 'firestore.rules must compare request.auth.uid to userId');
    assert.equal(/allow\s+read,\s*write\s*:\s*if\s+true\s*;/i.test(rules), false, 'firestore.rules must never allow open read/write');
  });

  it('server/worker.ts declares LOID_VAULT_MASTER_KEY, SESSION_SECRET and OAuth callback handler', () => {
    const workerSrc = fs.readFileSync(path.resolve(process.cwd(), 'server/worker.ts'), 'utf8');
    assert.ok(workerSrc.includes('LOID_VAULT_MASTER_KEY'));
    assert.ok(workerSrc.includes('SESSION_SECRET'));
    assert.ok(workerSrc.includes('syncWorkerEnvToProcess'));
    assert.ok(workerSrc.includes("pathname === '/auth/callback'"));
  });
});
